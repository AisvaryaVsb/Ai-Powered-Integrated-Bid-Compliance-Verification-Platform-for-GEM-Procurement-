import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';

let pgInstance: EmbeddedPostgres | null = null;

function isPortOpen(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(800);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
    socket.connect(port, host);
  });
}

export async function ensurePostgresRunning(): Promise<void> {
  if (process.env.USE_EMBEDDED_POSTGRES !== 'true') {
    return;
  }

  const port = Number(process.env.EMBEDDED_PG_PORT || 5433);
  const alreadyListening = await isPortOpen(port);
  if (alreadyListening) {
    return;
  }

  const dataDir = path.resolve(process.cwd(), '.pgdata');
  const firstInit = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));

  pgInstance = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    onLog: () => {},
    onError: (err) => console.error('[EmbeddedPostgres]', err),
  });

  if (firstInit) {
    await pgInstance.initialise();
  }
  await pgInstance.start();

  try {
    await pgInstance.createDatabase('gem_compliance');
  } catch {
    // Database already exists on persistent restart
  }

  console.log(`[PostgreSQL] Embedded PostgreSQL running on port ${port}`);
}

export async function stopEmbeddedPostgres(): Promise<void> {
  if (pgInstance) {
    await pgInstance.stop();
    pgInstance = null;
  }
}
