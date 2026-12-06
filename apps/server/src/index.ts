import { loadConfig } from './config.js';
import { createPool } from './persistence/db.js';
import { startServer } from './server.js';

const config = loadConfig();
const pool = createPool(config.databaseUrl);
const server = await startServer({ config, pool });
console.log(`Server listening on port ${server.port}`);

const shutdown = (): void => {
  void server
    .close()
    .then(() => pool.end())
    .finally(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
