import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GRIDS_DIR = path.resolve(__dirname, '.data', 'grids');
const VALID_GRID_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_SAMPLE_PATH_RE = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i;
const MAX_POSTS = 60;
const MAX_IMAGE_DATA_LENGTH = 4_000_000; // ~3MB binary image per post

interface SerializedPost {
  id: string;
  imageDataUrl: string;
  isSample: boolean;
  focalPoint: 'top' | 'center' | 'bottom';
  caption: string;
  fileName: string;
  createdAt: number;
}

interface SerializedProfile {
  handle: string;
  displayName: string;
  category: string;
  bio: string;
  website: string;
  followersLabel: string;
  followingLabel: string;
  avatarDataUrl: string | null;
}

interface SerializedSettings {
  aspectRatio: '3:4' | '1:1';
  gutterSize: 'tight' | 'airy';
}

interface SharedGridDocument {
  id: string;
  version: 1;
  updatedAt: number;
  profile: SerializedProfile;
  settings: SerializedSettings;
  posts: SerializedPost[];
}

function clampString(value: unknown, maxLength: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLength);
}

function isSafeImageSrc(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_IMAGE_DATA_LENGTH) {
    return false;
  }
  return SAFE_DATA_IMAGE_RE.test(value) || SAFE_SAMPLE_PATH_RE.test(value);
}

function sanitizeGridPayload(
  body: unknown,
  id: string
): { ok: true; doc: SharedGridDocument } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid JSON payload.' };
  }

  const record = body as Record<string, unknown>;
  const rawProfile = record.profile as Record<string, unknown> | undefined;
  const rawSettings = record.settings as Record<string, unknown> | undefined;
  const rawPosts = record.posts;

  if (!rawProfile || typeof rawProfile !== 'object') {
    return { ok: false, error: 'Missing profile data.' };
  }
  if (!rawSettings || typeof rawSettings !== 'object') {
    return { ok: false, error: 'Missing grid settings.' };
  }
  if (!Array.isArray(rawPosts)) {
    return { ok: false, error: 'Posts must be an array.' };
  }
  if (rawPosts.length > MAX_POSTS) {
    return { ok: false, error: `A shared grid can include up to ${MAX_POSTS} posts.` };
  }

  let avatarDataUrl: string | null = null;
  if (rawProfile.avatarDataUrl !== null && rawProfile.avatarDataUrl !== undefined) {
    if (typeof rawProfile.avatarDataUrl !== 'string' || !SAFE_DATA_IMAGE_RE.test(rawProfile.avatarDataUrl)) {
      return { ok: false, error: 'Invalid avatar image format.' };
    }
    if (rawProfile.avatarDataUrl.length > MAX_IMAGE_DATA_LENGTH) {
      return { ok: false, error: 'Avatar image exceeds maximum size.' };
    }
    avatarDataUrl = rawProfile.avatarDataUrl;
  }

  const profile: SerializedProfile = {
    handle: clampString(rawProfile.handle, 60, 'atelier.nord'),
    displayName: clampString(rawProfile.displayName, 80, 'Atelier Nord'),
    category: clampString(rawProfile.category, 60, ''),
    bio: clampString(rawProfile.bio, 400, ''),
    website: clampString(rawProfile.website, 160, ''),
    followersLabel: clampString(rawProfile.followersLabel, 24, '0'),
    followingLabel: clampString(rawProfile.followingLabel, 24, '0'),
    avatarDataUrl,
  };

  const settings: SerializedSettings = {
    aspectRatio: rawSettings.aspectRatio === '1:1' ? '1:1' : '3:4',
    gutterSize: rawSettings.gutterSize === 'airy' ? 'airy' : 'tight',
  };

  const posts: SerializedPost[] = [];
  for (let i = 0; i < rawPosts.length; i += 1) {
    const item = rawPosts[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `Invalid post entry at index ${i}.` };
    }
    const p = item as Record<string, unknown>;
    if (!isSafeImageSrc(p.imageDataUrl)) {
      return { ok: false, error: `Unsupported or oversized image at post #${i + 1}.` };
    }
    const focal =
      p.focalPoint === 'top' || p.focalPoint === 'bottom' ? p.focalPoint : 'center';
    const postId = clampString(p.id, 100, `post-${i}`).replace(/[^A-Za-z0-9_-]/g, '-');

    posts.push({
      id: postId || `post-${i}`,
      imageDataUrl: p.imageDataUrl,
      isSample: Boolean(p.isSample) && SAFE_SAMPLE_PATH_RE.test(p.imageDataUrl),
      focalPoint: focal,
      caption: clampString(p.caption, 1000, ''),
      fileName: clampString(p.fileName, 140, `image-${i + 1}.jpg`),
      createdAt: typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
    });
  }

  return {
    ok: true,
    doc: {
      id,
      version: 1,
      updatedAt: Date.now(),
      profile,
      settings,
      posts,
    },
  };
}

function resolveGridPath(gridId: string): string | null {
  if (!VALID_GRID_ID_RE.test(gridId)) {
    return null;
  }
  const candidate = path.resolve(GRIDS_DIR, `${gridId}.json`);
  if (!candidate.startsWith(GRIDS_DIR + path.sep)) {
    return null;
  }
  return candidate;
}

async function startServer() {
  await fs.mkdir(GRIDS_DIR, { recursive: true });

  const app = express();
  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/grids', async (req: Request, res: Response) => {
    try {
      const id = crypto.randomBytes(9).toString('base64url');
      const filePath = resolveGridPath(id);
      if (!filePath) {
        res.status(500).json({ error: 'Failed to allocate share ID.' });
        return;
      }

      const validation = sanitizeGridPayload(req.body, id);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      await fs.writeFile(filePath, JSON.stringify(validation.doc), 'utf8');
      res.status(201).json({
        id: validation.doc.id,
        updatedAt: validation.doc.updatedAt,
      });
    } catch {
      res.status(500).json({ error: 'Unable to save shared grid.' });
    }
  });

  app.get('/api/grids/:id', async (req: Request, res: Response) => {
    try {
      const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const filePath = resolveGridPath(idParam);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid shared grid ID.' });
        return;
      }

      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as SharedGridDocument;
      res.json(parsed);
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr && nodeErr.code === 'ENOENT') {
        res.status(404).json({ error: 'Shared grid not found.' });
        return;
      }
      res.status(500).json({ error: 'Unable to load shared grid.' });
    }
  });

  app.put('/api/grids/:id', async (req: Request, res: Response) => {
    try {
      const idParam = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const filePath = resolveGridPath(idParam);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid shared grid ID.' });
        return;
      }

      // Ensure the target shared grid already exists
      try {
        await fs.access(filePath);
      } catch {
        res.status(404).json({ error: 'Shared grid not found.' });
        return;
      }

      const validation = sanitizeGridPayload(req.body, idParam);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      await fs.writeFile(filePath, JSON.stringify(validation.doc), 'utf8');
      res.json({
        id: validation.doc.id,
        updatedAt: validation.doc.updatedAt,
      });
    } catch {
      res.status(500).json({ error: 'Unable to update shared grid.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gridcraft server listening on http://localhost:${PORT}`);
  });
}

void startServer();
