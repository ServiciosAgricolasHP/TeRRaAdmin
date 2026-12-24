// Texto para las fuentes estándar de jsPDF (Helvetica), que dibujan Latin-1 y
// los signos de Windows-1252 (—, –, …, “ ”, •, €). Un carácter fuera de esa
// tabla desarma la línea entera, así que se cambia por su equivalente o se
// quita.

const REPLACEMENTS = {
  "−": "-",
  "→": "–",
  "←": "–",
  "✓": "OK",
  "\u00a0": " ",
  "\u202f": " ",
};
const CP1252_EXTRAS = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";

// El texto listo para dibujar: con los espacios de cada línea juntos y sin
// espacios en los bordes de las líneas.
export function pdfSafeText(text) {
  let out = "";
  for (const ch of String(text ?? "")) {
    const replacement = REPLACEMENTS[ch];
    if (replacement !== undefined) out += replacement;
    else if (ch === "\n" || ch === "\t" || (ch >= " " && ch.codePointAt(0) <= 0xff && (ch < "\u007f" || ch >= "\u00a0"))) out += ch;
    else if (CP1252_EXTRAS.includes(ch)) out += ch;
  }
  return out
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

// Un nombre de archivo a partir del nombre de una nómina: sin los caracteres
// que Windows no acepta en un nombre.
export function pdfFileName(name, fallback = "Nomina") {
  const clean = [...String(name ?? "")]
    .map((ch) => (ch < " " ? " " : ch))
    .join("")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");
  return clean || fallback;
}
