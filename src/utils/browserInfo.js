// Qué navegador, en qué sistema y en qué tipo de equipo, desde lo que el
// navegador dice de sí mismo (`navigator.userAgent`). Un iPad con iPadOS se
// presenta como un Mac: se reconoce porque tiene pantalla táctil.

// En orden: Samsung Internet, Edge y Opera también dicen "Chrome", y Chrome
// también dice "Safari".
const BROWSERS = [
  ["Samsung Internet", /SamsungBrowser\/(\d+)/],
  ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
  ["Opera", /(?:OPR|OPiOS)\/(\d+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /Version\/(\d+)[\d.]*.*Safari\//],
];

function systemOf(ua, touchPoints) {
  if (/iPhone|iPod/.test(ua)) return { os: "iOS", kind: "phone" };
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return { os: "iPadOS", kind: "tablet" };
  if (/Android/.test(ua)) return { os: "Android", kind: /Mobile/.test(ua) ? "phone" : "tablet" };
  if (/Windows/.test(ua)) return { os: "Windows", kind: "computer" };
  if (/CrOS/.test(ua)) return { os: "ChromeOS", kind: "computer" };
  if (/Macintosh|Mac OS X/.test(ua)) return { os: "macOS", kind: "computer" };
  if (/Linux/.test(ua)) return { os: "Linux", kind: "computer" };
  return { os: "", kind: "computer" };
}

// El modelo que trae el texto del navegador en Android ("SAMSUNG SM-A566B").
// Chrome lo reemplaza por "K", y Firefox por "Mobile" o "Tablet".
const HIDDEN_MODELS = new Set(["K", "Mobile", "Tablet"]);

function uaModelOf(ua) {
  const m = /Android [\d.]+; ([^;)]+?)(?: Build\/[^;)]*)?\)/.exec(ua);
  const model = m ? m[1].trim() : "";
  return HIDDEN_MODELS.has(model) ? "" : model;
}

// `{ browser, browserVersion, os, kind, model, installed }`. `kind` es
// "phone", "tablet" o "computer"; `model`, el que da el navegador (`model`,
// de `navigator.userAgentData` en Chrome para Android) o el del texto, o "";
// `installed`, si la app corre instalada y no en una pestaña.
export function browserInfoOf({ userAgent = "", model = "", standalone = false, touchPoints = 0 } = {}) {
  const ua = String(userAgent);
  const found = BROWSERS.map(([name, re]) => [name, re.exec(ua)]).find(([, m]) => m);
  const { os, kind } = systemOf(ua, touchPoints);
  return {
    browser: found ? found[0] : "",
    browserVersion: found ? found[1][1] : "",
    os,
    kind,
    model: String(model || "").trim() || (os === "Android" ? uaModelOf(ua) : ""),
    installed: standalone === true,
  };
}

const OS_LABELS = { iOS: "iPhone", iPadOS: "iPad" };

// "Chrome en Windows", "Safari en iPhone".
export function browserLabel({ browser, os } = {}) {
  const name = browser || "Navegador";
  const system = OS_LABELS[os] || os;
  return system ? `${name} en ${system}` : name;
}

const KIND_LABELS = { phone: "teléfono", tablet: "tablet", computer: "computador" };

export function browserKindLabel(kind) {
  return KIND_LABELS[kind] || KIND_LABELS.computer;
}
