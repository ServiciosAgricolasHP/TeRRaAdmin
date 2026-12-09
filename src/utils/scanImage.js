// Cálculo del escáner de documentos (`components/ScanModal.jsx`): las
// esquinas de la foto entera y los filtros que dejan el papel blanco y parejo,
// sin la sombra ni el tono de la luz, con la tinta oscura. Los filtros trabajan
// sobre los píxeles RGBA de un canvas (`ImageData`: `{ data, width, height }`),
// sin el navegador. El canvas y scanic están en `utils/documentScan.js`.

// "clean": papel blanco y tinta en sus colores (una planilla en azul y rojo).
// "bw": blanco y negro. "none": la hoja enderezada, sin filtro.
export const SCAN_FILTERS = [
  { id: "clean", label: "✨ Limpia" },
  { id: "bw", label: "Blanco y negro" },
  { id: "none", label: "Sin filtro" },
];

// Las cuatro esquinas de la foto entera, para cuando no se encuentra la hoja.
export function fullPageCorners(width, height) {
  return {
    topLeft: { x: 0, y: 0 },
    topRight: { x: width, y: 0 },
    bottomRight: { x: width, y: height },
    bottomLeft: { x: 0, y: height },
  };
}

// Los lados de la hoja, en orden: arriba, derecha, abajo e izquierda. Cada
// esquina es el cruce de dos lados seguidos.
const SIDES = [
  ["topLeft", "topRight"],
  ["topRight", "bottomRight"],
  ["bottomRight", "bottomLeft"],
  ["bottomLeft", "topLeft"],
];
const CORNER_SIDES = { topLeft: [3, 0], topRight: [0, 1], bottomRight: [1, 2], bottomLeft: [2, 3] };

// La recta de un lado, con su dirección y la normal que apunta hacia afuera
// de la hoja.
function sideLine(a, b, center) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const dx = (b.x - a.x) / len;
  const dy = (b.y - a.y) / len;
  let nx = dy;
  let ny = -dx;
  if (((a.x + b.x) / 2 - center.x) * nx + ((a.y + b.y) / 2 - center.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: a.x, y: a.y, dx, dy, nx, ny };
}

// El cruce de dos lados, cada uno corrido `o1` y `o2` px hacia afuera.
function cross(l1, o1, l2, o2) {
  const x1 = l1.x + l1.nx * o1;
  const y1 = l1.y + l1.ny * o1;
  const x2 = l2.x + l2.nx * o2;
  const y2 = l2.y + l2.ny * o2;
  const den = l1.dx * l2.dy - l1.dy * l2.dx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((x2 - x1) * l2.dy - (y2 - y1) * l2.dx) / den;
  return { x: x1 + t * l1.dx, y: y1 + t * l1.dy };
}

// Lo que cuenta como papel: al menos este tanto de la luminosidad del papel
// dentro de la hoja (con algo de sombra en los bordes).
const PAPER_SHARE = 0.7;
// Un lado sigue creciendo si en la franja de afuera hay al menos este tanto
// de papel (el resto es texto o una línea del formulario), y se detiene con
// dos franjas seguidas que no lo son: una línea delgada no lo para, el fondo
// sí.
const PAPER_STRIP = 0.8;
const MISSES_TO_STOP = 2;

// Agranda la hoja encontrada hasta donde sigue el papel. El detector a veces
// toma un rectángulo de adentro, como la tabla de una planilla, cuando el
// borde de la hoja no se ve entero (la hoja se sale de la foto o está sobre
// una tablilla). Cada lado se corre hacia afuera de a un 1 % de la foto
// mientras la franja de afuera sea papel, y llega como mucho al borde de la
// foto. `lum` es la luminosidad (0–255) de cada píxel de una foto de `width`
// × `height`.
export function growToPaper(lum, width, height, corners) {
  const keys = Object.keys(CORNER_SIDES);
  const center = {
    x: keys.reduce((s, k) => s + corners[k].x, 0) / 4,
    y: keys.reduce((s, k) => s + corners[k].y, 0) / 4,
  };
  const lines = SIDES.map(([a, b]) => sideLine(corners[a], corners[b], center));
  const at = (x, y) => lum[Math.floor(y) * width + Math.floor(x)];
  const inImage = (x, y) => x >= 0 && y >= 0 && x < width && y < height;

  // La luminosidad del papel: la que supera al 75 % de lo que hay adentro.
  const inside = [];
  const xs = keys.map((k) => corners[k].x);
  const ys = keys.map((k) => corners[k].y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let gy = 0; gy < 40; gy++) {
    for (let gx = 0; gx < 40; gx++) {
      const x = minX + ((gx + 0.5) * (maxX - minX)) / 40;
      const y = minY + ((gy + 0.5) * (maxY - minY)) / 40;
      if (inImage(x, y) && lines.every((l) => (x - l.x) * l.nx + (y - l.y) * l.ny <= 0)) inside.push(at(x, y));
    }
  }
  if (inside.length < 20) return corners;
  inside.sort((a, b) => a - b);
  const paper = PAPER_SHARE * inside[Math.floor(inside.length * 0.75)];

  const step = Math.max(2, Math.round(Math.max(width, height) * 0.01));
  const best = [0, 0, 0, 0];
  const trial = [0, 0, 0, 0];
  const misses = [0, 0, 0, 0];
  const done = [false, false, false, false];
  // La franja del lado `i` corrido `o` px: cuánto cae dentro de la foto y,
  // de eso, cuánto es papel.
  const strip = (i, o) => {
    const prev = (i + 3) % 4;
    const next = (i + 1) % 4;
    const a = cross(lines[prev], best[prev], lines[i], o);
    const b = cross(lines[i], o, lines[next], best[next]);
    if (!a || !b) return { within: 0, share: 0 };
    let within = 0;
    let light = 0;
    const n = 60;
    for (let k = 0; k < n; k++) {
      const t = 0.05 + (0.9 * k) / (n - 1);
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      if (!inImage(x, y)) continue;
      within++;
      if (at(x, y) >= paper) light++;
    }
    return { within: within / n, share: within ? light / within : 0 };
  };
  while (done.some((d) => !d)) {
    for (let i = 0; i < 4; i++) {
      if (done[i]) continue;
      trial[i] += step;
      const { within, share } = strip(i, trial[i]);
      if (within < 0.5) {
        // Salió de la foto: si venía sobre papel, la hoja sigue más allá y el
        // lado queda en el borde de la foto.
        if (misses[i] === 0) best[i] = trial[i];
        done[i] = true;
      } else if (share >= PAPER_STRIP) {
        best[i] = trial[i];
        misses[i] = 0;
      } else if (++misses[i] >= MISSES_TO_STOP) done[i] = true;
    }
  }

  const out = {};
  for (const k of keys) {
    const [s1, s2] = CORNER_SIDES[k];
    const p = cross(lines[s1], best[s1], lines[s2], best[s2]) || corners[k];
    out[k] = { x: Math.min(Math.max(p.x, 0), width), y: Math.min(Math.max(p.y, 0), height) };
  }
  return out;
}

// El tono que supera a este porcentaje de los píxeles de una zona es el del
// papel: la tinta es más oscura y queda debajo.
const PAPER_PERCENTILE = 0.9;
// Las zonas en que se mide el papel: unas 40 en el lado más largo.
const CELLS_ON_LONG_SIDE = 40;
// Lo que ya es casi blanco pasa a blanco (la textura del papel), y la tinta
// clara se oscurece.
const WHITE_POINT = 235;
const BLACK_POINT = 30;
// Blanco y negro: sobre esta luminosidad es papel, bajo la otra es tinta, y
// entre ambas, un gris.
const BW_PAPER = 215;
const BW_INK = 140;

// El papel de cada zona: `cols` × `rows` celdas de `cell` px, con el tono de
// cada canal (r, g, b) que supera al 90 % de sus píxeles. Una celda casi toda
// tinta (un logo, una firma gruesa) toma el papel de la vecina más clara, y al
// final cada celda se promedia con sus vecinas para que el paso entre zonas no
// se note.
export function paperBackground(data, width, height) {
  const cell = Math.max(8, Math.round(Math.max(width, height) / CELLS_ON_LONG_SIDE));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const raw = [new Float32Array(cols * rows), new Float32Array(cols * rows), new Float32Array(cols * rows)];
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      hist[0].fill(0);
      hist[1].fill(0);
      hist[2].fill(0);
      const x0 = cx * cell;
      const y0 = cy * cell;
      const x1 = Math.min(width, x0 + cell);
      const y1 = Math.min(height, y0 + cell);
      for (let y = y0; y < y1; y++) {
        let i = (y * width + x0) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          hist[0][data[i]]++;
          hist[1][data[i + 1]]++;
          hist[2][data[i + 2]]++;
        }
      }
      const target = Math.max(1, Math.floor((x1 - x0) * (y1 - y0) * PAPER_PERCENTILE));
      for (let c = 0; c < 3; c++) {
        let seen = 0;
        let v = 0;
        while (v < 255) {
          seen += hist[c][v];
          if (seen >= target) break;
          v++;
        }
        raw[c][cy * cols + cx] = v;
      }
    }
  }
  const lum = (k) => 0.299 * raw[0][k] + 0.587 * raw[1][k] + 0.114 * raw[2][k];
  const filled = raw.map((ch) => Float32Array.from(ch));
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const k = cy * cols + cx;
      let best = k;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const n = ny * cols + nx;
          if (lum(n) > lum(best)) best = n;
        }
      }
      if (lum(k) < 0.75 * lum(best)) {
        for (let c = 0; c < 3; c++) filled[c][k] = raw[c][best];
      }
    }
  }
  const smooth = filled.map((ch) => {
    const out = new Float32Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            sum += ch[ny * cols + nx];
            n++;
          }
        }
        out[cy * cols + cx] = sum / n;
      }
    }
    return out;
  });
  return { cell, cols, rows, r: smooth[0], g: smooth[1], b: smooth[2] };
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
const levels = (v) => clamp255(((v - BLACK_POINT) * 255) / (WHITE_POINT - BLACK_POINT));

// Aplica el filtro a los píxeles de `image` (un `ImageData`), en su lugar, y
// la devuelve. Cada píxel se divide por el papel de su zona, interpolado entre
// los centros de las celdas: el papel queda en blanco aunque tenga sombra, y la
// tinta conserva su color.
export function applyScanFilter(image, filter) {
  if (filter !== "clean" && filter !== "bw") return image;
  const { data, width, height } = image;
  const bg = paperBackground(data, width, height);
  const { cell, cols, rows } = bg;
  for (let y = 0; y < height; y++) {
    const fy = Math.min(Math.max((y + 0.5) / cell - 0.5, 0), rows - 1);
    const y0 = Math.floor(fy);
    const y1 = Math.min(y0 + 1, rows - 1);
    const ty = fy - y0;
    let i = y * width * 4;
    for (let x = 0; x < width; x++, i += 4) {
      const fx = Math.min(Math.max((x + 0.5) / cell - 0.5, 0), cols - 1);
      const x0 = Math.floor(fx);
      const x1 = Math.min(x0 + 1, cols - 1);
      const tx = fx - x0;
      const a = y0 * cols + x0;
      const b = y0 * cols + x1;
      const c = y1 * cols + x0;
      const d = y1 * cols + x1;
      const w00 = (1 - tx) * (1 - ty);
      const w01 = tx * (1 - ty);
      const w10 = (1 - tx) * ty;
      const w11 = tx * ty;
      const pr = bg.r[a] * w00 + bg.r[b] * w01 + bg.r[c] * w10 + bg.r[d] * w11;
      const pg = bg.g[a] * w00 + bg.g[b] * w01 + bg.g[c] * w10 + bg.g[d] * w11;
      const pb = bg.b[a] * w00 + bg.b[b] * w01 + bg.b[c] * w10 + bg.b[d] * w11;
      const r = clamp255((data[i] * 255) / Math.max(pr, 1));
      const g = clamp255((data[i + 1] * 255) / Math.max(pg, 1));
      const bl = clamp255((data[i + 2] * 255) / Math.max(pb, 1));
      if (filter === "clean") {
        data[i] = levels(r);
        data[i + 1] = levels(g);
        data[i + 2] = levels(bl);
      } else {
        const lum = 0.299 * r + 0.587 * g + 0.114 * bl;
        const v = lum >= BW_PAPER ? 255 : lum <= BW_INK ? 0 : ((lum - BW_INK) * 255) / (BW_PAPER - BW_INK);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
    }
  }
  return image;
}
