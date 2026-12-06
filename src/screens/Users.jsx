import { useEffect, useMemo, useState } from "react";
import ConfirmDialog from "../components/ConfirmDialog";
import { usersService } from "../services";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { profilesWithBrowser, roleLabel, sortProfiles } from "../utils/userAccounts";
import { saveBrowserName } from "../services/browserNames";
import ScreenLoader from "../components/ScreenLoader";
import BirthdayModal from "./users/BirthdayModal";
import BrowserNameModal from "./users/BrowserNameModal";
import RoleModal from "./users/RoleModal";
import { attempt } from "../utils/attempt";
import { errorMessage, nameOf } from "./users/helpers";
import { useLastChanges } from "./users/useLastChanges";
import { NewAccountModal } from "./users/NewAccountModal";
import { UserCard } from "./users/UserCard";
import { GreetingsModal } from "./users/GreetingsModal";

// Título, botón y texto del diálogo que confirma cada acción.
function confirmCopy({ kind, profile }) {
  const who = nameOf(profile);
  if (kind === "suspend") {
    return profile.disabled === true
      ? {
          title: "Reactivar cuenta",
          label: "Reactivar",
          danger: false,
          message: `${who} vuelve a entrar a TeRRa.`,
        }
      : {
          title: "Suspender cuenta",
          label: "Suspender",
          danger: true,
          message: `${who} deja de ver los datos de TeRRa de inmediato y, al entrar, ve un aviso. Puedes reactivarla cuando quieras.`,
        };
  }
  if (kind === "closeSessions") {
    return {
      title: "Cerrar sesión en todos los teléfonos",
      label: "Cerrar sesiones",
      danger: true,
      message: `${who} deja de pesar en la app de escaneo en todos sus teléfonos apenas tengan señal. Lo que quede por subir sube antes de que se cierre la sesión. Para volver a usarla, se inicia sesión otra vez en un teléfono.`,
    };
  }
  return {
    title: "Restablecer contraseña",
    label: "Enviar correo",
    danger: false,
    message: `Firebase le envía a ${profile.email} un correo para elegir una contraseña nueva.`,
  };
}

export default function Users() {
  const { user, sendPasswordReset } = useAuth();
  const toast = useToast();
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // { kind: "suspend" | "reset" | "closeSessions", profile }
  const [action, setAction] = useState(null);
  const [roleOf, setRoleOf] = useState(null);
  const [busy, setBusy] = useState(false);
  const [greetingsOf, setGreetingsOf] = useState(null);
  const [birthdayOf, setBirthdayOf] = useState(null);
  // El navegador al que se le pone nombre: una fila de `browsersOf`.
  const [namingBrowser, setNamingBrowser] = useState(null);
  const [creating, setCreating] = useState(false);
  const lastChanges = useLastChanges(profiles, reloadKey);

  useEffect(() => {
    let cancelled = false;
    usersService
      .list()
      .then((list) => {
        if (cancelled) return;
        setProfiles(list);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const sorted = useMemo(() => sortProfiles(profiles, user?.uid), [profiles, user?.uid]);

  const patch = (id, changes) =>
    setProfiles((list) => list.map((p) => (p.id === id ? { ...p, ...changes } : p)));

  const runAction = async () => {
    if (!action) return;
    const { kind, profile } = action;
    setBusy(true);
    const { error: err } = await attempt(async () => {
      if (kind === "reset") {
        await sendPasswordReset(profile.email);
        toast.success(`Correo enviado a ${profile.email}`);
      } else if (kind === "closeSessions") {
        await usersService.update(profile.id, { activeDevice: null });
        patch(profile.id, { activeDevice: null });
        toast.success(`${nameOf(profile)}: sesión cerrada en todos los teléfonos`);
      } else {
        const disabled = profile.disabled !== true;
        await usersService.update(profile.id, { disabled });
        patch(profile.id, { disabled });
        toast.success(`${nameOf(profile)}: cuenta ${disabled ? "suspendida" : "reactivada"}`);
      }
      setAction(null);
    });
    if (err) toast.error(errorMessage(err));
    setBusy(false);
  };

  const copy = action ? confirmCopy(action) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Cuentas con acceso a TeRRa: rol, suspensión, contraseña, saludos, cumpleaños, navegadores y teléfonos de la app de escaneo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            className="min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
          >
            {loading ? "Cargando…" : "↻ Recargar"}
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-[32px] rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)]"
          >
            + Nueva cuenta
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</p>
      ) : null}

      {lastChanges.error ? (
        <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-xs text-[var(--color-muted)]">
          {lastChanges.missingIndex ? (
            <>
              Para mostrar el último cambio de cada cuenta falta un índice de Firestore en <code>logs</code>: <code>uid</code>{" "}
              ascendente y <code>timestamp</code> descendente.{" "}
              {lastChanges.indexUrl ? (
                <a href={lastChanges.indexUrl} target="_blank" rel="noreferrer" className="text-[var(--color-accent)] underline">
                  Crear el índice ↗
                </a>
              ) : (
                "El enlace para crearlo está en la consola del navegador."
              )}
            </>
          ) : (
            <>No se pudo leer el último cambio de las cuentas: {errorMessage(lastChanges.error)}</>
          )}
        </p>
      ) : null}

      {loading && profiles.length === 0 ? (
        <ScreenLoader />
      ) : sorted.length === 0 ? (
        error ? null : (
          <div className="rounded-lg border border-dashed border-[var(--color-border)] py-12 text-center text-sm text-[var(--color-muted)]">
            No hay perfiles en <code>users</code>.
          </div>
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((p) => (
            <UserCard
              key={p.id}
              profile={p}
              myUid={user?.uid}
              lastChange={lastChanges.error ? undefined : { loading: lastChanges.loading, log: lastChanges.byUid[p.id] }}
              onAction={(kind) => (kind === "role" ? setRoleOf(p) : setAction({ kind, profile: p }))}
              onGreetings={() => setGreetingsOf(p)}
              onBirthday={() => setBirthdayOf(p)}
              onBrowserName={setNamingBrowser}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!action}
        title={copy?.title}
        message={copy?.message}
        confirmLabel={copy?.label}
        danger={copy?.danger}
        busy={busy}
        onConfirm={runAction}
        onCancel={() => {
          if (!busy) setAction(null);
        }}
      />

      {greetingsOf && (
        <GreetingsModal
          profile={greetingsOf}
          onClose={() => setGreetingsOf(null)}
          onSaved={(greetings) => {
            patch(greetingsOf.id, { greetings });
            setGreetingsOf(null);
          }}
        />
      )}

      {roleOf && (
        <RoleModal
          profile={roleOf}
          name={nameOf(roleOf)}
          onClose={() => setRoleOf(null)}
          onSave={async (role) => {
            const { error: err } = await attempt(async () => {
              await usersService.update(roleOf.id, { role });
              patch(roleOf.id, { role });
              toast.success(`${nameOf(roleOf)} ahora tiene el rol ${roleLabel(role)}`);
              setRoleOf(null);
            });
            if (err) toast.error(errorMessage(err));
          }}
        />
      )}

      {birthdayOf && (
        <BirthdayModal
          profile={birthdayOf}
          name={nameOf(birthdayOf)}
          onClose={() => setBirthdayOf(null)}
          onSave={async (birthday) => {
            const { error: err } = await attempt(async () => {
              await usersService.update(birthdayOf.id, { birthday });
              patch(birthdayOf.id, { birthday });
              toast.success("Cumpleaños guardado");
              setBirthdayOf(null);
            });
            if (err) toast.error(errorMessage(err));
          }}
        />
      )}

      {namingBrowser && (
        <BrowserNameModal
          browser={namingBrowser}
          accounts={profilesWithBrowser(profiles, namingBrowser.id).length}
          onClose={() => setNamingBrowser(null)}
          onSave={async (name) => {
            if (!namingBrowser) return;
            const browserId = namingBrowser.id;
            const { error: err } = await attempt(async () => {
              const saved = await saveBrowserName(profiles, browserId, name);
              setProfiles((list) =>
                list.map((p) =>
                  saved.ids.includes(p.id)
                    ? { ...p, browsers: { ...p.browsers, [browserId]: { ...p.browsers[browserId], name: saved.name } } }
                    : p,
                ),
              );
              toast.success(saved.name ? `Navegador guardado como "${saved.name}"` : "Nombre quitado");
              setNamingBrowser(null);
            });
            if (err) toast.error(errorMessage(err));
          }}
        />
      )}

      {creating && (
        <NewAccountModal
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setProfiles((list) => [...list.filter((p) => p.id !== created.id), created]);
            setCreating(false);
          }}
        />
      )}
    </div>
  );
}
