// Cuentas de TeRRa: el perfil `users/{uid}` decide el acceso y el rol.
// Los permisos de este archivo son los mismos que aplica `firestore.rules`.

import { browserLabel } from "./browserInfo";
import { millisOf } from "./syncedList";

export const ROLE_OPTIONS = [
  { value: "user", label: "Usuario", description: "Todo TeRRa, menos las pantallas de admin." },
  {
    value: "harvest",
    label: "Terreno",
    description: "Las supervisoras de terreno: el escáner de la cosecha, la app de asistencia y, en TeRRa, solo los pesajes de Cosecha QR.",
  },
  { value: "admin", label: "Admin", description: "Todo TeRRa, con las pantallas de admin." },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Formulario de cuenta nueva, con las mismas reglas que `createUser` en
// functions/index.js. Devuelve `{ value }` o `{ error }`.
export function parseNewAccount({ email, role, alias }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) return { error: "El correo no es válido." };
  if (!ROLE_OPTIONS.some((r) => r.value === role)) return { error: "Elige un rol." };
  const cleanAlias = String(alias || "").trim().slice(0, 40);
  return { value: { email: cleanEmail, role, ...(cleanAlias ? { alias: cleanAlias } : {}) } };
}

export function isAdminRole(role) {
  return String(role || "").toLowerCase() === "admin";
}

// El rol de las supervisoras de terreno. El valor guardado es `harvest` y no
// cambia: lo comparan `firestore.rules` y la función que pone la marca
// `appAccess` (functions/access.js), y los perfiles ya lo tienen escrito así.
export function isHarvestRole(role) {
  return String(role || "").toLowerCase() === "harvest";
}

// Un rol que no es admin ni de terreno cuenta como usuario.
export function roleLabel(role) {
  if (isAdminRole(role)) return "Admin";
  return isHarvestRole(role) ? "Terreno" : "Usuario";
}

// Las rutas que abre una cuenta de cosecha; cualquier otra la lleva a
// Cosecha QR.
const HARVEST_PATHS = ["/harvest-qr", "/ayuda"];
export const HARVEST_HOME = "/harvest-qr";

export function harvestAllows(pathname) {
  return HARVEST_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// "ok" | "none" (sin perfil) | "disabled" (suspendida).
export function accessOf(profile) {
  if (!profile) return "none";
  return profile.disabled === true ? "disabled" : "ok";
}

// Cada predicado devuelve el motivo del bloqueo, o null si la acción vale.
// `target` es un perfil de la lista ({ id, role, disabled }); `myUid`, la
// cuenta con la sesión.

export function roleChangeBlock(target, myUid) {
  return target.id === myUid ? "No puedes cambiar tu propio rol." : null;
}

// Por qué `target` no puede pasar a `role`, o null.
export function roleChoiceBlock(target, role) {
  return isAdminRole(role) && !isAdminRole(target.role) && target.disabled === true
    ? "Reactiva la cuenta antes de hacerla admin."
    : null;
}

export function suspendBlock(target, myUid) {
  if (target.id === myUid) return "No puedes suspender tu propia cuenta.";
  if (isAdminRole(target.role) && target.disabled !== true) {
    return "Quítale el rol de admin antes de suspenderla.";
  }
  return null;
}

export function passwordResetBlock(target) {
  return target.email ? null : "Sin correo: aparece cuando la persona entra a TeRRa.";
}

// Asignarle una contraseña: a otra cuenta que no es admin. La propia y las de
// admin se cambian con el correo.
export function passwordSetBlock(target, myUid) {
  if (target.id === myUid) return "Tu propia contraseña se cambia con el correo.";
  return isAdminRole(target.role) ? "Una cuenta admin elige su contraseña con el correo." : null;
}

// El botón Contraseña se apaga solo si no vale ninguno de los dos caminos.
export function passwordBlock(target, myUid) {
  const reset = passwordResetBlock(target);
  return reset && passwordSetBlock(target, myUid) ? reset : null;
}

// Una contraseña que asigna un admin, con las mismas reglas que
// `parsePassword` en functions/index.js: de 6 caracteres (el mínimo de
// Firebase) a 64, sin espacios al principio ni al final. Devuelve el motivo
// si no sirve, o null.
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 64;

export function passwordProblem(password) {
  const text = String(password ?? "");
  if (text.length < PASSWORD_MIN) return `La contraseña tiene que tener al menos ${PASSWORD_MIN} caracteres.`;
  if (text.length > PASSWORD_MAX) return `La contraseña tiene que tener como mucho ${PASSWORD_MAX} caracteres.`;
  return text === text.trim() ? null : "La contraseña no puede empezar ni terminar con un espacio.";
}

// Sin las que se confunden al dictarlas o leerlas: i, l, o, 0 y 1.
const PASSWORD_LETTERS = "abcdefghjkmnpqrstuvwxyz";
const PASSWORD_DIGITS = "23456789";

// Un entero al azar de 0 a `n` − 1, del generador del navegador.
function cryptoRandomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do globalThis.crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

// Una contraseña fácil de dictar y de escribir en un teléfono: 6 letras, un
// guion y 4 números ("kmrtpq-4829"). `randomInt(n)` da un entero de 0 a n − 1.
export function generatePassword(randomInt = cryptoRandomInt) {
  const pick = (chars, count) => Array.from({ length: count }, () => chars[randomInt(chars.length)]).join("");
  return `${pick(PASSWORD_LETTERS, 6)}-${pick(PASSWORD_DIGITS, 4)}`;
}

// Con la app abierta, la visita se vuelve a grabar como mucho una vez cada 30
// minutos. `lastAt` y `now` en milisegundos; `lastAt` 0 = nunca.
export const VISIT_INTERVAL_MS = 30 * 60 * 1000;

export function visitDue(lastAt, now) {
  return !lastAt || now - lastAt >= VISIT_INTERVAL_MS;
}

// "hace 5 min", "hace 3 h", "hace 2 días" y, desde la semana, la fecha.
export function lastSeenLabel(date, now = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "Sin registro";
  const min = Math.floor((now.getTime() - date.getTime()) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  if (d < 7) return d === 1 ? "hace 1 día" : `hace ${d} días`;
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${date.getFullYear()}`;
}

// Los teléfonos donde la cuenta usó la app de escaneo (`devices` del perfil),
// del usado más recientemente al más antiguo: `{ id, model, appVersion,
// lastSeen, active, recent }`. `lastSeen` es un Date o null, `active` dice si
// es el teléfono activo (`activeDevice`, el único donde se pesa con la cuenta)
// y `recent`, si se usó en los últimos `RECENT_DEVICE_DAYS` días.
export const RECENT_DEVICE_DAYS = 30;

export function devicesOf(profile, now = new Date()) {
  const span = RECENT_DEVICE_DAYS * 24 * 60 * 60 * 1000;
  return Object.entries(profile?.devices || {})
    .map(([id, d]) => {
      const ms = millisOf(d?.lastSeenAt) || millisOf(d?.signedInAt);
      return {
        id,
        model: d?.model || "Teléfono",
        appVersion: d?.appVersion || "",
        lastSeen: ms ? new Date(ms) : null,
        active: profile.activeDevice === id,
        recent: !!ms && now.getTime() - ms <= span,
      };
    })
    .sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0));
}

// Los navegadores desde donde la cuenta abrió TeRRa (`browsers` del perfil),
// del usado más recientemente al más antiguo: `{ id, label, kind, model,
// installed, appVersion, lastSeen, firstSeen, recent, current }`. `current`
// dice si es el navegador `currentId` (el de quien mira): el identificador es
// del navegador, así que dos cuentas que entraron desde el mismo lo comparten.
// El de quien mira sin hora es el de su visita recién grabada, que todavía no
// trae la hora del servidor: cuenta como usado ahora.
export function browsersOf(profile, currentId = null, now = new Date()) {
  const span = RECENT_DEVICE_DAYS * 24 * 60 * 60 * 1000;
  return Object.entries(profile?.browsers || {})
    .map(([id, b]) => {
      const ms = millisOf(b?.lastSeenAt) || (currentId && id === currentId ? now.getTime() : 0);
      const first = millisOf(b?.firstSeenAt);
      return {
        id,
        name: typeof b?.name === "string" ? b.name : "",
        label: browserLabel(b),
        kind: b?.kind || "computer",
        model: b?.model || "",
        installed: b?.installed === true,
        appVersion: b?.appVersion || "",
        lastSeen: ms ? new Date(ms) : null,
        firstSeen: first ? new Date(first) : null,
        recent: !!ms && now.getTime() - ms <= span,
        current: !!currentId && id === currentId,
      };
    })
    .sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0));
}

// Los perfiles que tienen anotado el navegador `browserId`: los que entraron
// desde él. Su nombre se guarda en todos.
export function profilesWithBrowser(profiles, browserId) {
  return (profiles || []).filter((p) => !!browserId && !!p?.browsers?.[browserId]);
}

// El perfil guarda los navegadores usados en los últimos 60 días, y como
// mucho 15: una ventana privada o borrar los datos del sitio dejan uno nuevo.
export const BROWSER_KEEP_DAYS = 60;
export const MAX_BROWSERS = 15;

// Los navegadores guardados que se borran en la visita desde `keepId`: los
// que llevan más de `BROWSER_KEEP_DAYS` días sin usarse y, de los demás, los
// más antiguos que no caben junto a `keepId`.
export function staleBrowserIds(browsers, keepId, now = new Date()) {
  const span = BROWSER_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const others = Object.entries(browsers || {})
    .filter(([id]) => id !== keepId)
    .map(([id, b]) => ({ id, ms: millisOf(b?.lastSeenAt) }))
    .sort((a, b) => b.ms - a.ms);
  return others.filter((b, i) => !b.ms || now.getTime() - b.ms > span || i >= MAX_BROWSERS - 1).map((b) => b.id);
}

// Por qué no se puede cerrar la sesión de la cuenta en todos los teléfonos, o
// null. `activeDevice: null` es que ya está cerrada.
export function closeSessionsBlock(profile) {
  return profile?.activeDevice === null ? "La sesión ya está cerrada en todos los teléfonos." : null;
}

// Primero la cuenta propia, después los admins, los usuarios activos y las
// suspendidas; dentro de cada grupo, por correo.
export function sortProfiles(profiles, myUid) {
  const rank = (p) => {
    if (p.id === myUid) return 0;
    if (p.disabled === true) return 3;
    return isAdminRole(p.role) ? 1 : 2;
  };
  const key = (p) => String(p.email || p.id).toLowerCase();
  return [...profiles].sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)));
}

// Cumpleaños del perfil: "MM-DD", sin año. Vacío = sin cumpleaños.
export const MONTH_NAMES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// Días de cada mes, con 29 en febrero: el cumpleaños no tiene año.
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonthOf(month) {
  return MONTH_DAYS[month - 1] || 31;
}

export function birthdayParts(birthday) {
  const m = /^(\d{2})-(\d{2})$/.exec(String(birthday || ""));
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonthOf(month)) return null;
  return { day, month };
}

export function isValidBirthday(birthday) {
  return birthdayParts(birthday) !== null;
}

// "MM-DD" de un día y un mes, o "" si no forman una fecha.
export function birthdayOf(day, month) {
  const value = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isValidBirthday(value) ? value : "";
}

// "12 de marzo", o "" sin cumpleaños.
export function birthdayLabel(birthday) {
  const parts = birthdayParts(birthday);
  return parts ? `${parts.day} de ${MONTH_NAMES[parts.month - 1]}` : "";
}

// Si `isoDate` (YYYY-MM-DD) es el cumpleaños. El 29 de febrero se celebra el
// 28 en los años que no son bisiestos.
export function isBirthdayOn(birthday, isoDate) {
  const parts = birthdayParts(birthday);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ""));
  if (!parts || !m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const target = parts.month === 2 && parts.day === 29 && !leap ? { month: 2, day: 28 } : parts;
  return target.month === month && target.day === day;
}
