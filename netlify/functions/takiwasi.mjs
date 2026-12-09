import { getStore } from '@netlify/blobs';
import worker from '../../dist/server/index.js';
import { netlifyBpmStore } from '../../scripts/netlify-bpm-store.mjs';

export const config = { path: '/*' };

export default async function handle(request) {
  const origin = process.env.PUBLIC_ORIGIN;
  const privateError = (text, status) => new Response(text, {
    status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  });
  if (!origin || !origin.startsWith('https://') || URL.canParse(origin) === false ||
      new URL(origin).origin !== origin) {
    return privateError('Configura PUBLIC_ORIGIN con el origen HTTPS de Takiwasi, sin barra final.', 503);
  }
  const url = new URL(request.url);
  if (url.origin !== origin) return privateError('Abre Takiwasi en su dominio configurado.', 404);
  try {
    const env = { ...process.env, PUBLIC_ORIGIN: origin, NODE_ENV: 'production' };
    if (url.pathname.startsWith('/api/discogs/')) {
      env.bpmStore = netlifyBpmStore(getStore({ name: 'takiwasi-bpms', consistency: 'strong' }));
    }
    return await worker.fetch(request, env);
  } catch {
    return privateError('No se pudo completar la solicitud. Inténtalo de nuevo.', 503);
  }
}
