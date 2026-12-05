import { deleteField, serverTimestamp } from "firebase/firestore";
import { readStored, writeStored } from "../utils/browserStorage";
import { browserInfoOf } from "../utils/browserInfo";
import { staleBrowserIds } from "../utils/userAccounts";

// El navegador desde donde se abre TeRRa, para `browsers` del perfil (ver
// Usuarios). Se escribe junto con la visita (`userPrefsService.recordVisit`),
// sin escrituras ni lecturas propias.

const ID_KEY = "terra.browserId";
const APP_VERSION = typeof __APP_VERSION__ === "undefined" ? "" : __APP_VERSION__;

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

// El identificador guardado en este navegador, o null si todavía no tiene.
export function storedBrowserId() {
  return readStored(ID_KEY);
}

// El identificador de este navegador: uno al azar que queda guardado en él.
// Es del navegador, no de la cuenta.
function browserId() {
  const stored = storedBrowserId();
  if (stored) return stored;
  const id = newId();
  writeStored(ID_KEY, id);
  return id;
}

// El modelo del teléfono, que solo entrega Chrome en Android.
async function modelOf() {
  try {
    const values = await navigator.userAgentData?.getHighEntropyValues?.(["model"]);
    return values?.model || "";
  } catch {
    return "";
  }
}

const isInstalled = () =>
  window.matchMedia?.("(display-mode: standalone)").matches === true || navigator.standalone === true;

// Lo que la visita escribe en `browsers`: este navegador con la hora y, si se
// conoce lo guardado (`known`; `null` = el perfil no tiene ninguno),
// `firstSeenAt` cuando es nuevo y el borrado de los que ya no se usan.
// `undefined` = lo guardado no se conoce: solo se pone al día este.
export async function browserVisitPatch(known) {
  const id = browserId();
  const info = browserInfoOf({
    userAgent: navigator.userAgent,
    model: await modelOf(),
    standalone: isInstalled(),
    touchPoints: navigator.maxTouchPoints || 0,
  });
  const entry = { ...info, appVersion: APP_VERSION, lastSeenAt: serverTimestamp() };
  const patch = {};
  if (known !== undefined) {
    if (!known?.[id]) entry.firstSeenAt = serverTimestamp();
    for (const old of staleBrowserIds(known, id)) patch[old] = deleteField();
  }
  patch[id] = entry;
  return patch;
}
