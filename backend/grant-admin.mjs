// Local operator tool. Requires Docker access to the project's PostgreSQL container.
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const prompt = createInterface({ input: process.stdin, output: process.stdout });
try {
  const email = (await prompt.question('Your registered CineBook email: ')).trim().toLowerCase();
  if (!email || /[\r\n\0]/.test(email)) throw new Error('Enter a registered email.');
  const result = execFileSync('docker', ['exec', '-i', 'movie-booking-postgres', 'sh', '-c',
    'exec psql -XAtq -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v "email=$1"',
    'grant-admin', email], {
    input: `WITH granted AS (
      UPDATE users SET role=CASE WHEN role='STAFF' THEN 'STAFF_ADMIN' ELSE 'ADMIN' END,
          updated_at=now()
      WHERE email=:'email' AND role IN ('USER','STAFF')
      RETURNING role
    )
    SELECT 'granted' FROM granted
    UNION ALL
    SELECT 'existing' FROM users WHERE email=:'email' AND role IN ('ADMIN','STAFF_ADMIN');`,
    encoding: 'utf8',
  });
  const status = result.trim();
  if (status === 'granted') console.log('Admin access granted. Refresh http://localhost:5173/admin.html');
  else if (status === 'existing') console.log('Already an admin. Open http://localhost:5173/admin.html');
  else console.log('No eligible account found. Check your registered email.');
} finally {
  prompt.close();
}
