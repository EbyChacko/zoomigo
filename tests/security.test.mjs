import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { databaseConnection } from '../lib/database-connection.mjs';
import { readChildForm, validateChildPhoto } from '../lib/child-photo.mjs';

await test('database connection settings require verified TLS', async () => {
  const databaseUrl =
    'postgresql://zoomigo@db.example.test/zoomigo?sslmode=require&uselibpqcompat=true&channel_binding=require';
  const client = new pg.Client(databaseConnection(databaseUrl));
  assert.ok(client.ssl);
  assert.notEqual(client.ssl.rejectUnauthorized, false);
  assert.equal(client.ssl.checkServerIdentity, undefined);
});

await test('browser security headers cover pages and prevent caching API responses', async () => {
  const { default: config } = await import('../next.config.ts');
  const rules = (await config.headers?.()) ?? [];
  const getHeader = (source, key) =>
    rules
      .find((rule) => rule.source === source)
      ?.headers.find((header) => header.key.toLowerCase() === key)?.value;
  assert.equal(getHeader('/:path*', 'x-content-type-options'), 'nosniff');
  assert.equal(getHeader('/:path*', 'x-frame-options'), 'DENY');
  assert.match(getHeader('/api/:path*', 'cache-control') ?? '', /no-store/);
});

await test('child uploads accept a real PNG and reject a mismatched file type', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7xkAAAAASUVORK5CYII=',
    'base64',
  );
  const form = new FormData();
  form.set('photo', new File([png], 'photo.png', { type: 'image/png' }));
  const request = new Request('http://localhost', {
    method: 'POST',
    body: form,
  });
  const parsed = await readChildForm(request);
  await validateChildPhoto(parsed.get('photo'));
  await assert.rejects(
    validateChildPhoto(
      new File(['plain text'], 'photo.png', { type: 'image/png' }),
    ),
    (error) => error instanceof Response && error.status === 400,
  );
});

const testOrigin = process.env.ZOOMIGO_TEST_ORIGIN;
const testDatabase = process.env.ZOOMIGO_TEST_DATABASE_URL;
function localOnly(value) {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(value).hostname));
}

await test(
  'parallel password checks share the account limit',
  { skip: !testOrigin },
  async () => {
    localOnly(testOrigin);
    const email = randomUUID() + '@example.test';
    const responses = await Promise.all(
      Array.from({ length: 6 }, () =>
        fetch(testOrigin + '/api/auth/login', {
          method: 'POST',
          headers: { Origin: testOrigin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'example-password123' }),
        }),
      ),
    );
    assert.deepEqual(
      responses.map((response) => response.status).sort((a, b) => a - b),
      [401, 401, 401, 401, 401, 429],
    );
  },
);

await test(
  'local API retires old receipts and disables first-admin setup by default',
  { skip: !testOrigin },
  async () => {
    localOnly(testOrigin);
    const profile = await fetch(testOrigin + '/api/profile');
    assert.equal(profile.status, 401);
    assert.match(profile.headers.get('cache-control') ?? '', /no-store/);
    assert.equal(profile.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(
      (await fetch(testOrigin + '/api/payments', { method: 'POST' })).status,
      404,
    );
    const setup = await fetch(testOrigin + '/api/auth/setup-admin');
    assert.deepEqual(await setup.json(), { available: false });
    assert.equal(
      (await fetch(testOrigin + '/api/auth/setup-admin', { method: 'POST' }))
        .status,
      404,
    );
    assert.equal(
      (
        await fetch(testOrigin + '/api/auth/logout', {
          method: 'POST',
          headers: { Origin: 'https://other.example.test' },
        })
      ).status,
      403,
    );
  },
);

await test(
  'simultaneous receipts cannot exceed a fee balance',
  { skip: !testOrigin || !testDatabase },
  async () => {
    localOnly(testOrigin);
    localOnly(testDatabase);
    const db = new pg.Client(databaseConnection(testDatabase));
    await db.connect();
    try {
      const emailSuffix = randomUUID();
      const addUser = async (role) =>
        (
          await db.query(
            'INSERT INTO users (email, full_name, role, created_at) VALUES ($1, $2, $2, 0) RETURNING id',
            [role + emailSuffix + '@example.test', role],
          )
        ).rows[0].id;
      const driver = await addUser('driver');
      const parent = await addUser('parent');
      const school = (
        await db.query(
          "INSERT INTO schools (name,address,eircode,opens_at,closes_at,created_at) VALUES ($1,'Test','Test','08:00','15:00',0) RETURNING id",
          [emailSuffix],
        )
      ).rows[0].id;
      const child = (
        await db.query(
          "INSERT INTO children (parent_id,school_id,first_name,last_name,created_at) VALUES ($1,$2,'Test','Child',0) RETURNING id",
          [parent, school],
        )
      ).rows[0].id;
      const trip = (
        await db.query(
          "INSERT INTO trips (parent_id,school_id,service_date,pickup_time,direction,pickup_address,pickup_eircode,child_count,price_per_child_per_leg,total_price,status,assigned_driver_id,closes_at,created_at,updated_at) VALUES ($1,$2,'2099-02-01','08:00','school','Test','Test',1,5,5,'accepted',$3,0,0,0) RETURNING id",
          [parent, school, driver],
        )
      ).rows[0].id;
      const leg = (
        await db.query(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES ($1,'school','08:00',$2,'accepted',0) RETURNING id",
          [trip, driver],
        )
      ).rows[0].id;
      const fee = (
        await db.query(
          "INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'2099-02-01','school',5,'due',0,0) RETURNING id",
          [trip, leg, parent, child, driver],
        )
      ).rows[0].id;
      const token = randomUUID();
      await db.query(
        'INSERT INTO sessions (user_id,token_hash,expires_at,created_at) VALUES ($1,$2,$3,0)',
        [
          driver,
          createHash('sha256').update(token).digest('base64'),
          Date.now() + 60_000,
        ],
      );
      const recordPayment = () =>
        fetch(testOrigin + '/api/fees', {
          method: 'POST',
          headers: {
            Origin: testOrigin,
            'Content-Type': 'application/json',
            Cookie: '__Host-zoomigo_session=' + token,
          },
          body: JSON.stringify({ parentId: Number(parent), amount: 5 }),
        });
      const responses = await Promise.all([recordPayment(), recordPayment()]);
      const outcome = await Promise.all(
        responses.map(async (response) => ({
          status: response.status,
          body: await response.text(),
        })),
      );
      assert.deepEqual(
        outcome.map((response) => response.status).sort((a, b) => a - b),
        [200, 400],
        JSON.stringify(outcome),
      );
      const result = await db.query(
        'SELECT SUM(amount) AS total, COUNT(*)::int AS count FROM payments WHERE fee_id=$1',
        [fee],
      );
      assert.deepEqual(result.rows[0], { total: 5, count: 1 });

      const admin = await addUser('admin');
      const adminToken = randomUUID();
      await db.query(
        'INSERT INTO sessions (user_id,token_hash,expires_at,created_at) VALUES ($1,$2,$3,0)',
        [
          admin,
          createHash('sha256').update(adminToken).digest('base64'),
          Date.now() + 60_000,
        ],
      );
      const correct = (sessionToken, status, bookingId = trip) =>
        fetch(testOrigin + '/api/trips/' + bookingId, {
          method: 'PATCH',
          headers: {
            Origin: testOrigin,
            'Content-Type': 'application/json',
            Cookie: '__Host-zoomigo_session=' + sessionToken,
          },
          body: JSON.stringify({
            action: 'correct_unattended',
            legDirection: 'home',
            status,
          }),
        });
      const home = (
        await db.query(
          "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES ($1,'home','15:00',$2,'unattended',0) RETURNING id",
          [trip, driver],
        )
      ).rows[0].id;
      await db.query(
        "UPDATE trips SET direction='both', total_price=10, status='unattended' WHERE id=$1",
        [trip],
      );
      await db.query(
        "INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'2099-02-01','home',5,'void',0,0)",
        [trip, home, parent, child, driver],
      );
      assert.equal((await correct(token, 'completed')).status, 403);
      assert.equal((await correct(adminToken, 'completed')).status, 200);
      assert.equal((await correct(adminToken, 'cancelled')).status, 409);
      const corrected = await db.query(
        'SELECT tl.status AS leg_status, f.status AS fee_status, f.amount FROM trip_legs tl JOIN fees f ON f.trip_leg_id=tl.id WHERE tl.id=$1',
        [home],
      );
      assert.deepEqual(corrected.rows[0], {
        leg_status: 'completed',
        fee_status: 'due',
        amount: 5,
      });
      assert.equal(
        (await db.query('SELECT status FROM fees WHERE id=$1', [fee])).rows[0]
          .status,
        'paid',
      );
      for (const [status, date, expectedFee] of [
        ['accepted', '2099-02-02', 'due'],
        ['cancelled', '2099-02-03', 'void'],
      ]) {
        const bookingId = (
          await db.query(
            "INSERT INTO trips (parent_id,school_id,service_date,pickup_time,direction,pickup_address,pickup_eircode,child_count,price_per_child_per_leg,total_price,status,assigned_driver_id,closes_at,created_at,updated_at) VALUES ($1,$2,$3,'15:00','home','Test','Test',1,5,5,'unattended',$4,0,0,0) RETURNING id",
            [parent, school, date, driver],
          )
        ).rows[0].id;
        const legId = (
          await db.query(
            "INSERT INTO trip_legs (trip_id,direction,pickup_time,assigned_driver_id,status,updated_at) VALUES ($1,'home','15:00',$2,'unattended',0) RETURNING id",
            [bookingId, driver],
          )
        ).rows[0].id;
        await db.query(
          "INSERT INTO fees (trip_id,trip_leg_id,parent_id,child_id,driver_id,service_date,direction,amount,status,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,'home',5,'void',0,0)",
          [bookingId, legId, parent, child, driver, date],
        );
        assert.equal(
          (await correct(adminToken, status, bookingId)).status,
          200,
        );
        const outcome = await db.query(
          'SELECT t.status, f.status AS fee_status FROM trips t JOIN fees f ON f.trip_id=t.id WHERE t.id=$1',
          [bookingId],
        );
        assert.deepEqual(outcome.rows[0], { status, fee_status: expectedFee });
      }
      await db.query(
        "INSERT INTO notifications (user_id,trip_id,title,body,created_at) VALUES ($1,$2,'To-school trip approval needed','Review the trip', $3)",
        [admin, trip, Date.now()],
      );
      const inbox = await fetch(testOrigin + '/api/notifications', {
        headers: { Cookie: '__Host-zoomigo_session=' + adminToken },
      });
      const approval = (await inbox.json()).find(
        (item) => item.title === 'To-school trip approval needed',
      );
      assert.equal(approval.targetSection, 'driver-trips');
      assert.equal(approval.trip_id, Number(trip));
    } finally {
      await db.end();
    }
  },
);
