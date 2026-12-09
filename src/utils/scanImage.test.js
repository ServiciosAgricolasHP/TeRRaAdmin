import { describe, expect, it } from "vitest";
import { applyScanFilter, fullPageCorners, growToPaper, paperBackground } from "./scanImage";

const W = 200;
const H = 300;

// Una hoja fotografiada: papel amarillento con sombra (oscuro a la izquierda,
// claro a la derecha), una línea de tinta azul cada 20 filas y una roja cada
// 50 columnas.
function photo() {
  const data = new Uint8ClampedArray(W * H * 4);
  const kind = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const light = 120 + (100 * x) / (W - 1);
      const paper = [light, light * 0.95, light * 0.85];
      let px = paper;
      let k = "paper";
      if (y % 20 === 10 || y % 20 === 11) {
        px = [paper[0] * 0.15, paper[1] * 0.2, paper[2] * 0.6];
        k = "blue";
      } else if (x % 50 === 25) {
        px = [paper[0] * 0.75, paper[1] * 0.15, paper[2] * 0.15];
        k = "red";
      }
      const i = (y * W + x) * 4;
      data[i] = px[0];
      data[i + 1] = px[1];
      data[i + 2] = px[2];
      data[i + 3] = 255;
      kind.push(k);
    }
  }
  return { image: { data, width: W, height: H }, kind };
}

function pixelsOf(image, kind, wanted) {
  const out = [];
  kind.forEach((k, n) => {
    if (k === wanted) out.push([image.data[n * 4], image.data[n * 4 + 1], image.data[n * 4 + 2]]);
  });
  return out;
}

describe("fullPageCorners", () => {
  it("devuelve las cuatro esquinas de la foto entera", () => {
    expect(fullPageCorners(800, 600)).toEqual({
      topLeft: { x: 0, y: 0 },
      topRight: { x: 800, y: 0 },
      bottomRight: { x: 800, y: 600 },
      bottomLeft: { x: 0, y: 600 },
    });
  });
});

// La luminosidad de una foto de 300 × 400: fondo oscuro, la hoja de
// `page` = [x0, y0, x1, y1] y adentro una tabla con borde negro de (50, 120) a
// (250, 360), con renglones, y un encabezado con texto y líneas.
function sheet(page) {
  const w = 300;
  const h = 400;
  const lum = new Uint8Array(w * h).fill(40);
  const [x0, y0, x1, y1] = page;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) lum[y * w + x] = 225;
  const dark = (x, y) => {
    if (x >= 0 && y >= 0 && x < w && y < h) lum[y * w + x] = 30;
  };
  for (let x = 50; x <= 250; x++) {
    for (const y of [120, 121, 359, 360]) dark(x, y);
    for (let y = 140; y < 360; y += 20) dark(x, y);
  }
  for (let y = 120; y <= 360; y++) for (const x of [50, 51, 249, 250, 150]) dark(x, y);
  // El encabezado: palabras cortas y la línea donde se escribe cada dato.
  for (let y = 40; y < 100; y += 15) {
    for (let x = 45; x < 240; x++) if (x % 9 < 4) dark(x, y);
    for (let x = 45; x < 240; x++) dark(x, y + 6);
  }
  return { lum, w, h };
}

const rect = (x0, y0, x1, y1) => ({
  topLeft: { x: x0, y: y0 },
  topRight: { x: x1, y: y0 },
  bottomRight: { x: x1, y: y1 },
  bottomLeft: { x: x0, y: y1 },
});

function expectNear(corners, expected, tolerance) {
  for (const k of Object.keys(expected)) {
    expect(Math.abs(corners[k].x - expected[k].x)).toBeLessThanOrEqual(tolerance);
    expect(Math.abs(corners[k].y - expected[k].y)).toBeLessThanOrEqual(tolerance);
  }
}

describe("growToPaper", () => {
  it("lleva la tabla de una planilla hasta los bordes de la hoja, con el encabezado", () => {
    const { lum, w, h } = sheet([20, 15, 280, 390]);
    expectNear(growToPaper(lum, w, h, rect(50, 120, 250, 360)), rect(20, 15, 280, 390), 4);
  });

  it("llega hasta el borde de la foto si la hoja se sale", () => {
    const { lum, w, h } = sheet([20, 15, 280, 400]);
    const grown = growToPaper(lum, w, h, rect(50, 120, 250, 360));
    expect(grown.bottomLeft.y).toBe(400);
    expect(grown.bottomRight.y).toBe(400);
    expectNear(grown, rect(20, 15, 280, 400), 4);
  });

  it("deja igual una hoja que ya llega al fondo", () => {
    const { lum, w, h } = sheet([20, 15, 280, 390]);
    expectNear(growToPaper(lum, w, h, rect(20, 15, 280, 390)), rect(20, 15, 280, 390), 4);
  });
});

describe("paperBackground", () => {
  it("mide el papel de cada zona sin la tinta", () => {
    const { image } = photo();
    const bg = paperBackground(image.data, W, H);
    expect(bg.cols * bg.cell).toBeGreaterThanOrEqual(W);
    expect(bg.rows * bg.cell).toBeGreaterThanOrEqual(H);
    // La primera celda está en la parte oscura y la última columna en la clara.
    expect(bg.r[0]).toBeGreaterThan(110);
    expect(bg.r[0]).toBeLessThan(150);
    expect(bg.r[bg.cols - 1]).toBeGreaterThan(200);
  });
});

describe("applyScanFilter", () => {
  it("limpia: el papel queda blanco aunque tenga sombra y la tinta conserva su color", () => {
    const { image, kind } = photo();
    applyScanFilter(image, "clean");
    const paper = pixelsOf(image, kind, "paper");
    expect(Math.min(...paper.map(([r, g, b]) => Math.min(r, g, b)))).toBeGreaterThanOrEqual(240);
    const blue = pixelsOf(image, kind, "blue");
    expect(Math.max(...blue.map(([r]) => r))).toBeLessThan(60);
    expect(Math.min(...blue.map(([r, , b]) => b - r))).toBeGreaterThan(60);
    const red = pixelsOf(image, kind, "red");
    expect(Math.min(...red.map(([r, g, b]) => Math.min(r - g, r - b)))).toBeGreaterThan(80);
  });

  it("blanco y negro: el papel blanco, la tinta negra y sin color", () => {
    const { image, kind } = photo();
    applyScanFilter(image, "bw");
    const paper = pixelsOf(image, kind, "paper");
    expect(paper.every(([r, g, b]) => r === 255 && g === 255 && b === 255)).toBe(true);
    const blue = pixelsOf(image, kind, "blue");
    expect(blue.every(([r, g, b]) => r === g && g === b)).toBe(true);
    expect(Math.max(...blue.map(([r]) => r))).toBeLessThan(40);
  });

  it("sin filtro deja los píxeles como estaban", () => {
    const { image } = photo();
    const before = Uint8ClampedArray.from(image.data);
    expect(applyScanFilter(image, "none")).toBe(image);
    expect(image.data.every((v, i) => v === before[i])).toBe(true);
  });
});
