import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distIndex = path.join(rootDir, 'dist', 'index.html');
const viteConfig = path.join(rootDir, 'vite.config.ts');

if (process.env.SKIP_POSTINSTALL_BUILD === '1') {
  process.exit(0);
}

if (!fs.existsSync(distIndex) && fs.existsSync(viteConfig)) {
  process.env.RAYON_NUM_THREADS ||= '1';
  process.env.TOKIO_WORKER_THREADS ||= '1';
  process.env.UV_THREADPOOL_SIZE ||= '2';

  try {
    const { build } = await import('vite');
    console.log('[postinstall] Compilando aplicação para produção (dist/)...');
    await build({
      root: rootDir,
      configFile: viteConfig,
      mode: 'production',
    });
    console.log('[postinstall] Compilação concluída com sucesso.');
  } catch (err) {
    console.warn(
      '[postinstall] Aviso: não foi possível compilar durante o install:',
      err instanceof Error ? err.message : err
    );
  }
}
