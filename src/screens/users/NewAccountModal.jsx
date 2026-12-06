import { useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { hasChanges } from "../../utils/formChanges";
import { enqueueFunctionJob, waitForFunctionJob } from "../../services/functionJobsService";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { ROLE_OPTIONS, isAdminRole, parseNewAccount, passwordProblem } from "../../utils/userAccounts";
import { attempt } from "../../utils/attempt";
import { errorText } from "../../utils/errorText";
import PasswordField, { PasswordChoice } from "./PasswordField";

const ADMIN_EMAIL_ONLY = "Una cuenta admin elige su contraseña con el correo.";

// Crea la cuenta con el job `createUser` y le deja contraseña: el correo para
// que la elija, una que asigna el admin (una cuenta que no es admin) o
// ninguna por ahora. Un correo que ya tiene cuenta pasa por una confirmación,
// y esa cuenta conserva su contraseña.
export function NewAccountModal({ onClose, onCreated }) {
  const { user, sendPasswordReset } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ email: "", alias: "", role: "user", passwordMode: "email", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existingEmail, setExistingEmail] = useState(null);

  const assign = form.passwordMode === "assign";

  // Una cuenta admin no se crea con contraseña asignada: al elegir ese rol, la
  // opción vuelve al correo.
  const edit = (field, value) => {
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (field === "role" && isAdminRole(value) && f.passwordMode === "assign") next.passwordMode = "email";
      return next;
    });
    setError("");
    if (field !== "password") setExistingEmail(null);
  };

  const submit = async (useExisting = false) => {
    const parsed = parseNewAccount(form);
    const problem = parsed.error || (assign ? passwordProblem(form.password) : null);
    if (problem) {
      setError(problem);
      return;
    }
    const { email } = parsed.value;
    setBusy(true);
    setError("");
    const params = {
      ...parsed.value,
      ...(useExisting ? { useExisting: true } : {}),
      ...(assign ? { password: form.password } : {}),
    };
    const { value: outcome, error: err } = await attempt(async () => {
      const ref = await enqueueFunctionJob("createUser", params, user);
      return waitForFunctionJob(ref);
    });
    if (err) {
      setError(
        err?.code === "permission-denied"
          ? "Las reglas de Firestore no dejan crear el job: solo un admin puede crear cuentas."
          : errorText(err),
      );
    } else if (outcome.status === "done") {
      let resetSent = false;
      if (form.passwordMode === "email") {
        const { error: resetErr } = await attempt(() => sendPasswordReset(email));
        if (resetErr) toast.warning(`No se pudo enviar el correo a ${email}. Puedes enviarlo con "Contraseña".`);
        else resetSent = true;
      }
      const existing = outcome.result?.existingAccount === true;
      const what = existing ? `${email} ya tiene acceso a TeRRa` : `Cuenta creada para ${email}`;
      let detail = "";
      if (resetSent) detail = " Le llegó un correo para elegir su contraseña.";
      else if (assign && existing) detail = ' Conserva su contraseña; puedes asignarle otra con "Contraseña".';
      else if (assign) detail = " Entra con la contraseña que asignaste.";
      toast.success(`${what}.${detail}`);
      onCreated({ id: outcome.result?.uid, ...parsed.value });
    } else if (outcome.errorCode === "account-exists") {
      setExistingEmail(email);
    } else {
      setError(
        outcome.status === "timeout"
          ? "El backend no respondió a los 45 s. Revisa que las Functions estén desplegadas."
          : outcome.error || "No se pudo crear la cuenta.",
      );
    }
    setBusy(false);
  };

  const confirmButton = existingEmail ? (
    <button
      type="button"
      onClick={() => submit(true)}
      disabled={busy}
      className="rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
    >
      {busy ? "Dando acceso…" : "Darle acceso"}
    </button>
  ) : (
    <button
      type="button"
      onClick={() => submit(false)}
      disabled={busy}
      className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
    >
      {busy ? "Creando…" : "Crear cuenta"}
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      dirty={!busy && hasChanges({ role: "user", passwordMode: "email" }, form)}
      title="Nueva cuenta"
      footer={
        <>
          <ModalCloseButton
            disabled={busy}
            className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-60"
          >
            Cancelar
          </ModalCloseButton>
          {confirmButton}
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--color-muted)]">Correo</span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => edit("email", e.target.value)}
            disabled={busy}
            autoFocus
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--color-muted)]">Alias (opcional)</span>
          <input
            type="text"
            value={form.alias}
            onChange={(e) => edit("alias", e.target.value)}
            disabled={busy}
            maxLength={40}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]"
          />
          <span className="mt-1 block text-[11px] text-[var(--color-muted)]">
            El nombre con que firma lo que carga a mano. La persona lo puede cambiar en Mi perfil.
          </span>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-[var(--color-muted)]">Rol</span>
          <select
            value={form.role}
            onChange={(e) => edit("role", e.target.value)}
            disabled={busy}
            className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm"
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value} className="bg-[var(--color-surface)] text-[var(--color-text)]">
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs text-[var(--color-muted)]">Contraseña</legend>
          <PasswordChoice
            checked={form.passwordMode === "email"}
            onSelect={() => edit("passwordMode", "email")}
            disabled={busy}
            title="Enviarle el correo para elegir su contraseña"
          >
            Le llega al correo de la cuenta.
          </PasswordChoice>
          <PasswordChoice
            checked={assign}
            onSelect={() => edit("passwordMode", "assign")}
            disabled={busy}
            block={isAdminRole(form.role) ? ADMIN_EMAIL_ONLY : null}
            title="Asignarle una contraseña"
          >
            Para una cuenta sin correo real, como la de una supervisora: tú se la entregas.
          </PasswordChoice>
          <PasswordChoice
            checked={form.passwordMode === "later"}
            onSelect={() => edit("passwordMode", "later")}
            disabled={busy}
            title="Ninguna por ahora"
          >
            Queda con una contraseña al azar que nadie conoce; después se elige con "Contraseña".
          </PasswordChoice>
        </fieldset>
        {assign && <PasswordField value={form.password} onChange={(v) => edit("password", v)} disabled={busy} />}

        {existingEmail && (
          <div className="rounded-md border border-[var(--color-danger)] bg-[var(--color-danger-soft)] px-3 py-2 text-xs">
            <strong>{existingEmail}</strong> ya tiene una cuenta en Authentication (por ejemplo, de la app
            Calendario). ¿Darle acceso a TeRRa? Hazlo solo si sabes de quién es: quien conozca su contraseña va a
            poder entrar.{assign ? " Conserva su contraseña: la que escribiste no se usa." : ""}
          </div>
        )}
        {busy && <p className="text-xs text-[var(--color-muted)]">Esperando al backend…</p>}
        {error && (
          <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-xs text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    </Modal>
  );
}
