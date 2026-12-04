import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureCacheHydrated,
  getHealthPayload,
  processCombinePayload,
  processReportPayload,
  processWordChainPayload,
  type ApiRouteResult,
} from './src/server/craftApiService.ts';
import { extractErrorMessage } from './src/server/geminiQuota.ts';

async function startServer(): Promise<void> {
  await ensureCacheHydrated();

  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '64kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    next(err);
  });

  const handleAsyncRoute = (fn: (req: Request) => Promise<ApiRouteResult>) => {
    return (req: Request, res: Response) => {
      fn(req)
        .then((result) => {
          if (!res.headersSent) {
            res.status(result.status).json(result.body);
          }
        })
        .catch((err) => {
          console.error('[API Route Error]', extractErrorMessage(err));
          if (!res.headersSent) {
            res.status(500).json({ error: 'Internal server error.' });
          }
        });
    };
  };

  app.get('/api/health', handleAsyncRoute(() => getHealthPayload()));
  app.post('/api/craft', handleAsyncRoute((req) => processCombinePayload(req.body, false)));
  app.post('/api/combine', handleAsyncRoute((req) => processCombinePayload(req.body, false)));
  app.post('/api/proxy/combine', handleAsyncRoute((req) => processCombinePayload(req.body, true)));
  app.post('/api/word-chain', handleAsyncRoute((req) => processWordChainPayload(req.body)));
  app.post('/api/report', handleAsyncRoute((req) => processReportPayload(req.body)));

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  app.get('/privacy', (_req, res) => {
    const targetDir = process.env.NODE_ENV === 'production' ? 'dist' : 'public';
    res.sendFile(path.join(__dirname, targetDir, 'privacy.html'));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AI Craft server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
