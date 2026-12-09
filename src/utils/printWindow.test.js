import { describe, it, expect, vi } from "vitest";

vi.mock("html-to-image", () => ({ toBlob: vi.fn(), toPng: vi.fn() }));
const { photosDocument, printDocument, PRINT_GRID_CSS } = await import("./printWindow");

describe("printDocument", () => {
  it("lleva el título, el cuerpo y la orientación de la hoja", () => {
    const html = printDocument({ title: "Resumen", body: "<table></table>", page: "portrait", margin: "10mm" });
    expect(html).toContain("<title>Resumen</title>");
    expect(html).toContain("<body><table></table>");
    expect(html).toContain("@page { size: portrait; margin: 10mm; }");
  });

  it("por defecto va apaisado con margen de 12 mm", () => {
    expect(printDocument({ body: "" })).toContain("@page { size: landscape; margin: 12mm; }");
  });

  it("escapa el título, que puede traer nombres escritos a mano", () => {
    const html = printDocument({ title: 'Faena <Norte> & "Sur"', body: "" });
    expect(html).toContain("<title>Faena &lt;Norte&gt; &amp; &quot;Sur&quot;</title>");
  });

  it("suma el CSS propio después del común, así lo puede pisar", () => {
    const html = printDocument({ body: "", css: PRINT_GRID_CSS });
    expect(html.indexOf(PRINT_GRID_CSS)).toBeGreaterThan(html.indexOf("table { border-collapse"));
  });

  it("imprime al cargar salvo que se pida lo contrario", () => {
    expect(printDocument({ body: "" })).toContain("window.print()");
    expect(printDocument({ body: "", autoPrint: false })).not.toContain("window.print()");
  });
});

describe("photosDocument", () => {
  const photos = [
    { url: "https://files.test/a.jpg?alt=media&token=1", caption: "Cosecha · 08-12-2026 <asistencia>" },
    { url: "https://files.test/b.jpg", caption: "" },
  ];

  it("pone una foto por hoja, con su leyenda escapada", () => {
    const html = photosDocument(photos, { title: "Fotos" });
    expect(html.match(/class="photo-page"/g)).toHaveLength(2);
    expect(html).toContain('src="https://files.test/a.jpg?alt=media&amp;token=1"');
    expect(html).toContain("<p>Cosecha · 08-12-2026 &lt;asistencia&gt;</p>");
    expect(html).toContain("@page { size: portrait; margin: 8mm; }");
  });

  it("imprime recién cuando cargaron todas las fotos, también si una falla", () => {
    const html = photosDocument(photos);
    expect(html).toContain("let pending = 2;");
    expect(html.match(/onload="photoReady\(\)" onerror="photoReady\(\)"/g)).toHaveLength(2);
    expect(html.indexOf("function photoReady")).toBeLessThan(html.indexOf("<img"));
    expect(html).not.toContain("window.onload");
  });
});
