import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Los colores de la interfaz salen de las variables del tema ("Colores" en
// AGENTS.md): una clase de la paleta de Tailwind (`bg-amber-100`,
// `dark:text-violet-400`) o un hex dentro de una clase (`bg-[#fef3c7]`) se ve
// igual en todos los temas.
const SRC = fileURLToPath(new URL(".", import.meta.url));
const PALETTE_CLASS =
  /\b(?:bg|text|border|ring|from|to|via|fill|stroke|outline|divide|decoration|accent|shadow)-(?:amber|violet|purple|sky|indigo|emerald|green|red|blue|yellow|orange|rose|pink|teal|cyan|lime|fuchsia|slate|gray|zinc|neutral|stone)-\d{2,3}\b/;
const HEX_CLASS = /\b(?:bg|text|border|ring|fill|stroke)-\[#[0-9a-fA-F]{3,8}\]/;

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.jsx?$/.test(entry.name) && !entry.name.endsWith(".test.js") ? [path] : [];
  });
}

describe("colores del tema", () => {
  it("ningún archivo usa la paleta fija de Tailwind ni un hex dentro de una clase", () => {
    const found = [];
    for (const file of sourceFiles(SRC)) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (PALETTE_CLASS.test(line) || HEX_CLASS.test(line)) found.push(`${relative(SRC, file)}:${i + 1}`);
        });
    }
    expect(found).toEqual([]);
    // Recorre los ~750 archivos de `src`: con los workers de vitest en paralelo
    // pasa de los 5 s que vitest da por defecto.
  }, 60000);
});
