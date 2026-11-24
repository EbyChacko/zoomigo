export function databaseConnection(databaseUrl) {
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');
  const url = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(url.protocol))
    throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  url.searchParams.delete('ssl');
  url.searchParams.set('sslmode', 'verify-full');
  return { connectionString: url.toString() };
}
