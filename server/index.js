import 'dotenv/config';
import { createApp } from './app.js';
import { closeDb, getDb } from './db.js';

const PORT = Number(process.env.PORT || 3000);
const app = createApp({ serveStatic: true });

let server;

async function startServer() {
  try {
    const db = await getDb();
    console.log(`[DB] Terhubung ke MongoDB Atlas (${db.databaseName})`);
  } catch (err) {
    console.error('[DB] Peringatan koneksi awal gagal:', err.message);
  }

  server = app.listen(PORT, () => {
    console.log(`[API] Server WebGIS berjalan di http://localhost:${PORT}`);
  });
}

async function shutdown() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeDb();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();
