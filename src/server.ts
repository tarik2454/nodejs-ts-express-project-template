import { createServer } from 'node:http';
import { createApp } from './app.js';
import { readConfig } from './config.js';

const config = readConfig();
const server = createServer(createApp(config));

server.once('error', error => {
  console.error('HTTP server error:', error);
  process.exitCode = 1;
});

server.listen(config.port, config.host, () => {
  console.log(`Listening on ${config.host}:${config.port}`);
});

function shutdown() {
  if (!server.listening) return;

  const deadline = setTimeout(() => server.closeAllConnections(), 10_000).unref();
  server.close(error => {
    clearTimeout(deadline);
    if (error) {
      console.error('HTTP shutdown failed:', error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
