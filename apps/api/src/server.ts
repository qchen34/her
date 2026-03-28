// TypeScript draft of the API health server; currently kept as reference and not used by dev script.
import { createServer } from 'node:http';
import { HealthResponse } from '@her/shared-types';

const PORT = Number(process.env.PORT ?? 3001);

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/health' && req.method === 'GET') {
    const body: HealthResponse = {
      service: 'her-api',
      status: 'ok',
      timestamp: new Date().toISOString()
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});
