import { pdfSafeText } from "../../utils/pdfText";

// Una impresión de Nómina (el HTML de `printReceipts.js`) como PDF, sin pasar
// por la ventana de impresión. El HTML se dibuja en un marco fuera de la
// pantalla, del ancho que deja una hoja A4 apaisada, y cada hoja (`.receipt`)
// se copia con jsPDF + jspdf-autotable, cargados lazy: los encabezados, las
// tablas con los anchos, colores y alineaciones del HTML, y las firmas. El
// encabezado de cada tabla se repite al cambiar de hoja, y cada hoja lleva al
// pie el título y "Página N de M". El texto queda seleccionable.

const PX = 25.4 / 96; // mm por px de CSS
const PT = 0.75; // pt por px de CSS
const PT_MM = 25.4 / 72; // mm por pt
const LINE = 1.15; // alto de línea de jsPDF
const M = 14; // margen, el mismo de la impresión
const PAGE_W = 297;
const PAGE_H = 210;
const CONTENT_W = PAGE_W - 2 * M;
const BOTTOM = PAGE_H - M - 4;
const TEXT = [34, 34, 34];
const MUTED = [102, 102, 102];
const GRID = [153, 153, 153];

export async function writePrintPdf(html, fileName) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const frame = await renderFrame(html);
  try {
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" });
    drawDocument(pdf, autoTable, frame.contentWindow);
    pdf.save(fileName);
  } finally {
    frame.remove();
  }
}

// El marco no ejecuta scripts (`sandbox` sin `allow-scripts`) y mide lo que la
// hoja deja para el contenido; las hojas van sin el relleno que llevan en
// pantalla, como al imprimir.
function renderFrame(html) {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-same-origin");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${Math.round(CONTENT_W / PX)}px;height:1200px;border:0;`;
    frame.onload = () => {
      frame.contentDocument.head.insertAdjacentHTML("beforeend", "<style>.receipt { padding: 0 !important; }</style>");
      resolve(frame);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

const num = (v) => parseFloat(v) || 0;

// "rgb(255, 242, 204)" → [255, 242, 204]; transparente → null.
function rgbOf(value) {
  const m = /rgba?\(([^)]+)\)/.exec(value || "");
  if (!m) return null;
  const [r, g, b, a = "1"] = m[1].split(",").map((s) => s.trim());
  if (num(a) === 0) return null;
  return [Math.round(num(r)), Math.round(num(g)), Math.round(num(b))];
}

function alignOf(textAlign) {
  if (textAlign.includes("right") || textAlign === "end") return "right";
  if (textAlign.includes("center")) return "center";
  return "left";
}

function drawDocument(pdf, autoTable, win) {
  const doc = win.document;
  const css = (el) => win.getComputedStyle(el);
  let y = M;
  let originX = 0;
  const xOf = (left) => M + (left - originX) * PX;

  const font = (size, style = "normal", color = TEXT) => {
    pdf.setFont("helvetica", style);
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
  };
  const lineHeight = (size) => size * PT_MM * LINE;
  // Salta de hoja si no caben `mm` más; así un título o una firma no quedan
  // solos al pie.
  const ensure = (mm) => {
    if (y + mm > BOTTOM && y > M + 1) {
      pdf.addPage();
      y = M;
    }
  };
  const isBold = (cs) => num(cs.fontWeight) >= 600;
  const flat = (el) => pdfSafeText(el.textContent.replace(/\s+/g, " "));

  // El título, el subtítulo y los datos de la derecha de una hoja, con la
  // línea de abajo.
  const header = (hd) => {
    const meta = hd.querySelector(".meta");
    const metaLines = meta ? [...meta.children].map(flat) : [];
    font(9);
    const metaW = metaLines.reduce((w, t) => Math.max(w, pdf.getTextWidth(t)), 0);
    const leftW = CONTENT_W - metaW - 8;
    let left = y;
    const h1 = hd.querySelector("h1");
    if (h1) {
      const clone = h1.cloneNode(true);
      clone.querySelector(".copy-tag")?.remove();
      const size = num(css(h1).fontSize) * PT;
      font(size, "bold");
      const lines = pdf.splitTextToSize(flat(clone), leftW);
      pdf.text(lines, M, left, { baseline: "top" });
      left += lines.length * lineHeight(size);
      const tag = h1.querySelector(".copy-tag");
      if (tag) {
        font(7.5, "bold", MUTED);
        const text = flat(tag);
        const w = pdf.getTextWidth(text) + 4;
        pdf.setFillColor(255, 230, 153);
        pdf.setDrawColor(...GRID);
        pdf.setLineWidth(0.2);
        pdf.rect(M, left + 0.5, w, 4.6, "FD");
        pdf.text(text, M + 2, left + 1.3, { baseline: "top" });
        left += 6;
      }
    }
    const sub = hd.querySelector(".sub");
    if (sub) {
      font(9, "normal", MUTED);
      const lines = pdf.splitTextToSize(flat(sub), leftW);
      pdf.text(lines, M, left + 0.5, { baseline: "top" });
      left += lines.length * lineHeight(9) + 0.5;
    }
    font(9);
    metaLines.forEach((t, i) => pdf.text(t, PAGE_W - M, y + i * lineHeight(9), { baseline: "top", align: "right" }));
    y = Math.max(left, y + metaLines.length * lineHeight(9)) + num(css(hd).paddingBottom) * PX;
    pdf.setDrawColor(85, 85, 85);
    pdf.setLineWidth(0.5);
    pdf.line(M, y, PAGE_W - M, y);
  };

  // Un título dentro de la hoja (el ciclo, la labor, un resumen), con su
  // fondo y su borde.
  const heading = (h, cs) => {
    const rect = h.getBoundingClientRect();
    const size = num(cs.fontSize) * PT;
    const pad = { top: num(cs.paddingTop) * PX, left: num(cs.paddingLeft) * PX, bottom: num(cs.paddingBottom) * PX };
    const x = xOf(rect.left);
    const w = rect.width * PX;
    font(size, isBold(cs) ? "bold" : "normal", rgbOf(cs.color) || TEXT);
    const lines = pdf.splitTextToSize(flat(h), w - 2 * pad.left);
    const height = pad.top + lines.length * lineHeight(size) + pad.bottom;
    ensure(height + 16);
    const fill = rgbOf(cs.backgroundColor);
    const border = num(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none";
    if (fill) pdf.setFillColor(...fill);
    if (border) {
      pdf.setDrawColor(...(rgbOf(cs.borderTopColor) || GRID));
      pdf.setLineWidth(0.2);
    }
    if (fill || border) pdf.rect(x, y, w, height, fill && border ? "FD" : fill ? "F" : "S");
    pdf.text(lines, x + pad.left, y + pad.top, { baseline: "top" });
    y += height;
  };

  // Un párrafo: el resumen sobre la firma, el título de una sección.
  const textBlock = (el, cs) => {
    const rect = el.getBoundingClientRect();
    const size = num(cs.fontSize) * PT;
    const padTop = num(cs.paddingTop) * PX;
    const padBottom = num(cs.paddingBottom) * PX;
    const x = xOf(rect.left);
    const w = rect.width * PX;
    font(size, isBold(cs) ? "bold" : "normal", rgbOf(cs.color) || TEXT);
    const lines = pdf.splitTextToSize(pdfSafeText(el.innerText), w);
    const height = padTop + lines.length * lineHeight(size) + padBottom;
    ensure(cs.breakAfter === "avoid" ? height + 16 : height);
    if (num(cs.borderTopWidth) > 0 && cs.borderTopStyle !== "none") {
      pdf.setDrawColor(...(rgbOf(cs.borderTopColor) || GRID));
      pdf.setLineWidth(0.2);
      if (cs.borderTopStyle === "dashed") pdf.setLineDashPattern([0.8, 0.8], 0);
      pdf.line(x, y, x + w, y);
      pdf.setLineDashPattern([], 0);
    }
    const align = alignOf(cs.textAlign);
    const tx = align === "right" ? x + w : align === "center" ? x + w / 2 : x;
    pdf.text(lines, tx, y + padTop, { baseline: "top", align });
    y += height;
  };

  // Las líneas de firma, donde las dibuja el HTML.
  const signatures = (el) => {
    const box = el.getBoundingClientRect();
    ensure(box.height * PX + 2);
    for (const sign of el.children) {
      const line = sign.querySelector(".line");
      const rect = sign.getBoundingClientRect();
      const x = xOf(rect.left);
      const w = rect.width * PX;
      if (line) {
        const ly = y + (line.getBoundingClientRect().top - box.top) * PX;
        pdf.setDrawColor(68, 68, 68);
        pdf.setLineWidth(0.3);
        pdf.line(x, ly, x + w, ly);
      }
      for (const label of sign.children) {
        if (label === line) continue;
        const cs = css(label);
        font(num(cs.fontSize) * PT || 8, "normal", rgbOf(cs.color) || TEXT);
        const ty = y + (label.getBoundingClientRect().top - box.top) * PX;
        pdf.text(pdfSafeText(label.innerText), x + w / 2, ty, { baseline: "top", align: "center" });
      }
    }
    y += box.height * PX;
  };

  const fillOf = (cell) => {
    for (let el = cell; el && el.tagName !== "BODY"; el = el.parentElement) {
      const color = rgbOf(css(el).backgroundColor);
      if (color) return color;
      if (el.tagName === "TABLE") break;
    }
    return false;
  };
  // Negrita si toda la celda va en <b>, como los subtotales.
  const allBold = (cell) => {
    const all = cell.textContent.replace(/\s/g, "");
    const bold = [...cell.querySelectorAll("b, strong")].map((b) => b.textContent).join("").replace(/\s/g, "");
    return all.length > 0 && bold.length >= all.length;
  };
  const cellOf = (cell) => {
    const cs = css(cell);
    const bold = isBold(cs) || allBold(cell);
    const italic = cs.fontStyle === "italic";
    return {
      content: pdfSafeText(cell.innerText),
      colSpan: cell.colSpan,
      rowSpan: cell.rowSpan,
      styles: {
        fillColor: fillOf(cell),
        textColor: rgbOf(cs.color) || TEXT,
        fontStyle: bold && italic ? "bolditalic" : bold ? "bold" : italic ? "italic" : "normal",
        fontSize: num(cs.fontSize) * PT,
        halign: alignOf(cs.textAlign),
        valign: cs.verticalAlign === "top" ? "top" : "middle",
        cellPadding: {
          top: num(cs.paddingTop) * PX,
          right: num(cs.paddingRight) * PX,
          bottom: num(cs.paddingBottom) * PX,
          left: num(cs.paddingLeft) * PX,
        },
      },
    };
  };
  const rowsOf = (group) =>
    group ? [...group.rows].filter((r) => css(r).display !== "none").map((r) => [...r.cells].map(cellOf)) : [];

  // Una tabla con los anchos de columna con que la dibuja el HTML.
  const table = (t) => {
    const rect = t.getBoundingClientRect();
    const headRow = t.tHead?.rows[0] || t.rows[0];
    if (!headRow) return;
    const widths = [...headRow.cells].map((c) => c.getBoundingClientRect().width * PX);
    const x = xOf(rect.left);
    const tableWidth = widths.reduce((s, w) => s + w, 0);
    ensure(Math.min(24, rect.height * PX));
    autoTable(pdf, {
      head: rowsOf(t.tHead),
      body: [...t.tBodies].flatMap(rowsOf),
      foot: rowsOf(t.tFoot),
      startY: y,
      margin: { top: M, bottom: PAGE_H - BOTTOM, left: x, right: Math.max(0, PAGE_W - x - tableWidth) },
      tableWidth,
      columnStyles: Object.fromEntries(widths.map((w, i) => [i, { cellWidth: w }])),
      theme: "plain",
      styles: { font: "helvetica", overflow: "linebreak", lineWidth: 0.2, lineColor: GRID, textColor: TEXT },
      showHead: "everyPage",
      showFoot: "lastPage",
      rowPageBreak: "avoid",
    });
    y = pdf.lastAutoTable.finalY;
  };

  const isTextBlock = (el) =>
    el.textContent.trim() !== "" && [...el.children].every((c) => css(c).display.startsWith("inline"));

  const walk = (el) => {
    for (const child of el.children) {
      const cs = css(child);
      if (cs.display === "none" || child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
      y += num(cs.marginTop) * PX;
      if (child.classList.contains("hd")) header(child);
      else if (child.tagName === "TABLE") table(child);
      else if (/^H[1-6]$/.test(child.tagName)) heading(child, cs);
      else if (child.classList.contains("signs")) signatures(child);
      else if (isTextBlock(child)) textBlock(child, cs);
      else {
        if (cs.breakInside === "avoid") ensure(child.getBoundingClientRect().height * PX);
        walk(child);
      }
      y += num(cs.marginBottom) * PX;
    }
  };

  const sheets = [...doc.body.children].filter((el) => el.classList.contains("receipt"));
  sheets.forEach((sheet, i) => {
    if (i > 0) pdf.addPage();
    y = M;
    originX = sheet.getBoundingClientRect().left;
    walk(sheet);
  });

  const title = pdfSafeText(doc.title);
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    pdf.setPage(p);
    font(7.5, "normal", MUTED);
    pdf.text(title, M, PAGE_H - 8);
    pdf.text(`Página ${p} de ${pages}`, PAGE_W - M, PAGE_H - 8, { align: "right" });
  }
}
