// Generates the five starter GLB clothing sets and the starter database.
// Run with: npm run generate:seeds

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { SEED_SETS } from '../server/seed-sets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const uploadDir = path.join(root, 'data', 'uploads');
const dataFile = path.join(root, 'data', 'sets.json');

// GLTFExporter needs FileReader. Node has Blob, but not FileReader.
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        if (this.onloadend) this.onloadend();
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buffer).toString('base64')}`;
        if (this.onloadend) this.onloadend();
      });
    }
  };
}

fs.mkdirSync(uploadDir, { recursive: true });

function mat(hex, roughness = 0.78, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness: 0,
    ...extra,
  });
}

function add(parent, geometry, material, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], name = 'part' } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.scale.set(...scale);
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function box(parent, size, material, pos, { radius = 0.04, rot = [0, 0, 0], name = 'panel' } = {}) {
  const [w, h, d] = size;
  const r = Math.min(radius, (Math.min(w, h, d) / 2) * 0.92);
  const geometry = r > 0.001 ? new RoundedBoxGeometry(w, h, d, 4, r) : new THREE.BoxGeometry(w, h, d);
  return add(parent, geometry, material, { pos, rot, name });
}

function capsule(parent, radius, length, material, pos, { rot = [0, 0, 0], scale = [1, 1, 1], name = 'sleeve' } = {}) {
  const geometry = new THREE.CapsuleGeometry(radius, length, 6, 16);
  return add(parent, geometry, material, { pos, rot, scale, name });
}

function taper(parent, rTop, rBottom, height, material, pos, opts = {}) {
  const { seg = 20, rot = [0, 0, 0], scale = [1, 1, 1], flat = false, open = false, name = 'taper' } = opts;
  let geometry = new THREE.CylinderGeometry(rTop, rBottom, height, seg, 1, open);
  if (flat) {
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();
  }
  return add(parent, geometry, material, { pos, rot, scale, name });
}

function sphere(parent, radius, material, pos, { scale = [1, 1, 1], name = 'button' } = {}) {
  return add(parent, new THREE.SphereGeometry(radius, 18, 12), material, { pos, scale, name });
}

function torus(parent, radius, tube, material, pos, { rot = [Math.PI / 2, 0, 0], scale = [1, 1, 1], name = 'collar' } = {}) {
  return add(parent, new THREE.TorusGeometry(radius, tube, 10, 28), material, { pos, rot, scale, name });
}

function finishSet(group, name) {
  group.name = name;
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group);
  const center = bounds.getCenter(new THREE.Vector3());
  group.position.set(-center.x, -center.y, -center.z);
  group.updateMatrixWorld(true);
  return group;
}

/* ------------------------------------------------------------------ */
/* 01 — Amber Puffer Set                                               */
/* ------------------------------------------------------------------ */
function amberPufferSet() {
  const g = new THREE.Group();
  const amber = mat('#E2672B', 0.62);
  const amberDeep = mat('#C45620', 0.68);
  const charcoal = mat('#2B2927', 0.86);
  const cream = mat('#EFE4D0', 0.76);
  const metal = mat('#C9C2B4', 0.36, { metalness: 0.7 });

  // Jacket: five oversized baffles.
  const widths = [0.95, 0.95, 0.91, 0.87, 0.83];
  widths.forEach((w, i) => {
    box(g, [w, 0.215, 0.45], amber, [0, 0.95 - i * 0.18, 0], { radius: 0.1, name: 'baffle' });
  });

  // Collar and zip.
  torus(g, 0.18, 0.07, amberDeep, [0, 1.075, -0.02], { scale: [1.18, 1.08, 1] });
  box(g, [0.028, 0.86, 0.026], charcoal, [0, 0.62, 0.225], { radius: 0.01, name: 'zip' });
  box(g, [0.05, 0.075, 0.036], metal, [0, 1.02, 0.229], { radius: 0.014, name: 'zip-pull' });
  box(g, [0.085, 0.036, 0.02], cream, [0.3, 0.33, 0.214], { radius: 0.008, name: 'label' });

  // Sleeves.
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Group();
    sleeve.position.set(side * 0.575, 0.9, 0);
    sleeve.rotation.z = -side * 0.2;
    g.add(sleeve);
    box(sleeve, [0.3, 0.28, 0.37], amber, [0, 0, 0], { radius: 0.13, name: 'shoulder-puff' });
    capsule(sleeve, 0.157, 0.34, amber, [0, -0.32, 0], { scale: [1, 1, 0.92], name: 'sleeve-puff' });
    box(sleeve, [0.27, 0.12, 0.3], charcoal, [0, -0.64, 0], { radius: 0.055, name: 'cuff' });
  }

  // Cargo trousers.
  box(g, [0.72, 0.14, 0.34], charcoal, [0, 0.06, 0], { radius: 0.06, name: 'waistband' });
  for (const side of [-1, 1]) {
    taper(g, 0.195, 0.17, 1.0, charcoal, [side * 0.19, -0.48, 0], { seg: 18, scale: [1, 1, 0.74], name: 'trouser-leg' });
    box(g, [0.2, 0.25, 0.085], charcoal, [side * 0.305, -0.25, 0.12], {
      radius: 0.035,
      rot: [0, side * 0.36, 0],
      name: 'cargo-pocket',
    });
    box(g, [0.215, 0.058, 0.095], amberDeep, [side * 0.32, -0.125, 0.133], {
      radius: 0.026,
      rot: [0, side * 0.36, 0],
      name: 'pocket-flap',
    });
    box(g, [0.25, 0.1, 0.3], charcoal, [side * 0.19, -0.965, 0], { radius: 0.045, name: 'ankle-cuff' });
  }

  return finishSet(g, 'Amber Puffer Set');
}

/* ------------------------------------------------------------------ */
/* 02 — Porcelain Tailored Set                                         */
/* ------------------------------------------------------------------ */
function porcelainTailoredSet() {
  const g = new THREE.Group();
  const ivory = mat('#ECE6D9', 0.72);
  const ivoryShade = mat('#D8D0C1', 0.78);
  const ink = mat('#1F1D1B', 0.7);
  const gold = mat('#C7A15A', 0.32, { metalness: 0.72 });

  // Blazer body.
  box(g, [1.0, 0.25, 0.44], ivory, [0, 1.0, 0], { radius: 0.11, name: 'shoulder' });
  box(g, [0.86, 0.78, 0.4], ivory, [0, 0.54, 0], { radius: 0.1, name: 'blazer-body' });
  box(g, [0.24, 0.5, 0.035], ink, [0, 0.9, 0.204], { radius: 0.014, name: 'inner-shirt' });

  for (const side of [-1, 1]) {
    box(g, [0.14, 0.58, 0.045], ivoryShade, [side * 0.135, 0.9, 0.228], {
      radius: 0.02,
      rot: [0, 0, -side * 0.3],
      name: 'lapel',
    });
  }

  box(g, [0.88, 0.07, 0.41], ink, [0, 0.185, 0], { radius: 0.028, name: 'belt' });
  box(g, [0.09, 0.055, 0.025], gold, [0, 0.185, 0.208], { radius: 0.014, name: 'buckle' });

  // Buttons sit below the lapels.
  sphere(g, 0.026, gold, [0.035, 0.545, 0.203]);
  sphere(g, 0.026, gold, [0.035, 0.36, 0.203]);

  // Sleeves.
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Group();
    sleeve.position.set(side * 0.575, 0.97, 0);
    sleeve.rotation.z = -side * 0.08;
    g.add(sleeve);
    capsule(sleeve, 0.15, 0.56, ivory, [0, -0.34, 0], { scale: [1, 1, 0.94], name: 'sleeve' });
    box(sleeve, [0.265, 0.065, 0.3], ink, [0, -0.675, 0], { radius: 0.035, name: 'cuff' });
  }

  // Wide-leg trousers.
  box(g, [0.8, 0.13, 0.34], ivoryShade, [0, 0.09, 0], { radius: 0.055, name: 'waistband' });
  for (const side of [-1, 1]) {
    taper(g, 0.19, 0.272, 1.04, ivory, [side * 0.21, -0.52, 0], { seg: 22, scale: [1, 1, 0.68], name: 'trouser-leg' });
    box(g, [0.012, 0.7, 0.012], ivoryShade, [side * 0.21, -0.48, 0.172], { radius: 0.005, name: 'crease' });
  }

  return finishSet(g, 'Porcelain Tailored Set');
}

/* ------------------------------------------------------------------ */
/* 03 — Cobalt Utility Set                                             */
/* ------------------------------------------------------------------ */
function cobaltUtilitySet() {
  const g = new THREE.Group();
  const cobalt = mat('#2E54D4', 0.7);
  const cobaltDeep = mat('#2442B2', 0.76);
  const charcoal = mat('#1A1C22', 0.86);
  const charcoalLight = mat('#2B2E37', 0.82);
  const cream = mat('#F2EDE3', 0.74);
  const metal = mat('#BDB7AA', 0.4, { metalness: 0.6 });

  // Hoodie body.
  box(g, [0.98, 0.24, 0.44], cobalt, [0, 0.98, 0], { radius: 0.11, name: 'shoulder' });
  box(g, [0.84, 0.8, 0.42], cobalt, [0, 0.57, 0], { radius: 0.13, name: 'hoodie-body' });
  box(g, [0.8, 0.14, 0.42], cobaltDeep, [0, 0.16, 0], { radius: 0.065, name: 'rib-hem' });

  // Hood, pocket and drawcords.
  torus(g, 0.2, 0.085, cobaltDeep, [0, 1.1, -0.025], { scale: [1.18, 1.08, 1], name: 'hood' });
  torus(g, 0.135, 0.035, charcoal, [0, 1.105, -0.035], { scale: [1.15, 1.05, 1], name: 'hood-opening' });
  box(g, [0.46, 0.24, 0.075], cobaltDeep, [0, 0.4, 0.21], { radius: 0.036, name: 'kangaroo-pocket' });
  for (const side of [-1, 1]) {
    taper(g, 0.012, 0.012, 0.3, cream, [side * 0.058, 0.86, 0.224], {
      seg: 8,
      rot: [0, 0, side * 0.05],
      name: 'drawcord',
    });
    sphere(g, 0.02, metal, [side * 0.05, 0.705, 0.224], { scale: [0.8, 1.2, 0.8], name: 'aglet' });
  }

  // Sleeves.
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Group();
    sleeve.position.set(side * 0.56, 0.9, 0);
    sleeve.rotation.z = -side * 0.16;
    g.add(sleeve);
    box(sleeve, [0.29, 0.27, 0.36], cobalt, [0, 0, 0], { radius: 0.125, name: 'sleeve-cap' });
    capsule(sleeve, 0.15, 0.36, cobalt, [0, -0.3, 0], { scale: [1, 1, 0.92], name: 'sleeve' });
    box(sleeve, [0.26, 0.115, 0.3], cobaltDeep, [0, -0.62, 0], { radius: 0.052, name: 'cuff' });
  }

  // Utility trousers.
  box(g, [0.74, 0.125, 0.35], charcoalLight, [0, 0.065, 0], { radius: 0.052, name: 'waistband' });
  box(g, [0.1, 0.07, 0.03], cream, [0, 0.07, 0.178], { radius: 0.012, name: 'waist-label' });
  for (const side of [-1, 1]) {
    taper(g, 0.2, 0.18, 1.02, charcoal, [side * 0.19, -0.49, 0], { seg: 18, scale: [1, 1, 0.72], name: 'trouser-leg' });
    box(g, [0.21, 0.27, 0.085], charcoalLight, [side * 0.31, -0.25, 0.12], {
      radius: 0.036,
      rot: [0, side * 0.36, 0],
      name: 'cargo-pocket',
    });
    box(g, [0.22, 0.06, 0.095], charcoalLight, [side * 0.325, -0.12, 0.132], {
      radius: 0.026,
      rot: [0, side * 0.36, 0],
      name: 'pocket-flap',
    });
    box(g, [0.245, 0.11, 0.29], charcoalLight, [side * 0.19, -0.96, 0], { radius: 0.045, name: 'ankle-cuff' });
  }

  return finishSet(g, 'Cobalt Utility Set');
}

/* ------------------------------------------------------------------ */
/* 04 — Moss Knit Set                                                  */
/* ------------------------------------------------------------------ */
function mossKnitSet() {
  const g = new THREE.Group();
  const moss = mat('#5B6B3C', 0.9);
  const mossDeep = mat('#46552D', 0.9);
  const skirtGreen = mat('#3D4A2A', 0.88);
  const oat = mat('#E7DDC5', 0.86);
  const rust = mat('#B45A34', 0.82);
  const zScale = [1, 1, 0.58];

  // Sweater body: an oval knit tube with two stripes.
  taper(g, 0.43, 0.45, 0.86, moss, [0, 0.62, 0], { seg: 36, scale: zScale, name: 'sweater-body' });
  box(g, [0.87, 0.2, 0.4], moss, [0, 0.985, 0], { radius: 0.1, name: 'shoulder' });
  taper(g, 0.452, 0.452, 0.078, oat, [0, 0.42, 0], { seg: 36, scale: zScale, open: true, name: 'oat-stripe' });
  taper(g, 0.444, 0.444, 0.078, oat, [0, 0.66, 0], { seg: 36, scale: zScale, open: true, name: 'oat-stripe' });
  taper(g, 0.462, 0.462, 0.135, mossDeep, [0, 0.155, 0], { seg: 36, scale: zScale, name: 'rib-hem' });
  torus(g, 0.18, 0.05, rust, [0, 1.085, -0.02], { scale: [1.18, 1.08, 1], name: 'crew-neck' });

  // Sleeves with rust cuffs.
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Group();
    sleeve.position.set(side * 0.56, 0.9, 0);
    sleeve.rotation.z = -side * 0.14;
    g.add(sleeve);
    box(sleeve, [0.3, 0.28, 0.36], moss, [0, 0, 0], { radius: 0.13, name: 'sleeve-cap' });
    capsule(sleeve, 0.155, 0.38, moss, [0, -0.3, 0], { scale: [1, 1, 0.92], name: 'sleeve' });
    box(sleeve, [0.275, 0.125, 0.305], rust, [0, -0.62, 0], { radius: 0.055, name: 'cuff' });
  }

  // Pleated skirt: non-indexed cone for crisp knit-like facets.
  taper(g, 0.44, 0.68, 0.86, skirtGreen, [0, -0.3, 0], {
    seg: 18,
    scale: [1, 1, 0.62],
    flat: true,
    name: 'pleated-skirt',
  });
  taper(g, 0.678, 0.7, 0.07, oat, [0, -0.69, 0], {
    seg: 18,
    scale: [1, 1, 0.62],
    flat: true,
    open: true,
    name: 'skirt-hem',
  });
  taper(g, 0.46, 0.46, 0.11, mossDeep, [0, 0.15, 0], { seg: 24, scale: [1, 1, 0.62], name: 'waistband' });

  return finishSet(g, 'Moss Knit Set');
}

/* ------------------------------------------------------------------ */
/* 05 — Cherry Court Set                                               */
/* ------------------------------------------------------------------ */
function cherryCourtSet() {
  const g = new THREE.Group();
  const cherry = mat('#C6322A', 0.76);
  const cherryDeep = mat('#A52720', 0.8);
  const cream = mat('#F2EAD9', 0.8);
  const creamShade = mat('#E2D8C4', 0.82);
  const ink = mat('#282421', 0.78);
  const metal = mat('#CFC9BD', 0.35, { metalness: 0.7 });

  // Cropped varsity body.
  box(g, [1.0, 0.25, 0.44], cherry, [0, 0.985, 0], { radius: 0.11, name: 'shoulder' });
  box(g, [0.86, 0.56, 0.42], cherry, [0, 0.75, 0], { radius: 0.12, name: 'jacket-body' });
  box(g, [0.84, 0.155, 0.43], cream, [0, 0.445, 0], { radius: 0.065, name: 'rib-hem' });
  torus(g, 0.18, 0.06, cream, [0, 1.08, -0.02], { scale: [1.16, 1.08, 1], name: 'collar' });

  // Snaps and chest emblem.
  for (const y of [0.94, 0.8, 0.66]) {
    sphere(g, 0.025, metal, [0, y, 0.214]);
  }
  box(g, [0.19, 0.155, 0.03], cream, [0.23, 0.9, 0.214], { radius: 0.035, name: 'chest-patch' });
  box(g, [0.095, 0.03, 0.012], cherryDeep, [0.23, 0.925, 0.234], { radius: 0.006, name: 'patch-mark' });
  box(g, [0.07, 0.026, 0.012], cherryDeep, [0.23, 0.875, 0.234], { radius: 0.006, name: 'patch-mark' });

  // Cream sleeves with cherry cuffs.
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Group();
    sleeve.position.set(side * 0.57, 0.92, 0);
    sleeve.rotation.z = -side * 0.14;
    g.add(sleeve);
    box(sleeve, [0.3, 0.28, 0.36], cream, [0, 0, 0], { radius: 0.13, name: 'sleeve-cap' });
    capsule(sleeve, 0.155, 0.3, cream, [0, -0.27, 0], { scale: [1, 1, 0.92], name: 'sleeve' });
    box(sleeve, [0.27, 0.12, 0.3], cherry, [0, -0.56, 0], { radius: 0.054, name: 'cuff' });
  }

  // Pleated skirt with a cherry hem band.
  taper(g, 0.4, 0.63, 0.62, cream, [0, 0.1, 0], {
    seg: 20,
    scale: [1, 1, 0.62],
    flat: true,
    name: 'pleated-skirt',
  });
  taper(g, 0.618, 0.645, 0.078, cherry, [0, -0.19, 0], {
    seg: 20,
    scale: [1, 1, 0.62],
    flat: true,
    open: true,
    name: 'skirt-hem',
  });
  void creamShade;
  void ink;

  return finishSet(g, 'Cherry Court Set');
}

const builders = {
  'amber-puffer-set': amberPufferSet,
  'porcelain-tailored-set': porcelainTailoredSet,
  'cobalt-utility-set': cobaltUtilitySet,
  'moss-knit-set': mossKnitSet,
  'cherry-court-set': cherryCourtSet,
};

const exporter = new GLTFExporter();
const sets = [];

for (const seed of SEED_SETS) {
  const build = builders[seed.id];
  if (!build) throw new Error(`No builder for ${seed.id}`);
  const scene = build();
  const glb = await exporter.parseAsync(scene, { binary: true, onlyVisible: true });
  const outputPath = path.join(uploadDir, seed.fileName);
  fs.writeFileSync(outputPath, Buffer.from(glb));
  const { fileName: _fileName, ...meta } = seed;
  sets.push({ ...meta, modelUrl: `/uploads/${seed.fileName}`, fileSize: Buffer.byteLength(glb) });
  console.log(`built ${seed.fileName} (${(Buffer.byteLength(glb) / 1024).toFixed(1)} KB)`);
}

fs.writeFileSync(dataFile, `${JSON.stringify(sets, null, 2)}\n`);
console.log(`wrote ${path.relative(root, dataFile)} with ${sets.length} sets`);
