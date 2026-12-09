import { createServer } from 'node:http';
import { openBpmStore } from './bpm-store.mjs';
import worker from '../dist/server/index.js';

const port = Number(process.env.PORT || 3000);
if (process.env.NODE_ENV === 'production' && !process.env.PUBLIC_ORIGIN) {
  throw new Error('Configura PUBLIC_ORIGIN con el dominio HTTPS de Takiwasi.');
}
const address = new URL(process.env.PUBLIC_ORIGIN || `http://localhost:${port}`);
const localHTTP = process.env.NODE_ENV !== 'production' && address.protocol === 'http:' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname);
if ((!localHTTP && address.protocol !== 'https:') || address.pathname !== '/' ||
    address.username || address.password || address.search || address.hash) {
  throw new Error('PUBLIC_ORIGIN debe ser un origen HTTPS o localhost de desarrollo.');
}
const origin = address.origin;
const env = { ...process.env, PUBLIC_ORIGIN: origin, bpmStore: openBpmStore(process.env.BPM_DB_PATH || 'data/takiwasi.sqlite') };

createServer(async (incoming, outgoing) => {
  try {
    const headers = new Headers();
    for (const name of ['cookie', 'origin', 'content-type']) {
      if (incoming.headers[name]) headers.set(name, incoming.headers[name]);
    }
    let body;
    const isJson = ['POST', 'PUT'].includes(incoming.method) &&
      incoming.url.startsWith('/api/discogs/') &&
      String(incoming.headers['content-type'] ?? '').startsWith('application/json');
    if (isJson) {
      const limit = incoming.url.startsWith('/api/discogs/bpms/') ? 2048 : 262144;
      const chunks = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > limit) {
          outgoing.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }
    const request = new Request(origin + incoming.url, { method: incoming.method, headers, body });
    const response = await worker.fetch(request, env);
    outgoing.statusCode = response.status;
    for (const [name, value] of response.headers) {
      if (name !== 'set-cookie') outgoing.setHeader(name, value);
    }
    outgoing.setHeader('set-cookie', response.headers.getSetCookie());
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end();
  }
}).listen(port, '0.0.0.0', () => console.log(`Takiwasi escucha en el puerto ${port}`));
