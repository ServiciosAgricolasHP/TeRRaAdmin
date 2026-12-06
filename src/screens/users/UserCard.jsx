import { useState } from "react";
import { storedBrowserId } from "../../services/browserVisit";
import { entityLabelEs } from "../../utils/auditLabels";
import { browserKindLabel } from "../../utils/browserInfo";
import {
  birthdayLabel,
  browsersOf,
  closeSessionsBlock,
  devicesOf,
  isAdminRole,
  lastSeenLabel,
  passwordBlock,
  roleChangeBlock,
  roleLabel,
  suspendBlock,
} from "../../utils/userAccounts";
import { attempt } from "../../utils/attempt";

const dateOf = (ts) => (ts?.toDate ? ts.toDate() : null);

const ACTION_VERB = { create: "creó", update: "editó", delete: "eliminó", import: "importó" };
const dateTimeOf = (date) =>
  date.toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

function Badge({ children, tone = "neutral" }) {
  const tones = {
    neutral: "bg-[var(--color-surface-2)] text-[var(--color-muted)]",
    accent: "bg-[var(--color-accent-soft)] text-[var(--color-accent)]",
    danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tones[tone]}`}>{children}</span>;
}

function ActionButton({ children, onClick, disabled = false, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`min-h-[32px] rounded-md border px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "border-[var(--color-danger)] text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
          : "border-[var(--color-border)] hover:bg-[var(--color-accent-soft)]"
      }`}
    >
      {children}
    </button>
  );
}

// `lastChange`: `{ loading, log }` con el último registro de auditoría de la
// cuenta (`log` null si no tiene), o undefined si no se pudo leer.
// `onBrowserName(browser)` abre el nombre de uno de sus navegadores.
export function UserCard({ profile, myUid, lastChange, onAction, onGreetings, onBirthday, onBrowserName }) {
  const [copied, setCopied] = useState(false);
  const isMe = profile.id === myUid;
  const admin = isAdminRole(profile.role);
  const suspended = profile.disabled === true;
  const roleBlock = roleChangeBlock(profile, myUid);
  const suspendBlockReason = suspendBlock(profile, myUid);
  const passwordBlockReason = passwordBlock(profile, myUid);
  const devices = devicesOf(profile);
  const browsers = browsersOf(profile, storedBrowserId());
  const closeBlock = devices.length > 0 ? closeSessionsBlock(profile) : null;
  const reasons = isMe
    ? [passwordBlockReason, closeBlock]
    : [roleBlock, suspendBlockReason, passwordBlockReason, closeBlock];

  const copyUid = async () => {
    await attempt(async () => {
      await navigator.clipboard.writeText(profile.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div
      className={`rounded-lg border bg-[var(--color-surface)] p-3 ${
        suspended ? "border-dashed border-[var(--color-danger)]" : "border-[var(--color-border)]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">
            {profile.alias || profile.email || "Sin correo todavía"}
          </div>
          {profile.alias && profile.email ? (
            <div className="truncate text-xs text-[var(--color-muted)]">{profile.email}</div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {isMe && <Badge>Tú</Badge>}
          <Badge tone={admin ? "accent" : "neutral"}>{roleLabel(profile.role)}</Badge>
          {suspended && <Badge tone="danger">Suspendida</Badge>}
        </div>
      </div>

      <button
        type="button"
        onClick={copyUid}
        title="Copiar UID"
        className="inline-flex min-h-[32px] max-w-full items-center gap-1 break-all text-left font-mono text-[10px] text-[var(--color-muted)] hover:text-[var(--color-accent)]"
      >
        {profile.id}
        <span aria-hidden="true">{copied ? "✓" : "📋"}</span>
      </button>
      <div className="text-xs text-[var(--color-muted)]">
        {/* La cuenta propia está en la app ahora; su visita recién grabada puede
            venir todavía sin la hora del servidor. */}
        Visto por última vez: {isMe ? "ahora" : lastSeenLabel(dateOf(profile.lastSeenAt))}
      </div>
      {lastChange && <LastChangeLine {...lastChange} />}
      {birthdayLabel(profile.birthday) && (
        <div className="text-xs text-[var(--color-muted)]">Cumpleaños: {birthdayLabel(profile.birthday)}</div>
      )}
      {browsers.length > 0 && <BrowserList browsers={browsers} isMe={isMe} onName={onBrowserName} />}
      {devices.length > 0 && <DeviceList devices={devices} />}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {!isMe && (
          <>
            <ActionButton onClick={() => onAction("role")} disabled={!!roleBlock}>
              Rol
            </ActionButton>
            <ActionButton onClick={() => onAction("suspend")} disabled={!!suspendBlockReason} danger={!suspended}>
              {suspended ? "Reactivar" : "Suspender"}
            </ActionButton>
          </>
        )}
        <ActionButton onClick={() => onAction("password")} disabled={!!passwordBlockReason}>
          Contraseña
        </ActionButton>
        <ActionButton onClick={onGreetings}>Saludos</ActionButton>
        <ActionButton onClick={onBirthday}>Cumpleaños</ActionButton>
        {devices.length > 0 && (
          <ActionButton onClick={() => onAction("closeSessions")} disabled={!!closeBlock} danger>
            Cerrar sesiones
          </ActionButton>
        )}
      </div>

      {reasons.filter(Boolean).map((r) => (
        <p key={r} className="mt-2 text-[11px] text-[var(--color-muted)]">
          {r}
        </p>
      ))}
    </div>
  );
}

// Los teléfonos donde la cuenta usó la app de escaneo, del más reciente al más
// antiguo. Más de uno en los últimos días se marca: una cuenta se usa en un
// solo teléfono a la vez.
function DeviceList({ devices }) {
  const recent = devices.filter((d) => d.recent).length;
  return (
    <div className="mt-1 text-xs text-[var(--color-muted)]">
      <div className={recent > 1 ? "font-semibold text-[var(--color-warning)]" : undefined}>
        Teléfonos: {recent} {recent === 1 ? "usado" : "usados"} en los últimos 30 días
      </div>
      <ul className="mt-0.5 space-y-0.5">
        {devices.map((d) => (
          <li key={d.id} className={`flex min-w-0 flex-wrap gap-x-1 ${d.recent ? "" : "opacity-60"}`}>
            <span className="truncate font-medium text-[var(--color-text)]">{d.model}</span>
            {d.appVersion && <span>· v{d.appVersion}</span>}
            <span className="whitespace-nowrap">· {lastSeenLabel(d.lastSeen)}</span>
            {d.active && <Badge tone="accent">En uso</Badge>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const KIND_ICON = { phone: "📱", tablet: "📱", computer: "💻" };

// Los navegadores desde donde la cuenta abrió TeRRa en los últimos 30 días,
// del más reciente al más antiguo; los más antiguos, al tocar "Ver". Usar
// varios a la vez es normal (el computador y el teléfono): no se marca. Uno
// con nombre lo muestra primero; ✏️ lo pone o lo cambia.
function BrowserList({ browsers, isMe, onName }) {
  const [showOld, setShowOld] = useState(false);
  const recent = browsers.filter((b) => b.recent);
  const old = browsers.length - recent.length;
  const shown = showOld ? browsers : recent;
  return (
    <div className="mt-1 text-xs text-[var(--color-muted)]">
      <div>
        Navegadores: {recent.length === 0 ? "ninguno usado" : `${recent.length} ${recent.length === 1 ? "usado" : "usados"}`} en los
        últimos 30 días
      </div>
      <ul className="mt-0.5 space-y-0.5">
        {shown.map((b) => (
          <li
            key={b.id}
            className={`flex min-w-0 flex-wrap items-center gap-x-1 ${b.recent ? "" : "opacity-60"}`}
            title={b.firstSeen ? `Primera vez: ${dateTimeOf(b.firstSeen)}` : undefined}
          >
            <span aria-label={browserKindLabel(b.kind)} title={browserKindLabel(b.kind)}>
              {KIND_ICON[b.kind] || KIND_ICON.computer}
            </span>
            {b.name && <span className="truncate font-semibold text-[var(--color-text)]">{b.name} ·</span>}
            <span className={`truncate ${b.name ? "" : "font-medium text-[var(--color-text)]"}`}>
              {b.label}
              {b.model ? ` (${b.model})` : ""}
            </span>
            {b.installed && <span>· app instalada</span>}
            {b.appVersion && <span className="whitespace-nowrap">· {b.appVersion}</span>}
            <span className="whitespace-nowrap">· {isMe && b.current ? "ahora" : lastSeenLabel(b.lastSeen)}</span>
            {b.current && <Badge tone="accent">Este navegador</Badge>}
            <button
              type="button"
              onClick={() => onName(b)}
              title={b.name ? "Cambiar el nombre de este navegador" : "Ponerle nombre a este navegador"}
              aria-label={b.name ? `Cambiar el nombre de ${b.name}` : `Ponerle nombre a ${b.label}`}
              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded hover:bg-[var(--color-accent-soft)] md:min-h-[22px] md:min-w-[22px]"
            >
              ✏️
            </button>
          </li>
        ))}
      </ul>
      {old > 0 && (
        <button
          type="button"
          onClick={() => setShowOld((v) => !v)}
          className="min-h-[32px] text-left text-[11px] font-medium text-[var(--color-accent)] hover:underline"
        >
          {showOld ? "Ocultar los más antiguos" : `Ver ${old} sin usar en 30 días`}
        </button>
      )}
    </div>
  );
}

// "Último cambio: hace 3 h · Jornada", con la acción y la hora exacta al pasar
// el mouse.
function LastChangeLine({ loading, log }) {
  const when = log ? dateOf(log.timestamp) : null;
  const title = log && when ? `${ACTION_VERB[log.action] || log.action} ${entityLabelEs(log.entity)} el ${dateTimeOf(when)}` : undefined;
  return (
    <div className="text-xs text-[var(--color-muted)]" title={title}>
      Último cambio:{" "}
      {loading ? "…" : log ? `${when ? lastSeenLabel(when) : "recién"} · ${entityLabelEs(log.entity)}` : "Sin registro"}
    </div>
  );
}
