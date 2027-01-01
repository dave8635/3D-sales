export const CATEGORIES = ['Streetwear', 'Tailoring', 'Knitwear', 'Preppy', 'Minimal', 'Avant-garde', 'Costume'];

export const PALETTE_PRESETS = [
  { name: 'Amber', colors: ['#E2672B', '#2B2927', '#EFE4D0'] },
  { name: 'Porcelain', colors: ['#ECE6D9', '#1F1D1B', '#C7A15A'] },
  { name: 'Cobalt', colors: ['#2E54D4', '#1A1C22', '#F2EDE3'] },
  { name: 'Moss', colors: ['#5B6B3C', '#E7DDC5', '#B45A34'] },
  { name: 'Cherry', colors: ['#C6322A', '#F2EAD9', '#282421'] },
];

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCount(value) {
  const number = Number(value) || 0;
  if (number < 1000) return String(number);
  return `${(number / 1000).toFixed(number < 10000 ? 1 : 0)}k`;
}

export function pad2(value) {
  return String(value).padStart(2, '0');
}

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return { r: 31, g: 29, b: 27 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgba(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function paletteBackground(palette = [], strength = 1) {
  const [a = '#E2672B', b = '#2B2927', c = '#EFE4D0'] = palette;
  const k = (value) => Math.min(1, Math.max(0, value * strength));
  return {
    backgroundImage: [
      `radial-gradient(ellipse at 50% 34%, rgba(255,255,255,${k(0.92)}) 0%, rgba(255,255,255,${k(0.42)}) 38%, rgba(255,255,255,0) 70%)`,
      `linear-gradient(152deg, ${hexToRgba(a, k(0.44))} 0%, ${hexToRgba(c, k(0.58))} 52%, ${hexToRgba(b, k(0.3))} 100%)`,
    ].join(', '),
  };
}

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function slugify(value) {
  return String(value || 'vestra-set')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'vestra-set';
}

export function prettyFileName(name) {
  return String(name || '')
    .replace(/\.glb$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .slice(0, 60);
}
