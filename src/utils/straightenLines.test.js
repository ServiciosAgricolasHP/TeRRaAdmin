import { describe, expect, it } from "vitest";
import { findLines, inkMask, planStraighten, renderStraight, straightenPage } from "./straightenLines";

const W = 700;
const H = 900;
// La planilla en la hoja plana: filas cada 50 px entre y = 100 y y = 700, y
// cinco columnas entre x = 50 y x = 550.
const ROWS = Array.from({ length: 13 }, (_, i) => 100 + i * 50);
const COLUMNS = [50, 150, 300, 450, 550];

// Una foto de `W` × `H` de la planilla: `toSheet` lleva cada píxel de la foto
// a la hoja plana, y lo que cae a menos de 1,2 px de una línea es tinta.
function photo(toSheet, { rows = ROWS, columns = COLUMNS } = {}) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [u, v] = toSheet(x + 0.5, y + 0.5);
      if (u < 49 || u > 551 || v < 99 || v > 701) continue;
      if (rows.some((r) => Math.abs(v - r) < 1.2) || columns.some((c) => Math.abs(u - c) < 1.2)) {
        const o = (y * W + x) * 4;
        data[o] = 40;
        data[o + 1] = 40;
        data[o + 2] = 40;
      }
    }
  }
  return { data, width: W, height: H };
}

// Una foto en ángulo: girada 4°, con perspectiva (la hoja se aleja hacia
// arriba a la derecha) y, si `bend`, con las filas curvadas como una hoja
// sobre una tablilla.
function tilted(bend = 0) {
  const angle = (4 * Math.PI) / 180;
  return (x, y) => {
    const px = x - W / 2;
    const py = y - H / 2;
    const z = 1 + 0.0002 * px - 0.00015 * py;
    const u = (Math.cos(angle) * px - Math.sin(angle) * py) / z + 300;
    const v = (Math.sin(angle) * px + Math.cos(angle) * py) / z + 400;
    return [u, v - bend * Math.sin((Math.PI * (u - 50)) / 500)];
  };
}

const flat = (x, y) => [x - 50, y];

// Cuánto se aparta cada línea de una recta horizontal (o vertical): lo que
// varía su y (o su x) de punta a punta.
function spreads(image) {
  const ink = inkMask(image);
  const { width: w, height: h } = image;
  const transposed = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) transposed[x * h + y] = ink[y * w + x];
  const spread = (chain, key) => Math.max(...chain.map((p) => p[key])) - Math.min(...chain.map((p) => p[key]));
  return {
    rows: findLines(ink, w, h).map((chain) => spread(chain, "y")),
    columns: findLines(transposed, h, w).map((chain) => spread(chain, "y")),
  };
}

describe("inkMask", () => {
  it("marca como tinta lo más oscuro que INK_LIMIT, también el gris claro de una línea", () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255, 200, 200, 200, 255, 30, 30, 200, 255]);
    expect([...inkMask({ data, width: 3, height: 1 })]).toEqual([0, 1, 1]);
  });
});

describe("findLines", () => {
  const mask = (draw) => {
    const m = new Uint8Array(W * H);
    draw((x, y) => (m[y * W + x] = 1));
    return m;
  };

  it("encuentra una línea delgada de lado a lado, con sus tramos de izquierda a derecha", () => {
    const m = mask((set) => {
      for (let x = 0; x < W; x++) for (let y = 300; y < 302; y++) set(x, y);
    });
    const lines = findLines(m, W, H);
    expect(lines).toHaveLength(1);
    expect(lines[0].length).toBeGreaterThan(20);
    expect(lines[0].every((p) => Math.abs(p.y - 300.5) < 1)).toBe(true);
    expect(lines[0].every((p, i) => i === 0 || p.x > lines[0][i - 1].x)).toBe(true);
  });

  it("no toma por línea una franja gruesa, como un título en negrita", () => {
    const m = mask((set) => {
      for (let x = 100; x < 600; x++) for (let y = 200; y < 222; y++) set(x, y);
    });
    expect(findLines(m, W, H)).toEqual([]);
  });

  it("sigue una línea inclinada", () => {
    const m = mask((set) => {
      for (let x = 0; x < W; x++) {
        const y = Math.round(400 + 0.1 * x);
        set(x, y);
        set(x, y + 1);
      }
    });
    const [line] = findLines(m, W, H);
    expect(line.every((p) => Math.abs(p.y - (400.5 + 0.1 * p.x)) < 1.5)).toBe(true);
  });
});

describe("planStraighten", () => {
  it("sin columnas no endereza", () => {
    const image = photo(flat, { columns: [] });
    expect(planStraighten(inkMask(image), W, H)).toMatchObject({ ok: false, reason: "lines", columns: 0 });
  });

  it("una hoja sin líneas queda como está", () => {
    const image = { data: new Uint8ClampedArray(W * H * 4).fill(255), width: W, height: H };
    expect(straightenPage(image)).toBeNull();
  });

  it("una planilla derecha casi no cambia", () => {
    const plan = planStraighten(inkMask(photo(flat)), W, H);
    expect(plan.ok).toBe(true);
    expect(plan.rows).toBe(13);
    expect(plan.columns).toBe(5);
    expect(Math.abs(plan.outW - W)).toBeLessThanOrEqual(2);
    expect(Math.abs(plan.outH - H)).toBeLessThanOrEqual(2);
  });
});

describe("straightenPage", () => {
  it("deja horizontales las filas y verticales las columnas de una foto en ángulo", () => {
    const image = photo(tilted());
    const before = spreads(image);
    expect(Math.max(...before.rows)).toBeGreaterThan(20);
    expect(Math.max(...before.columns)).toBeGreaterThan(20);

    const after = spreads(straightenPage(image));
    expect(after.rows.length).toBeGreaterThanOrEqual(12);
    expect(after.columns.length).toBeGreaterThanOrEqual(4);
    expect(Math.max(...after.rows)).toBeLessThanOrEqual(3);
    expect(Math.max(...after.columns)).toBeLessThanOrEqual(3);
  });

  it("aplana las filas curvadas de una hoja sobre una tablilla", () => {
    const image = photo(tilted(12));
    const after = spreads(straightenPage(image));
    expect(after.rows.length).toBeGreaterThanOrEqual(12);
    expect(Math.max(...after.rows)).toBeLessThanOrEqual(3);
    expect(Math.max(...after.columns)).toBeLessThanOrEqual(3);
  });

  it("deja en blanco lo que cae fuera de la foto", () => {
    const image = photo(tilted());
    const plan = planStraighten(inkMask(image), W, H);
    const out = renderStraight(image, plan);
    expect(out.data.length).toBe(out.width * out.height * 4);
    expect([...out.data.slice(0, 4)]).toEqual([255, 255, 255, 255]);
  });
});
