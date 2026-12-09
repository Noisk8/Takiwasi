import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import { build } from './build.mjs';

let server;
let timer;

async function restart() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      await build();
      if (server) {
        const previous = server;
        server = null;
        previous.kill('SIGTERM');
      }
      server = spawn(process.execPath, ['scripts/server.mjs'], {
        stdio: 'inherit',
        env: { ...process.env, NODE_ENV: 'development' }
      });
      server.on('exit', (code, signal) => {
        if (server && !signal && code) console.error(`Servidor detenido (código ${code}).`);
      });
      console.log('Takiwasi actualizado. Recarga la página.');
    } catch (error) {
      console.error('No se pudo compilar. Corrige el error para reintentar.');
      console.error(error.message);
    }
  }, 160);
}

const directories = ['src', 'worker', 'scripts', 'netlify'];
const watchers = directories.map(directory => watch(directory, { recursive: true }, (_event, filename) => {
  if (!filename || /(^|[/\\])(?:\.git|node_modules|dist|data|\.netlify)([/\\]|$)|\.sqlite(?:-wal|-shm)?$/.test(filename)) return;
  if (/\.(html|mjs|js|css|svg|png|webmanifest|json)$/.test(filename)) restart();
}));

function stop() {
  for (const watcher of watchers) watcher.close();
  clearTimeout(timer);
  server?.kill('SIGTERM');
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
await restart();
