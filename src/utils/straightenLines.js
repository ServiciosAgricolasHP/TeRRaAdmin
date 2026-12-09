// Endereza la foto de una planilla desde sus líneas impresas: las filas
// quedan horizontales y las columnas verticales, aunque la foto se haya sacado
// en ángulo o la hoja esté curvada sobre una tablilla. Trabaja sobre los
// píxeles RGBA de un canvas (`ImageData`: `{ data, width, height }`), sin el
// navegador; lo usa `renderPage` (`utils/documentScan.js`) después del filtro.
//
// 1. Las líneas: en cada franja de la hoja, los tramos casi rectos de tinta,
//    unidos de una franja a la siguiente en cadenas.
// 2. La perspectiva: las filas apuntan a un punto de fuga y las columnas a
//    otro. La homografía que lleva los dos al infinito deja las filas
//    horizontales y las columnas verticales, con la escala del centro de la
//    foto.
// 3. El aplanado: cada línea, ya sin perspectiva, se lleva a una recta, y lo
//    que queda entre dos líneas se corre en proporción.

// Un píxel más oscuro que esto es tinta. En la hoja filtrada el papel es
// blanco, así que también cuentan las líneas grises claras de una planilla.
export const INK_LIMIT = 210;

// Las franjas en que se buscan los tramos, la pendiente más inclinada que se
// prueba y cuánto de la franja tiene que cubrir la tinta para ser un tramo.
const STRIPS = 24;
const MAX_SLOPE = 0.2;
const MIN_COVER = 0.55;
// Una cadena con menos tramos que esto no cuenta como línea.
const MIN_POINTS = 4;
// Dos tramos de franjas seguidas son la misma línea si el segundo cae a esta
// distancia de donde la cadena lo espera (más un 2 % de lo que avanzó), y una
// cadena admite hasta estas franjas sin tramo, como en una celda escrita.
const LINK_TOLERANCE = 5;
const MAX_GAP = 2;
// Con menos filas o columnas que estas, la hoja queda como está.
const MIN_ROWS = 4;
const MIN_COLUMNS = 2;
// Revisiones de la perspectiva: el horizonte a menos de esta parte de la
// diagonal de la foto, filas y columnas que se cruzan en menos de este ángulo
// o una hoja enderezada mucho más grande que la foto indican líneas mal
// encontradas, y la hoja queda como está.
const MIN_HORIZON = 0.8;
const MIN_ANGLE = 60;
const MAX_GROWTH = 1.6;
// Una línea se aplana si una curva suave la sigue (a esta distancia en
// promedio, en px) y se aparta de su recta en menos de esta parte de la foto.
const MAX_RMS = 1.5;
const MAX_BEND = 0.04;
// El paso, en px, de la grilla en que se calcula a dónde va cada punto.
const GRID = 8;

// La tinta de la hoja: 1 en cada píxel más oscuro que `INK_LIMIT`.
export function inkMask({ data, width, height }) {
  const ink = new Uint8Array(width * height);
  for (let p = 0, i = 0; p < ink.length; p++, i += 4) {
    ink[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < INK_LIMIT ? 1 : 0;
  }
  return ink;
}

function transpose(mask, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + y] = mask[y * w + x];
  return out;
}

// Los tramos casi horizontales de cada franja vertical de la máscara: para
// cada pendiente se suma la tinta a lo largo de la franja, y un tramo es una
// fila donde esa suma cubre buena parte de la franja. Una línea es delgada (la
// suma cae a la mitad a pocos px); un título en negrita o un renglón de texto
// no, y se descartan.
function findSegments(mask, w, h) {
  const sw = Math.max(16, Math.floor(w / STRIPS));
  const strips = Math.floor(w / sw);
  const step = 1 / sw;
  const slopes = Math.ceil(MAX_SLOPE / step);
  const maxHalf = Math.max(4, Math.round(Math.max(w, h) / 320));
  const profile = new Uint16Array(h);
  const best = new Float32Array(h);
  const bestSlope = new Float32Array(h);
  // La tinta de cada columna de la franja, como lista de filas: la suma
  // recorre solo la tinta.
  const start = new Int32Array(sw + 1);
  const rows = new Int32Array(sw * h);
  const out = [];
  for (let k = 0; k < strips; k++) {
    const x0 = k * sw;
    const xc = x0 + (sw - 1) / 2;
    let n = 0;
    for (let i = 0; i < sw; i++) {
      start[i] = n;
      for (let y = 0, p = x0 + i; y < h; y++, p += w) if (mask[p]) rows[n++] = y;
    }
    start[sw] = n;
    best.fill(0);
    for (let si = -slopes; si <= slopes; si++) {
      const s = si * step;
      profile.fill(0);
      for (let i = 0; i < sw; i++) {
        const d = Math.round(s * (x0 + i - xc));
        for (let r = start[i]; r < start[i + 1]; r++) {
          const y = rows[r] - d;
          if (y >= 0 && y < h) profile[y]++;
        }
      }
      for (let y = 0; y < h; y++) {
        if (profile[y] > best[y]) {
          best[y] = profile[y];
          bestSlope[y] = s;
        }
      }
    }
    const min = MIN_COVER * sw;
    const found = [];
    for (let y = 0; y < h; y++) {
      const b = best[y];
      if (b < min) continue;
      let peak = true;
      for (let d = 1; d <= 3 && peak; d++) {
        if (y - d >= 0 && best[y - d] >= b) peak = false;
        if (y + d < h && best[y + d] > b) peak = false;
      }
      if (!peak) continue;
      let up = 0;
      while (up < maxHalf && y - up - 1 >= 0 && best[y - up - 1] >= 0.5 * b) up++;
      let down = 0;
      while (down < maxHalf && y + down + 1 < h && best[y + down + 1] >= 0.5 * b) down++;
      if (up >= maxHalf || down >= maxHalf) continue;
      // El centro de la línea: el promedio de las filas vecinas, pesado por
      // su tinta.
      let sum = 0;
      let weight = 0;
      for (let d = -2; d <= 2; d++) {
        const yy = y + d;
        if (yy < 0 || yy >= h || best[yy] < 0.5 * b) continue;
        sum += yy * best[yy];
        weight += best[yy];
      }
      found.push({ x: xc, y: sum / weight, slope: bestSlope[y] });
    }
    out.push(found);
  }
  return out;
}

// Une los tramos de franjas seguidas en cadenas, primero los pares que mejor
// calzan.
function linkSegments(segments) {
  const chains = [];
  let active = [];
  for (let k = 0; k < segments.length; k++) {
    const candidates = segments[k];
    const used = new Array(candidates.length).fill(false);
    const pairs = [];
    for (let c = 0; c < active.length; c++) {
      const chain = active[c];
      const last = chain.points[chain.points.length - 1];
      for (let j = 0; j < candidates.length; j++) {
        const p = candidates[j];
        const dx = p.x - last.x;
        const expected = last.y + ((chain.slope + p.slope) / 2) * dx;
        const err = Math.abs(p.y - expected);
        if (err <= LINK_TOLERANCE + 0.02 * dx) pairs.push({ c, j, err });
      }
    }
    pairs.sort((a, b) => a.err - b.err);
    const chainUsed = new Array(active.length).fill(false);
    for (const { c, j } of pairs) {
      if (chainUsed[c] || used[j]) continue;
      chainUsed[c] = true;
      used[j] = true;
      const chain = active[c];
      const p = candidates[j];
      const last = chain.points[chain.points.length - 1];
      chain.slope = 0.5 * chain.slope + 0.5 * ((p.y - last.y) / (p.x - last.x));
      chain.points.push(p);
      chain.lastStrip = k;
    }
    const next = [];
    for (const chain of active) {
      if (k - chain.lastStrip > MAX_GAP) chains.push(chain);
      else next.push(chain);
    }
    for (let j = 0; j < candidates.length; j++) {
      if (!used[j]) next.push({ points: [candidates[j]], slope: candidates[j].slope, lastStrip: k });
    }
    active = next;
  }
  return chains.concat(active).map((c) => c.points);
}

// Las líneas casi horizontales de la máscara (`mask`, 1 = tinta, de `w` × `h`),
// cada una como la lista de los centros de sus tramos (`{ x, y }`), de
// izquierda a derecha.
export function findLines(mask, w, h) {
  return linkSegments(findSegments(mask, w, h))
    .filter((chain) => chain.length >= MIN_POINTS)
    .map((chain) => chain.map(({ x, y }) => ({ x, y })));
}

// Álgebra de 3 × 3.

// Valores y vectores propios de una matriz simétrica (método de Jacobi).
function symmetricEigen(m) {
  const a = m.map((r) => r.slice());
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const pivots = [
    [0, 1],
    [0, 2],
    [1, 2],
  ];
  for (let sweep = 0; sweep < 60; sweep++) {
    if (a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2 < 1e-24) break;
    for (const [p, q] of pivots) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p];
        const akq = a[k][q];
        a[k][p] = c * akp - s * akq;
        a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k];
        const aqk = a[q][k];
        a[p][k] = c * apk - s * aqk;
        a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p];
        const vkq = v[k][q];
        v[k][p] = c * vkp - s * vkq;
        v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  return { values: [a[0][0], a[1][1], a[2][2]], vectors: [0, 1, 2].map((i) => [v[0][i], v[1][i], v[2][i]]) };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const multiply = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));

function invert(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ];
}

const project = (m, x, y) => {
  const z = m[2][0] * x + m[2][1] * y + m[2][2];
  return [(m[0][0] * x + m[0][1] * y + m[0][2]) / z, (m[1][0] * x + m[1][1] * y + m[1][2]) / z];
};

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

// La recta v = a·u + b por mínimos cuadrados.
function fitLine(us, vs) {
  const n = us.length;
  let su = 0;
  let sv = 0;
  for (let i = 0; i < n; i++) {
    su += us[i];
    sv += vs[i];
  }
  const mu = su / n;
  const mv = sv / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (us[i] - mu) * (vs[i] - mv);
    den += (us[i] - mu) ** 2;
  }
  const a = den > 0 ? num / den : 0;
  return { a, b: mv - a * mu, mu, mv };
}

// La recta de una cadena en coordenadas homogéneas, con el centro de la foto
// en el origen y la mitad del lado más largo como unidad: `l` (normalizada),
// su punto medio, su dirección y su peso (cuántos tramos tiene).
function chainLine(points, vertical, cx, cy, unit) {
  const xs = points.map((p) => (p.x - cx) / unit);
  const ys = points.map((p) => (p.y - cy) / unit);
  if (!vertical) {
    const { a, b, mu, mv } = fitLine(xs, ys);
    const n = Math.hypot(a, 1);
    return { l: [a / n, -1 / n, b / n], mid: [mu, mv], dir: [1 / n, a / n], weight: points.length };
  }
  const { a, b, mu, mv } = fitLine(ys, xs);
  const n = Math.hypot(a, 1);
  return { l: [1 / n, -a / n, -b / n], mid: [mv, mu], dir: [a / n, 1 / n], weight: points.length };
}

// El punto (homogéneo) más cerca de todas las rectas: el vector propio del
// menor valor propio de Σ peso · l · lᵀ.
function vanishingPoint(lines) {
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const { l, weight } of lines) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[i][j] += weight * l[i] * l[j];
  const { values, vectors } = symmetricEigen(m);
  let k = 0;
  for (let i = 1; i < 3; i++) if (values[i] < values[k]) k = i;
  return vectors[k];
}

// Cuánto se desvía una recta del punto de fuga: el seno del ángulo entre su
// dirección y la que va de su punto medio al punto.
function deviation(line, v) {
  const d = [v[0] - line.mid[0] * v[2], v[1] - line.mid[1] * v[2]];
  const n = Math.hypot(d[0], d[1]) || 1;
  return Math.abs(line.dir[0] * d[1] - line.dir[1] * d[0]) / n;
}

// El punto de fuga sin las rectas que no apuntan a él (un trazo a mano, una
// línea mal unida): se descartan las que se desvían más de tres veces la
// mediana, hasta cuatro vueltas.
function robustVanishingPoint(lines) {
  let use = lines;
  for (let round = 0; round < 4; round++) {
    const v = vanishingPoint(use);
    const dev = use.map((line) => deviation(line, v));
    const limit = Math.max(3 * median(dev), 0.006);
    const keep = use.filter((_, i) => dev[i] <= limit);
    if (keep.length === use.length || keep.length < 3) return { v, lines: use };
    use = keep;
  }
  return { v: vanishingPoint(use), lines: use };
}

// El polinomio de grado `degree` que mejor sigue los puntos (mínimos
// cuadrados, con `u` llevado a [-1, 1]). Fuera del tramo de la línea vale lo
// mismo que en su punta.
function polyFit(us, vs, degree) {
  const n = us.length;
  const lo = Math.min(...us);
  const hi = Math.max(...us);
  const span = hi - lo || 1;
  const t = us.map((u) => (2 * (u - lo)) / span - 1);
  const m = degree + 1;
  const a = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (let i = 0; i < n; i++) {
    const pw = [1];
    for (let k = 1; k < m; k++) pw.push(pw[k - 1] * t[i]);
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < m; c++) a[r][c] += pw[r] * pw[c];
      a[r][m] += pw[r] * vs[i];
    }
  }
  for (let col = 0; col < m; col++) {
    let pivot = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const d = a[col][col] || 1e-12;
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const f = a[r][col] / d;
      for (let c = col; c <= m; c++) a[r][c] -= f * a[col][c];
    }
  }
  const coef = a.map((r, i) => r[m] / (r[i] || 1e-12));
  const f = (u) => {
    const tt = Math.min(Math.max((2 * (u - lo)) / span - 1, -1), 1);
    let v = 0;
    let p = 1;
    for (let k = 0; k < m; k++) {
      v += coef[k] * p;
      p *= tt;
    }
    return v;
  };
  let rss = 0;
  for (let i = 0; i < n; i++) rss += (f(us[i]) - vs[i]) ** 2;
  return { f, lo, hi, rms: Math.sqrt(rss / n) };
}

// Las líneas que se aplanan: en el marco sin perspectiva, cada una con su
// posición (la mediana) y la curva de cuánto se aparta de ella. `across` es la
// coordenada que la línea debería tener fija (1 = y en una fila, 0 = x en
// una columna).
function bentLines(chains, toFrame, across, maxShift) {
  const along = 1 - across;
  const out = [];
  for (const chain of chains) {
    const pts = chain.map(toFrame);
    const pos = median(pts.map((p) => p[across]));
    const offsets = pts.map((p) => p[across] - pos);
    const fit = polyFit(
      pts.map((p) => p[along]),
      offsets,
      Math.min(3, pts.length - 2),
    );
    if (fit.rms <= MAX_RMS && Math.max(...offsets.map(Math.abs)) <= maxShift) out.push({ pos, ...fit });
  }
  return out;
}

// El plan para enderezar una hoja de `w` × `h` desde su tinta (`inkMask`): la
// homografía al marco sin perspectiva (`T`, con el centro de la foto en el
// origen), el rectángulo que ocupa la hoja en ese marco y las líneas que se
// aplanan. Sin filas y columnas suficientes, o con una perspectiva que no
// parece de una hoja, `{ ok: false, reason }`.
export function planStraighten(ink, w, h) {
  const rowChains = findLines(ink, w, h);
  const columnChains = findLines(transpose(ink, w, h), h, w).map((chain) => chain.map((p) => ({ x: p.y, y: p.x })));
  const found = { rows: rowChains.length, columns: columnChains.length };
  if (rowChains.length < MIN_ROWS || columnChains.length < MIN_COLUMNS) return { ok: false, reason: "lines", ...found };

  const cx = w / 2;
  const cy = h / 2;
  const unit = Math.max(w, h) / 2;
  const rows = robustVanishingPoint(rowChains.map((chain) => ({ ...chainLine(chain, false, cx, cy, unit), chain })));
  const columns = robustVanishingPoint(columnChains.map((chain) => ({ ...chainLine(chain, true, cx, cy, unit), chain })));
  const vRows = [rows.v[0] * unit, rows.v[1] * unit, rows.v[2]];
  const vColumns = [columns.v[0] * unit, columns.v[1] * unit, columns.v[2]];
  // El horizonte, que pasa por los dos puntos de fuga, se lleva al infinito.
  const horizon = cross(vRows, vColumns);
  const horizonDistance = Math.abs(horizon[2]) / (Math.hypot(horizon[0], horizon[1]) || 1e-12);
  if (horizonDistance < MIN_HORIZON * Math.hypot(w, h)) return { ok: false, reason: "perspective", ...found };
  const toAffine = [
    [1, 0, 0],
    [0, 1, 0],
    [horizon[0] / horizon[2], horizon[1] / horizon[2], 1],
  ];
  // Después, las direcciones de las filas y las columnas pasan a los ejes.
  let dRow = [vRows[0], vRows[1]];
  let dColumn = [vColumns[0], vColumns[1]];
  const nRow = Math.hypot(...dRow);
  const nColumn = Math.hypot(...dColumn);
  dRow = dRow.map((c) => c / nRow);
  dColumn = dColumn.map((c) => c / nColumn);
  if (dRow[0] < 0) dRow = dRow.map((c) => -c);
  if (dColumn[1] < 0) dColumn = dColumn.map((c) => -c);
  const angle = (Math.acos(Math.min(1, Math.abs(dRow[0] * dColumn[0] + dRow[1] * dColumn[1]))) * 180) / Math.PI;
  if (angle < MIN_ANGLE) return { ok: false, reason: "angle", ...found };
  const det = dRow[0] * dColumn[1] - dColumn[0] * dRow[1];
  const toAxes = [
    [dColumn[1] / det, -dColumn[0] / det, 0],
    [-dRow[1] / det, dRow[0] / det, 0],
    [0, 0, 1],
  ];
  const T = multiply(toAxes, toAffine);
  const corners = [
    [-cx, -cy],
    [w - cx, -cy],
    [w - cx, h - cy],
    [-cx, h - cy],
  ].map(([x, y]) => project(T, x, y));
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const ox = Math.min(...xs);
  const oy = Math.min(...ys);
  const outW = Math.round(Math.max(...xs) - ox);
  const outH = Math.round(Math.max(...ys) - oy);
  if (outW * outH > MAX_GROWTH * w * h) return { ok: false, reason: "size", ...found };

  const toFrame = (p) => project(T, p.x - cx, p.y - cy);
  const maxShift = MAX_BEND * Math.max(w, h);
  return {
    ok: true,
    ...found,
    T,
    Tinv: invert(T),
    cx,
    cy,
    ox,
    oy,
    outW,
    outH,
    flatRows: bentLines(
      rows.lines.map((line) => line.chain),
      toFrame,
      1,
      maxShift,
    ),
    flatColumns: bentLines(
      columns.lines.map((line) => line.chain),
      toFrame,
      0,
      maxShift,
    ),
  };
}

// Cuánto se corre cada nodo de la grilla para aplanar las líneas. En cada
// columna de nodos (o fila, para las columnas de la hoja) se promedian las
// líneas pesadas por la distancia al cubo, así manda la más cercana, y una
// línea pesa menos a medida que el nodo se aleja de su tramo: el corrimiento
// cambia sin saltos.
function shiftGrid(lines, gw, gh, ox, oy, alongX, fade) {
  const grid = new Float32Array(gw * gh);
  if (!lines.length) return grid;
  const nAlong = alongX ? gw : gh;
  const nAcross = alongX ? gh : gw;
  for (let i = 0; i < nAlong; i++) {
    const a = (alongX ? ox : oy) + i * GRID;
    const here = lines.map((line) => {
      const outside = a < line.lo ? line.lo - a : a > line.hi ? a - line.hi : 0;
      return { pos: line.pos, value: line.f(a), weight: Math.exp(-((outside / fade) ** 2)) + 1e-4 };
    });
    for (let j = 0; j < nAcross; j++) {
      const b = (alongX ? oy : ox) + j * GRID;
      let sw = 0;
      let sv = 0;
      for (const p of here) {
        const d = Math.abs(b - p.pos) + 2;
        const wt = p.weight / (d * d * d);
        sw += wt;
        sv += wt * p.value;
      }
      grid[alongX ? j * gw + i : i * gw + j] = sv / sw;
    }
  }
  return grid;
}

// La hoja enderezada según `plan`: cada píxel de la salida toma el color del
// punto de la foto que le corresponde (interpolado entre los cuatro píxeles
// vecinos). Lo que cae fuera de la foto queda blanco.
export function renderStraight(image, plan) {
  const { data, width: w, height: h } = image;
  const { Tinv, cx, cy, ox, oy, outW, outH } = plan;
  // El punto de la foto se calcula en los nodos de la grilla y se interpola
  // entre ellos: en 8 px la homografía es casi lineal.
  const gw = Math.floor((outW - 1) / GRID) + 2;
  const gh = Math.floor((outH - 1) / GRID) + 2;
  const dy = shiftGrid(plan.flatRows, gw, gh, ox, oy, true, 0.05 * outW);
  const dx = shiftGrid(plan.flatColumns, gw, gh, ox, oy, false, 0.05 * outH);
  const srcX = new Float32Array(gw * gh);
  const srcY = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const k = j * gw + i;
      const [x, y] = project(Tinv, ox + i * GRID + dx[k], oy + j * GRID + dy[k]);
      srcX[k] = x + cx;
      srcY[k] = y + cy;
    }
  }
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let v = 0; v < outH; v++) {
    const j = Math.floor(v / GRID);
    const ty = (v - j * GRID) / GRID;
    for (let u = 0; u < outW; u++) {
      const i = Math.floor(u / GRID);
      const tx = (u - i * GRID) / GRID;
      const k = j * gw + i;
      const px = (srcX[k] * (1 - tx) + srcX[k + 1] * tx) * (1 - ty) + (srcX[k + gw] * (1 - tx) + srcX[k + gw + 1] * tx) * ty;
      const py = (srcY[k] * (1 - tx) + srcY[k + 1] * tx) * (1 - ty) + (srcY[k + gw] * (1 - tx) + srcY[k + gw + 1] * tx) * ty;
      const o = (v * outW + u) * 4;
      out[o + 3] = 255;
      if (px < 0 || py < 0 || px > w - 1 || py > h - 1) {
        out[o] = 255;
        out[o + 1] = 255;
        out[o + 2] = 255;
        continue;
      }
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      const x1 = Math.min(x0 + 1, w - 1);
      const y1 = Math.min(y0 + 1, h - 1);
      const fx = px - x0;
      const fy = py - y0;
      const a = (y0 * w + x0) * 4;
      const b = (y0 * w + x1) * 4;
      const c = (y1 * w + x0) * 4;
      const d = (y1 * w + x1) * 4;
      for (let ch = 0; ch < 3; ch++) {
        out[o + ch] = (data[a + ch] * (1 - fx) + data[b + ch] * fx) * (1 - fy) + (data[c + ch] * (1 - fx) + data[d + ch] * fx) * fy;
      }
    }
  }
  return { data: out, width: outW, height: outH };
}

// La hoja enderezada desde sus líneas, o `null` si no se encontraron (una hoja
// sin tabla). Las líneas se buscan en `inkSource` (la hoja con el filtro
// ✨ Limpia), del mismo tamaño que `image`.
export function straightenPage(image, inkSource = image) {
  const plan = planStraighten(inkMask(inkSource), image.width, image.height);
  return plan.ok ? renderStraight(image, plan) : null;
}
