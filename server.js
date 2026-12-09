// Cap Rust/libuv thread pools before loading Vite/Rolldown/Tailwind on shared hosting (e.g. Hostinger CloudLinux)
process.env.RAYON_NUM_THREADS ||= '1';
process.env.TOKIO_WORKER_THREADS ||= '1';
process.env.UV_THREADPOOL_SIZE ||= '2';

import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const viteConfigPath = path.join(__dirname, 'vite.config.ts');

let buildPromise = null;
let lastBuildError = null;

async function runViteBuild() {
  console.log('dist/index.html não encontrado. A compilar aplicação automaticamente...');
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const { build } = await import('vite');
    await build({
      root: __dirname,
      configFile: viteConfigPath,
      mode: 'production',
      logLevel: 'info',
    });
    if (!fs.existsSync(indexHtmlPath)) {
      throw new Error('Build concluído mas dist/index.html não foi gerado.');
    }
    lastBuildError = null;
    console.log('Compilação automática concluída com sucesso.');
  } catch (err) {
    lastBuildError = err instanceof Error ? `${err.message}` : String(err);
    throw err;
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
}

function ensureBuilt() {
  if (fs.existsSync(indexHtmlPath)) {
    return Promise.resolve();
  }
  if (!buildPromise) {
    buildPromise = runViteBuild().finally(() => {
      buildPromise = null;
    });
  }
  return buildPromise;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers compatible with Firebase Google Sign-In popups & PWA
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Health check endpoint for Hostinger / container readiness probes
app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    built: fs.existsSync(indexHtmlPath),
    building: Boolean(buildPromise),
    node: process.version,
    lastBuildError,
  });
});

// Ensure production bundle exists if Hostinger started server.js without running "npm run build"
app.use(async (_req, res, next) => {
  if (fs.existsSync(indexHtmlPath)) {
    next();
    return;
  }
  try {
    await ensureBuilt();
    next();
  } catch (err) {
    console.error('Erro ao compilar aplicação automaticamente:', err);
    const detail = err instanceof Error ? err.message : String(err);
    res
      .status(503)
      .type('text/plain; charset=utf-8')
      .send(
        `Falha ao compilar a aplicação automaticamente (Node ${process.version}).\nDetalhe: ${detail}\nExecute "npm run build" no painel ou verifique se a versão do Node.js está em 20.19+ / 22.x.`
      );
  }
});

// Serve static production assets from dist/
app.use(
  express.static(distDir, {
    index: false,
    setHeaders(res, filePath) {
      const base = path.basename(filePath);
      if (
        base === 'index.html' ||
        base === 'sw.js' ||
        base === 'registerSW.js' ||
        base === 'manifest.webmanifest'
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

// SPA fallback for React Router routes (/servicos, /loja/:slug, /painel-demo, /admin, etc.)
app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  if (!fs.existsSync(indexHtmlPath)) {
    res
      .status(503)
      .type('text/plain; charset=utf-8')
      .send('Aplicação ainda não compilada. Execute "npm run build" antes de iniciar.');
    return;
  }

  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(indexHtmlPath);
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, '0.0.0.0', () => {
  console.log(`MEGABAZZAR server listening on port ${port} (Node ${process.version})`);
  if (!fs.existsSync(indexHtmlPath)) {
    void ensureBuilt().catch((err) => {
      console.error('Erro na compilação automática inicial:', err);
    });
  }
});
