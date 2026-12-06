import { createServer, type Server } from 'node:http';

/** Plain HTTP server for the health endpoint; Socket.IO attaches to the same server. */
export function createAppServer(checkDatabase?: () => Promise<void>): Server {
  return createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      const check = checkDatabase ? checkDatabase() : Promise.resolve();
      check.then(
        () => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ status: 'ok' }));
        },
        () => {
          res.writeHead(503, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ status: 'unavailable' }));
        },
      );
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });
}
