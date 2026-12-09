// El escáner de documentos en el navegador (`components/ScanModal.jsx`): la
// foto en un canvas, los bordes de la hoja y el editor de sus esquinas
// (scanic, que se carga recién al usarlo, en un chunk aparte, con su WASM
// adentro y sin pedir nada a otro sitio), la hoja enderezada con el filtro
// (`utils/scanImage.js`) y las líneas de su tabla derechas
// (`utils/straightenLines.js`), y el JPEG que se sube.
import { IMAGE_MAX_SIDE, shrinkSize } from "./attachments";
import { applyScanFilter, fullPageCorners, growToPaper } from "./scanImage";
import { straightenPage } from "./straightenLines";

// El lado más largo de la foto con que se trabaja: más que lo que se sube,
// así la hoja enderezada no pierde detalle.
const SOURCE_MAX_SIDE = 2400;
const QUALITY = 0.85;
// Bajo esta confianza, lo que scanic encontró no parece una hoja (su
// detector clásico deja bajo 0,33 un cuadrilátero que no pasa sus revisiones).
const MIN_CONFIDENCE = 0.35;
// El lado más largo de la copia en que se mide hasta dónde sigue el papel.
const GROW_MAX_SIDE = 600;

let scanicModule = null;
function scanic() {
  if (!scanicModule) scanicModule = import("scanic");
  return scanicModule;
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" });
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode().finally(() => URL.revokeObjectURL(url));
  return img;
}

// La foto en un canvas, derecha según su orientación y con el lado más largo
// en `SOURCE_MAX_SIDE` como mucho. Una imagen que el navegador no sabe leer
// (un HEIC fuera de Safari) lanza un error con el motivo.
export async function loadPhoto(file) {
  const image = await decode(file).catch(() => null);
  if (!image) throw new Error(`${file.name || "La imagen"}: el navegador no pudo leerla. Prueba con una captura de pantalla o con otra foto.`);
  const { width, height } = shrinkSize(image.width, image.height, SOURCE_MAX_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  image.close?.();
  return canvas;
}

// Lo que scanic encontró, agrandado hasta donde sigue el papel
// (`growToPaper`), medido en una copia chica de la foto.
function grownCorners(canvas, corners) {
  const { width, height } = shrinkSize(canvas.width, canvas.height, GROW_MAX_SIDE);
  const small = document.createElement("canvas");
  small.width = width;
  small.height = height;
  const ctx = small.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const lum = new Uint8Array(width * height);
  for (let i = 0, p = 0; p < lum.length; i += 4, p++) lum[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const sx = width / canvas.width;
  const sy = height / canvas.height;
  const scaled = Object.fromEntries(Object.entries(corners).map(([k, p]) => [k, { x: p.x * sx, y: p.y * sy }]));
  const grown = growToPaper(lum, width, height, scaled);
  return Object.fromEntries(Object.entries(grown).map(([k, p]) => [k, { x: p.x / sx, y: p.y / sy }]));
}

// Las esquinas de la hoja en la foto, en sus píxeles. Si no encuentra una
// hoja, la foto entera y `found: false`.
export async function findPage(canvas) {
  const { scanDocument } = await scanic();
  const result = await scanDocument(canvas, { mode: "detect" }).catch(() => null);
  const confidence = typeof result?.confidence === "number" ? result.confidence : 1;
  if (result?.success && result.corners && confidence >= MIN_CONFIDENCE) return { corners: grownCorners(canvas, result.corners), found: true };
  return { corners: fullPageCorners(canvas.width, canvas.height), found: false };
}

// El editor de las esquinas dentro de `container`: la foto con la hoja
// marcada y una manilla en cada esquina, que se arrastra con el mouse o el
// dedo (con una lupa) o se mueve con las flechas. `onChange` recibe las
// esquinas en cada cambio. Se cierra con `destroy()`.
export async function openCornerEditor(container, canvas, corners, onChange) {
  const { createCornerEditor } = await scanic();
  return createCornerEditor({
    container,
    image: canvas,
    corners,
    toolbar: { enabled: false },
    magnifier: { enabled: true },
    onChange,
  });
}

// Los píxeles en un canvas, con el lado más largo en `IMAGE_MAX_SIDE` como
// mucho.
function imageToCanvas(image) {
  const full = document.createElement("canvas");
  full.width = image.width;
  full.height = image.height;
  full.getContext("2d").putImageData(image, 0, 0);
  const { width, height } = shrinkSize(image.width, image.height, IMAGE_MAX_SIDE);
  if (width === image.width && height === image.height) return full;
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(full, 0, 0, width, height);
  return out;
}

// La hoja enderezada desde sus esquinas, con el lado más largo en
// `IMAGE_MAX_SIDE` como mucho y el filtro aplicado (`SCAN_FILTERS`). Con
// `straighten`, si la hoja tiene una tabla, sus filas y columnas quedan
// derechas (`straightenPage`); `straightened` dice si las encontró.
export async function renderPage(canvas, corners, { filter, straighten }) {
  const { extractDocument } = await scanic();
  const result = await extractDocument(canvas, corners, { output: "canvas" });
  if (!result?.success || !result.output) throw new Error("No se pudo enderezar la hoja. Prueba moviendo las esquinas.");
  const page = result.output;
  const { width, height } = shrinkSize(page.width, page.height, IMAGE_MAX_SIDE);
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(page, 0, 0, width, height);
  if (filter === "none" && !straighten) return { canvas: out, straightened: false };
  const image = ctx.getImageData(0, 0, width, height);
  applyScanFilter(image, filter);
  if (straighten) {
    // Las líneas se buscan en la hoja limpia: sin filtro, en una copia.
    const inkSource = filter === "none" ? applyScanFilter(new ImageData(Uint8ClampedArray.from(image.data), width, height), "clean") : image;
    const flat = straightenPage(image, inkSource);
    if (flat) return { canvas: imageToCanvas(new ImageData(flat.data, flat.width, flat.height)), straightened: true };
  }
  ctx.putImageData(image, 0, 0);
  return { canvas: out, straightened: false };
}

// El canvas en JPEG, listo para subir.
export function pageToJpeg(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No se pudo preparar la foto."))), "image/jpeg", QUALITY),
  );
}
