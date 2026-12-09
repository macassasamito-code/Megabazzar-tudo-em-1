// Cap Rust/libuv thread pools before loading Vite/Rolldown/Tailwind on shared hosting (e.g. Hostinger CloudLinux)
process.env.RAYON_NUM_THREADS ||= '1';
process.env.TOKIO_WORKER_THREADS ||= '1';
process.env.UV_THREADPOOL_SIZE ||= '2';

import express from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');
const viteConfigPath = path.join(__dirname, 'vite.config.ts');
const viteBinPath = path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');

let buildPromise = null;
let lastBuildError = null;

// Hostinger/Passenger daemon containers can expose an invalid fd 0 where accessing process.stdin
// inside `import 'node:process'` throws `Error: open EEXIST` on `new Socket({ fd: 0 })`.
function ensureSafeStdio() {
  try {
    void process.stdin;
  } catch {
    const emptyStdin = new Readable({
      read() {
        this.push(null);
      },
    });
    Object.defineProperty(emptyStdin, 'isTTY', { value: false, configurable: true });
    Object.defineProperty(process, 'stdin', {
      value: emptyStdin,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }
}

function runViteBuildSubprocess() {
  return new Promise((resolve, reject) => {
    const useViteBin = fs.existsSync(viteBinPath);
    const cmd = useViteBin ? process.execPath : process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const args = useViteBin ? [viteBinPath, 'build'] : ['run', 'build'];

    execFile(
      cmd,
      args,
      {
        cwd: __dirname,
        env: {
          ...process.env,
          NODE_ENV: 'production',
          RAYON_NUM_THREADS: '1',
          TOKIO_WORKER_THREADS: '1',
          UV_THREADPOOL_SIZE: '2',
        },
        // Ignore fd 0 (/dev/null) so child process never hits EEXIST on inherited daemon stdin
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 10 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        if (stdout) console.log(stdout);
        if (stderr) console.error(stderr);
        if (error) {
          reject(error);
          return;
        }
        resolve();
      }
    );
  });
}

async function runViteBuild() {
  console.log('dist/index.html não encontrado. A compilar aplicação automaticamente...');
  ensureSafeStdio();
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    try {
      const { build } = await import('vite');
      await build({
        root: __dirname,
        configFile: viteConfigPath,
        mode: 'production',
        logLevel: 'info',
      });
    } catch (inProcessErr) {
      console.warn(
        'Compilação in-process falhou, tentando subprocesso isolado:',
        inProcessErr instanceof Error ? inProcessErr.message : inProcessErr
      );
      await runViteBuildSubprocess();
    }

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
