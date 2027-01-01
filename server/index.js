import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_SETS } from './seed-sets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'data');
const uploadDir = path.join(dataDir, 'uploads');
const dataFile = path.join(dataDir, 'sets.json');
const distDir = path.join(root, 'dist');
const port = Number(process.env.PORT) || 3000;

fs.mkdirSync(uploadDir, { recursive: true });

export const CATEGORIES = ['Streetwear', 'Tailoring', 'Knitwear', 'Preppy', 'Minimal', 'Avant-garde', 'Costume'];
const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const HEX = /^#[0-9a-fA-F]{6}$/;

/* ----------------------------- data store ----------------------------- */

function seedDatabase() {
  const seeded = SEED_SETS.map(({ fileName, ...meta }) => {
    let fileSize = 0;
    try {
      fileSize = fs.statSync(path.join(uploadDir, fileName)).size;
    } catch {
      // The GLB has not been generated yet. The card still loads if it appears later.
    }
    return { ...meta, modelUrl: `/uploads/${fileName}`, fileSize };
  });
  fs.writeFileSync(dataFile, `${JSON.stringify(seeded, null, 2)}\n`);
  return seeded;
}

function loadSets() {
  try {
    const parsed = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (Array.isArray(parsed)) return parsed;
    console.error('[vestra] data/sets.json is not an array. Rebuilding the starter library.');
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[vestra] Could not read data/sets.json:', error.message);
    }
  }
  return seedDatabase();
}

function saveSets(sets) {
  const tempFile = `${dataFile}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, `${JSON.stringify(sets, null, 2)}\n`);
  fs.renameSync(tempFile, dataFile);
}

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Nothing to clean up.
  }
}

/* ------------------------------ helpers ------------------------------- */

function text(value, maxLength) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

function list(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  const trimmed = value.trim();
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
    .map((c) => text(c, 7).toUpperCase())
    .filter((c) => HEX.test(c));
  const unique = [...new Set(out)].slice(0, 4);
  return unique.length ? unique : ['#1F1D1B', '#E2672B', '#EFE4D0'];
}

function validGlb(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    return header.toString('ascii', 0, 4) === 'glTF' && header.readUInt32LE(4) === 2 && header.readUInt32LE(8) > 12;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/* ------------------------------- uploads ------------------------------ */

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, _file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.glb`),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20 },
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname || '').toLowerCase() !== '.glb') {
      cb(Object.assign(new Error('Only .GLB files are accepted.'), { status: 400 }));
      return;
    }
    cb(null, true);
  },
});

/* -------------------------------- app --------------------------------- */

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, sets: loadSets().length });
});

app.get('/api/sets', (_req, res) => {
  const sets = loadSets().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(sets);
});

app.post('/api/sets', upload.single('model'), (req, res) => {
  const fail = (status, message) => {
    safeUnlink(req.file?.path);
    const error = new Error(message);
    error.status = status;
    throw error;
  };

  if (!req.file) fail(400, 'Add a .GLB model file to post your set.');

  const title = text(req.body.title, 60);
  const designer = text(req.body.designer, 40);
  const category = text(req.body.category, 40);
  const description = text(req.body.description, 600);

  if (title.length < 2) fail(400, 'Give your set a title with at least 2 characters.');
  if (designer.length < 2) fail(400, 'Add the designer name with at least 2 characters.');
  if (!CATEGORIES.includes(category)) fail(400, 'Choose one of the listed categories.');
  if (!validGlb(req.file.path)) fail(400, 'This file is not a valid GLB model. Export it again as binary glTF (.glb).');

  const pieces = cleanList(req.body.pieces, { maxItems: 8, maxLength: 40 });
  const tags = cleanList(req.body.tags, { maxItems: 8, maxLength: 24, lower: true, stripHash: true });
  const palette = cleanPalette(req.body.palette);

  const set = {
    id: crypto.randomBytes(8).toString('hex'),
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
    modelUrl: `/uploads/${req.file.filename}`,
    fileSize: req.file.size,
  };

  const sets = loadSets();
  sets.unshift(set);
  saveSets(sets);
  res.status(201).json(set);
});

app.post('/api/sets/:id/like', (req, res) => {
  const sets = loadSets();
  const set = sets.find((item) => item.id === req.params.id);
  if (!set) {
    res.status(404).json({ error: 'That set is no longer in the library.' });
    return;
  }
  set.likes = Math.max(0, Number(set.likes) || 0) + 1;
  saveSets(sets);
  res.json({ likes: set.likes });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use(
  '/uploads',
  express.static(uploadDir, {
    fallthrough: false,
    maxAge: '1h',
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }),
);

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, _next) => {
  if (req.file?.path) safeUnlink(req.file.path);

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'That file is larger than 30 MB. Compress the GLB and try again.' });
      return;
    }
    res.status(400).json({ error: 'The upload could not be processed. Send one .GLB file and try again.' });
    return;
  }

  if (err.type === 'entity.too.large') {
    res.status(413).json({ error: 'The request is too large.' });
    return;
  }

  const status = Number(err.status) || 500;
  if (status >= 500) console.error('[vestra]', err);
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on our side. Try again in a moment.' : err.message,
  });
});

// Make sure the data folder is ready before the first request.
if (!fs.existsSync(dataFile)) seedDatabase();

app.listen(port, '0.0.0.0', () => {
  console.log(`VESTRA is running at http://localhost:${port}`);
});
