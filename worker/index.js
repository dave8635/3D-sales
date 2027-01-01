import { SEED_SETS } from './seed-data.js';

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 512 * 1024;
const CATEGORIES = ['Streetwear', 'Tailoring', 'Knitwear', 'Preppy', 'Minimal', 'Avant-garde', 'Costume'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const FILE_KEY = /^[A-Za-z0-9_-]+\.glb$/;
const SEED_KEYS = new Set(SEED_SETS.map((seed) => seed.fileName));
const FILE_TOO_LARGE = 'That file is larger than 30 MB. Compress the GLB and try again.';

let readyPromise = null;

/* ------------------------------ responses ------------------------------ */

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function plain(message, status) {
  return new Response(message, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/* ------------------------------- helpers ------------------------------- */

function text(value, maxLength) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

function list(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fall through to comma-separated parsing.
    }
  }
  return trimmed.split(',');
}

function cleanList(value, { maxItems, maxLength, lower = false, stripHash = false }) {
  const seen = new Set();
  const out = [];
  for (const raw of list(value)) {
    let item = text(raw, maxLength);
    if (stripHash) item = item.replace(/^#+/, '');
    if (lower) item = item.toLowerCase();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

function cleanPalette(value) {
  const out = list(value)
    .map((color) => text(color, 7).toUpperCase())
    .filter((color) => HEX.test(color));
  const unique = [...new Set(out)].slice(0, 4);
  return unique.length ? unique : ['#1F1D1B', '#E2672B', '#EFE4D0'];
}

function formText(form, key) {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

function validGlb(buffer) {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  const magic = view.getUint32(0, false) === 0x676c5446; // "glTF"
  const version = view.getUint32(4, true) === 2;
  const declaredLength = view.getUint32(8, true);
  return magic && version && declaredLength > 12;
}

function randomHex(bytes) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
}

function safeJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/* ------------------------------- database ------------------------------ */

async function ensureReady(env) {
  if (!env.DB || !env.FILES) {
    throw new Error('The database or file storage is not attached to this deployment.');
  }
  if (!readyPromise) {
    readyPromise = (async () => {
      await env.DB.batch([
        env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS sets (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            designer TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            pieces TEXT NOT NULL,
            tags TEXT NOT NULL,
            palette TEXT NOT NULL,
            likes INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            featured INTEGER NOT NULL DEFAULT 0,
            model_key TEXT NOT NULL,
            file_size INTEGER NOT NULL DEFAULT 0
          )`,
        ),
        env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sets_created_at ON sets (created_at DESC)'),
      ]);

      const total = await env.DB.prepare('SELECT COUNT(*) AS total FROM sets').first();
      if (!total || Number(total.total) === 0) {
        await env.DB.batch(
          SEED_SETS.map((seed) =>
            env.DB.prepare(
              `INSERT OR IGNORE INTO sets
                (id, title, designer, category, description, pieces, tags, palette, likes, created_at, featured, model_key, file_size)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).bind(
              seed.id,
              seed.title,
              seed.designer,
              seed.category,
              seed.description,
              JSON.stringify(seed.pieces || []),
              JSON.stringify(seed.tags || []),
              JSON.stringify(seed.palette || []),
              Number(seed.likes) || 0,
              seed.createdAt,
              seed.featured ? 1 : 0,
              seed.fileName,
              Number(seed.fileSize) || 0,
            ),
          ),
        );
      }
    })().catch((error) => {
      readyPromise = null;
      throw error;
    });
  }
  await readyPromise;
}

function rowToSet(row) {
  return {
    id: row.id,
    title: row.title,
    designer: row.designer,
    category: row.category,
    description: row.description || '',
    pieces: safeJson(row.pieces, []),
    tags: safeJson(row.tags, []),
    palette: safeJson(row.palette, ['#1F1D1B', '#E2672B', '#EFE4D0']),
    likes: Number(row.likes) || 0,
    createdAt: row.created_at,
    featured: Boolean(row.featured),
    modelUrl: `/uploads/${row.model_key}`,
    fileSize: Number(row.file_size) || 0,
  };
}

/* -------------------------------- routes ------------------------------- */

async function listSets(env) {
  await ensureReady(env);
  const { results } = await env.DB.prepare('SELECT * FROM sets ORDER BY created_at DESC').all();
  return json((results || []).map(rowToSet));
}

async function createSet(request, env) {
  await ensureReady(env);

  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.startsWith('multipart/form-data')) {
    return json({ error: 'Add a .GLB model file to post your set.' }, 400);
  }

  const declaredSize = Number(request.headers.get('content-length')) || 0;
  if (declaredSize > MAX_BODY_BYTES) {
    return json({ error: FILE_TOO_LARGE }, 413);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: 'The upload could not be processed. Send one .GLB file and try again.' }, 400);
  }

  const file = form.get('model');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return json({ error: 'Add a .GLB model file to post your set.' }, 400);
  }
  if (!/\.glb$/i.test(file.name || '')) {
    return json({ error: 'Only .GLB files are accepted.' }, 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ error: FILE_TOO_LARGE }, 413);
  }

  const title = text(formText(form, 'title'), 60);
  const designer = text(formText(form, 'designer'), 40);
  const category = text(formText(form, 'category'), 40);
  const description = text(formText(form, 'description'), 600);

  if (title.length < 2) return json({ error: 'Give your set a title with at least 2 characters.' }, 400);
  if (designer.length < 2) return json({ error: 'Add the designer name with at least 2 characters.' }, 400);
  if (!CATEGORIES.includes(category)) return json({ error: 'Choose one of the listed categories.' }, 400);

  const buffer = await file.arrayBuffer();
  if (!validGlb(buffer)) {
    return json({ error: 'This file is not a valid GLB model. Export it again as binary glTF (.glb).' }, 400);
  }

  const pieces = cleanList(formText(form, 'pieces'), { maxItems: 8, maxLength: 40 });
  const tags = cleanList(formText(form, 'tags'), { maxItems: 8, maxLength: 24, lower: true, stripHash: true });
  const palette = cleanPalette(formText(form, 'palette'));

  const set = {
    id: randomHex(8),
    title,
    designer,
    category,
    description,
    pieces: pieces.length ? pieces : ['Clothing set'],
    tags,
    palette,
    likes: 0,
    createdAt: new Date().toISOString(),
    featured: false,
    modelUrl: '',
    fileSize: buffer.byteLength,
  };
  const modelKey = `${Date.now()}-${randomHex(5)}.glb`;

  await env.FILES.put(modelKey, buffer, {
    httpMetadata: {
      contentType: 'model/gltf-binary',
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  try {
    await env.DB.prepare(
      `INSERT INTO sets
        (id, title, designer, category, description, pieces, tags, palette, likes, created_at, featured, model_key, file_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        set.id,
        set.title,
        set.designer,
        set.category,
        set.description,
        JSON.stringify(set.pieces),
        JSON.stringify(set.tags),
        JSON.stringify(set.palette),
        set.likes,
        set.createdAt,
        0,
        modelKey,
        set.fileSize,
      )
      .run();
  } catch (error) {
    try {
      await env.FILES.delete(modelKey);
    } catch {
      // The database error is the one worth reporting.
    }
    throw error;
  }

  set.modelUrl = `/uploads/${modelKey}`;
  return json(set, 201);
}

async function likeSet(id, env) {
  await ensureReady(env);
  const row = await env.DB.prepare('UPDATE sets SET likes = likes + 1 WHERE id = ? RETURNING likes').bind(id).first();
  if (!row) return json({ error: 'That set is no longer in the library.' }, 404);
  return json({ likes: Number(row.likes) || 0 });
}

async function serveUpload(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return plain('Method not allowed.', 405);
  }
  if (!env.FILES) throw new Error('The file storage is not attached to this deployment.');

  let key;
  try {
    key = decodeURIComponent(url.pathname.slice('/uploads/'.length));
  } catch {
    return plain('Not found.', 404);
  }
  if (!FILE_KEY.test(key)) return plain('Not found.', 404);

  let object = await env.FILES.get(key);
  if (!object && SEED_KEYS.has(key)) {
    // The starter models travel with the site as static files. Copy one into
    // the bucket the first time it is requested so every model comes from R2.
    const seedResponse = await env.ASSETS.fetch(new Request(new URL(`/seeds/${key}`, url)));
    if (seedResponse.ok) {
      const bytes = await seedResponse.arrayBuffer();
      await env.FILES.put(key, bytes, {
        httpMetadata: {
          contentType: 'model/gltf-binary',
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
      object = await env.FILES.get(key);
    }
  }
  if (!object) return plain('Not found.', 404);

  return new Response(request.method === 'HEAD' ? null : object.body, {
    status: 200,
    headers: {
      'Content-Type': 'model/gltf-binary',
      'Content-Length': String(object.size),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Disposition': `inline; filename="${key}"`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function route(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === '/api/health') {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed.' }, 405);
    await ensureReady(env);
    const row = await env.DB.prepare('SELECT COUNT(*) AS total FROM sets').first();
    return json({ ok: true, sets: Number(row?.total) || 0 });
  }

  if (pathname === '/api/sets') {
    if (request.method === 'GET') return listSets(env);
    if (request.method === 'POST') return createSet(request, env);
    return json({ error: 'Method not allowed.' }, 405);
  }

  const likeMatch = pathname.match(/^\/api\/sets\/([^/]+)\/like$/);
  if (likeMatch) {
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    let id;
    try {
      id = decodeURIComponent(likeMatch[1]);
    } catch {
      return json({ error: 'That set is no longer in the library.' }, 404);
    }
    return likeSet(id, env);
  }

  if (pathname.startsWith('/api/')) return json({ error: 'API route not found.' }, 404);

  if (pathname.startsWith('/uploads/')) return serveUpload(request, env, url);

  if (request.method !== 'GET' && request.method !== 'HEAD') return plain('Method not allowed.', 405);
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (error) {
      console.error('[vestra]', error?.stack || error);
      return json({ error: 'Something went wrong on our side. Try again in a moment.' }, 500);
    }
  },
};
