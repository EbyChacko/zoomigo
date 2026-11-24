import { Pool, types, type PoolClient, type QueryResultRow } from 'pg';
import { databaseConnection } from './database-connection.mjs';

// Zoomigo stores millisecond timestamps and numeric identifiers as BIGINT.
// They remain below JavaScript's safe-integer limit, so preserve the numeric
// values expected throughout the existing API instead of pg's default strings.
types.setTypeParser(20, (value) => Number(value));

type D1Meta = { changes: number };
type D1Result<T = Record<string, unknown>> = {
  results: T[];
  success: true;
  meta: D1Meta;
};

type StoredObject = {
  body: Buffer;
  size: number;
};

declare global {
  var __zoomigoPostgresPool: Pool | undefined;
}

function getPool() {
  if (!process.env.DATABASE_URL)
    throw new Error('DATABASE_URL is required for the Zoomigo backend.');
  globalThis.__zoomigoPostgresPool ??= new Pool({
    ...databaseConnection(process.env.DATABASE_URL),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  return globalThis.__zoomigoPostgresPool;
}

function numberQuestionMarkParameters(source: string) {
  let index = 0;
  let result = '';
  let position = 0;
  let state: 'normal' | 'single' | 'double' | 'line-comment' | 'block-comment' =
    'normal';

  while (position < source.length) {
    const character = source[position];
    const next = source[position + 1];

    if (state === 'single') {
      result += character;
      if (character === "'" && next === "'") {
        result += next;
        position += 2;
        continue;
      }
      if (character === "'") state = 'normal';
      position += 1;
      continue;
    }

    if (state === 'double') {
      result += character;
      if (character === '"' && next === '"') {
        result += next;
        position += 2;
        continue;
      }
      if (character === '"') state = 'normal';
      position += 1;
      continue;
    }

    if (state === 'line-comment') {
      result += character;
      if (character === '\n') state = 'normal';
      position += 1;
      continue;
    }

    if (state === 'block-comment') {
      result += character;
      if (character === '*' && next === '/') {
        result += next;
        position += 2;
        state = 'normal';
        continue;
      }
      position += 1;
      continue;
    }

    if (character === "'") state = 'single';
    else if (character === '"') state = 'double';
    else if (character === '-' && next === '-') {
      result += character + next;
      position += 2;
      state = 'line-comment';
      continue;
    } else if (character === '/' && next === '*') {
      result += character + next;
      position += 2;
      state = 'block-comment';
      continue;
    } else if (character === '?') {
      result += `$${++index}`;
      position += 1;
      continue;
    }

    result += character;
    position += 1;
  }

  return result;
}

function postgresSql(source: string) {
  return numberQuestionMarkParameters(
    source
      .replace(
        /json_extract\(([^,]+),\s*'\$\.([^']+)'\)/g,
        "jsonb_extract_path_text(($1)::jsonb, '$2')",
      )
      .replace(/\bAS\s+([a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)\b/g, 'AS "$1"'),
  );
}

function postgresValue(value: unknown) {
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value))
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return value;
}

class PostgresStatement {
  readonly query: string;
  readonly values: unknown[];

  constructor(
    query: string,
    values: unknown[] = [],
    private readonly client?: PoolClient,
  ) {
    this.query = query;
    this.values = values;
  }

  bind(...values: unknown[]) {
    return new PostgresStatement(
      this.query,
      values.map(postgresValue),
      this.client,
    );
  }

  private execute(client?: PoolClient) {
    return (client ?? this.client ?? getPool()).query(
      postgresSql(this.query),
      this.values,
    );
  }

  async all<T extends QueryResultRow = Record<string, unknown>>() {
    const result = await this.execute();
    return {
      results: result.rows as T[],
      success: true as const,
      meta: { changes: result.rowCount ?? 0 },
    };
  }

  async first<T extends QueryResultRow = Record<string, unknown>>() {
    const result = await this.execute();
    return (result.rows[0] as T | undefined) ?? null;
  }

  async run() {
    const result = await this.execute();
    return {
      results: result.rows,
      success: true as const,
      meta: { changes: result.rowCount ?? 0 },
    } satisfies D1Result;
  }

  async executeWith(client: PoolClient) {
    const result = await this.execute(client);
    return {
      results: result.rows,
      success: true as const,
      meta: { changes: result.rowCount ?? 0 },
    } satisfies D1Result;
  }
}

class PostgresD1Adapter {
  constructor(private readonly client?: PoolClient) {}

  prepare(query: string) {
    return new PostgresStatement(query, [], this.client);
  }

  async batch(statements: PostgresStatement[]): Promise<D1Result[]> {
    if (!this.client) return this.transaction((db) => db.batch(statements));
    const results: D1Result[] = [];
    for (const statement of statements)
      results.push(await statement.executeWith(this.client));
    return results;
  }

  async transaction<T>(
    work: (db: PostgresD1Adapter) => Promise<T>,
  ): Promise<T> {
    if (this.client) throw new Error('Nested transactions are unsupported.');
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const result = await work(new PostgresD1Adapter(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

class PostgresObjectStore {
  async put(
    key: string,
    value: ArrayBuffer,
    options?: {
      httpMetadata?: { contentType?: string };
      customMetadata?: Record<string, string>;
    },
  ) {
    await getPool().query(
      `INSERT INTO object_store (object_key, body, content_type, metadata_json, updated_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (object_key) DO UPDATE SET body=EXCLUDED.body,
       content_type=EXCLUDED.content_type,metadata_json=EXCLUDED.metadata_json,
       updated_at=EXCLUDED.updated_at`,
      [
        key,
        Buffer.from(value),
        options?.httpMetadata?.contentType ?? 'application/octet-stream',
        JSON.stringify(options?.customMetadata ?? {}),
        Date.now(),
      ],
    );
  }

  async get(key: string): Promise<StoredObject | null> {
    const result = await getPool().query<{
      body: Buffer;
      content_type: string;
    }>('SELECT body,content_type FROM object_store WHERE object_key=$1', [key]);
    const object = result.rows[0];
    if (!object) return null;
    return { body: object.body, size: object.body.byteLength };
  }
}

export const env = {
  DB: new PostgresD1Adapter(),
  KID_PHOTOS: new PostgresObjectStore(),
};
