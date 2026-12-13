import 'dotenv/config';
import { execSync } from 'node:child_process';
import { ensurePostgresRunning, stopEmbeddedPostgres } from './postgres.js';

async function main() {
  await ensurePostgresRunning();
  console.log('[DB Setup] Running prisma db push...');
  execSync('npx prisma db push --skip-generate', { stdio: 'inherit' });
  console.log('[DB Setup] Schema pushed successfully.');
  await stopEmbeddedPostgres();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('[DB Setup] Error:', err);
  await stopEmbeddedPostgres();
  process.exit(1);
});
