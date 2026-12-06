import http from 'http';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from './config/db.js';
import { getJwtSecret } from './utils/jwtSecret.js';
import { attachSocketIO, createBackendApp } from './app.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  getJwtSecret();
  await connectDB();

  const app = createBackendApp({ mountApiFallback: true });
  const server = http.createServer(app);
  attachSocketIO(server);

  server.listen(PORT, () => {
    console.log(`Sahulat Backend running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Sahulat Backend:', err.message || err);
  process.exit(1);
});
