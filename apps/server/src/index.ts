import { createAppServer } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const server = createAppServer();

server.listen(config.port, () => {
  console.log(`Server listening on port ${config.port}`);
});
