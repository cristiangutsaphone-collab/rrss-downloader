import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { ExtractionError, extractMediaFromUrl } from './server/extractors.ts';
import {
  detectPlatformFromUrl,
  isAllowedMediaCdnUrl,
  sanitizeFilename,
  verifyMediaToken,
} from './server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const MEDIA_FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: '*/*',
};

async function fetchCdnMedia(
  startUrl: string,
  extraHeaders: Record<string, string> = {},
  maxRedirects = 4
): Promise<globalThis.Response> {
  let currentUrl = startUrl;
  for (let i = 0; i <= maxRedirects; i++) {
    if (!isAllowedMediaCdnUrl(currentUrl)) {
      throw new Error('Disallowed media CDN host');
    }

    const res = await fetch(currentUrl, {
      headers: {
        ...MEDIA_FETCH_HEADERS,
        ...extraHeaders,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(30000),
    });

    if (
      res.status >= 300 &&
      res.status < 400 &&
      res.headers.get('location')
    ) {
      const nextUrl = new URL(res.headers.get('location')!, currentUrl).toString();
      currentUrl = nextUrl;
      continue;
    }

    return res;
  }

  throw new Error('Too many CDN redirects');
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/extract', async (req, res) => {
    const rawUrl = req.body?.url;
    const instagramSessionId =
      typeof req.body?.instagramSessionId === 'string'
        ? req.body.instagramSessionId
        : undefined;

    if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
      res.status(400).json({
        error: 'Pega un enlace válido de TikTok, Instagram o Facebook.',
      });
      return;
    }

    if (rawUrl.length > 2048) {
      res.status(400).json({
        error: 'El enlace es demasiado largo.',
      });
      return;
    }

    const detected = detectPlatformFromUrl(rawUrl);
    if (!detected) {
      res.status(400).json({
        error:
          'Solo se admiten enlaces válidos de TikTok, Instagram o Facebook.',
      });
      return;
    }

    try {
      const media = await extractMediaFromUrl(
        detected.platform,
        detected.normalizedUrl.toString(),
        instagramSessionId
      );
      res.json(media);
    } catch (err) {
      if (err instanceof ExtractionError) {
        res.status(err.status).json({
          error: err.message,
          requiresCookie: Boolean(err.requiresCookie),
        });
        return;
      }

      res.status(500).json({
        error:
          'Ocurrió un error al analizar el video. Intenta nuevamente en unos segundos.',
      });
    }
  });

  app.get('/api/download', async (req, res) => {
    const targetUrl = typeof req.query.u === 'string' ? req.query.u : '';
    const exp = typeof req.query.exp === 'string' ? req.query.exp : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';
    const rawName =
      typeof req.query.name === 'string' ? req.query.name : 'dmstudio_video.mp4';
    const isPreview = req.query.preview === '1';

    if (!verifyMediaToken(targetUrl, 'download', exp, sig)) {
      res.status(403).json({ error: 'Enlace de descarga expirado o no válido.' });
      return;
    }

    const ext: 'mp4' | 'mp3' = rawName.toLowerCase().endsWith('.mp3')
      ? 'mp3'
      : 'mp4';
    const safeFilename = sanitizeFilename(
      rawName.replace(/\.(mp4|mp3)$/i, ''),
      ext
    );

    try {
      const extraHeaders: Record<string, string> = {};
      if (typeof req.headers.range === 'string') {
        extraHeaders.Range = req.headers.range;
      }

      if (targetUrl.includes('tiktok') || targetUrl.includes('tikwm')) {
        extraHeaders.Referer = 'https://www.tiktok.com/';
      }

      const upstream = await fetchCdnMedia(targetUrl, extraHeaders);
      if (!upstream.ok && upstream.status !== 206) {
        res.status(502).json({
          error: 'No se pudo descargar el archivo desde el servidor de origen.',
        });
        return;
      }

      res.status(upstream.status);
      const contentType =
        upstream.headers.get('content-type') ||
        (ext === 'mp3' ? 'audio/mpeg' : 'video/mp4');
      res.setHeader('Content-Type', contentType);

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) {
        res.setHeader('Content-Length', contentLength);
      }

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }

      const acceptRanges = upstream.headers.get('accept-ranges');
      if (acceptRanges) {
        res.setHeader('Accept-Ranges', acceptRanges);
      }

      res.setHeader(
        'Content-Disposition',
        isPreview
          ? `inline; filename="${safeFilename}"`
          : `attachment; filename="${safeFilename}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import('node:stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end();
        } else {
          res.destroy();
        }
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({
          error: 'Error al transmitir el archivo multimedia.',
        });
      }
    }
  });

  app.get('/api/thumbnail', async (req, res) => {
    const targetUrl = typeof req.query.u === 'string' ? req.query.u : '';
    const exp = typeof req.query.exp === 'string' ? req.query.exp : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

    if (!verifyMediaToken(targetUrl, 'thumbnail', exp, sig)) {
      res.status(403).end();
      return;
    }

    try {
      const upstream = await fetchCdnMedia(targetUrl);
      if (!upstream.ok) {
        res.status(404).end();
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(415).end();
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      res.status(404).end();
    }
  });

  const httpServer = http.createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(hmrDisabled
          ? { hmr: false as const, ws: false as const }
          : { hmr: { server: httpServer } }),
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patched = transformed.code.replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/,
            '/* HMR disabled */'
          );
          res.setHeader('Content-Type', 'application/javascript');
          res.send(patched);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`DM Studio RRSS Downloader server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
