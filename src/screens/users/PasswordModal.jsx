import { useState } from "react";
import Modal, { ModalCloseButton } from "../../components/Modal";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { enqueueFunctionJob, waitForFunctionJob } from "../../services/functionJobsService";
import { attempt } from "../../utils/attempt";
import { isHarvestRole, passwordProblem, passwordResetBlock, passwordSetBlock } from "../../utils/userAccounts";
import PasswordField, { PasswordChoice } from "./PasswordField";
import { errorMessage, nameOf } from "./helpers";

// La contraseña de una cuenta: el correo de Firebase para que la persona elija
// una, o una que asigna el admin con el job `setPassword` (functions/index.js),
// para una cuenta sin correo real, como la de una supervisora. Asignarla
// cierra las sesiones abiertas de la cuenta.
export default function PasswordModal({ profile, onClose }) {
  const { user, sendPasswordReset } = useAuth();
  const toast = useToast();
  const resetBlock = passwordResetBlock(profile);
  const setBlock = passwordSetBlock(profile, user?.uid);
  const [mode, setMode] = useState(() => {
    if (setBlock) return "email";
    return resetBlock || isHarvestRole(profile.role) ? "assign" : "email";
  });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const assign = mode === "assign";

  const editPassword = (value) => {
    setPassword(value);
    setError("");
  };

  const submit = async () => {
    const problem = assign ? passwordProblem(password) : null;
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError("");
    const { value: outcome, error: err } = await attempt(async () => {
      if (!assign) {
        await sendPasswordReset(profile.email);
        return { status: "done" };
      }
      const ref = await enqueueFunctionJob("setPassword", { uid: profile.id, password }, user);
      return waitForFunctionJob(ref);
    });
    setBusy(false);
    if (err) {
      setError(errorMessage(err));
    } else if (outcome.status === "done") {
      toast.success(assign ? `Contraseña asignada a ${nameOf(profile)}` : `Correo enviado a ${profile.email}`);
      onClose();
    } else {
      setError(
        outcome.status === "timeout"
          ? "El backend no respondió a los 45 s. Revisa que las Functions estén desplegadas."
          : outcome.error || "No se pudo asignar la contraseña.",
      );
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={busy}
      dirty={!busy && assign && password !== ""}
      title="Contraseña"
      footer={
        <>
          <ModalCloseButton className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm disabled:opacity-60">
            Cancelar
          </ModalCloseButton>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
          >
            {assign ? (busy ? "Asignando…" : "Asignar contraseña") : busy ? "Enviando…" : "Enviar correo"}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="min-w-0">
          <span className="font-medium">{nameOf(profile)}</span>
          {profile.alias && profile.email ? (
            <span className="block truncate text-xs text-[var(--color-muted)]" title={profile.email}>
              {profile.email}
            </span>
          ) : null}
        </p>
        <PasswordChoice
          checked={!assign}
          onSelect={() => setMode("email")}
          disabled={busy}
          block={resetBlock}
          title="Enviarle un correo para que elija una"
        >
          Le llega a {profile.email}. Si ese correo no es real, no le llega a nadie.
        </PasswordChoice>
        <PasswordChoice
          checked={assign}
          onSelect={() => setMode("assign")}
          disabled={busy}
          block={setBlock}
          title="Asignarle una contraseña"
        >
          Para una cuenta sin correo real, como la de una supervisora: tú se la entregas.
        </PasswordChoice>

        {assign && (
          <>
            <PasswordField value={password} onChange={editPassword} disabled={busy} />
            <p className="text-[11px] text-[var(--color-muted)]">
              Las sesiones abiertas de la cuenta, en TeRRa y en el escáner, se cierran como mucho en una hora, y
              se vuelve a entrar con esta contraseña. Lo que el escáner tenga por subir sube al volver a entrar.
            </p>
          </>
        )}
        {busy && assign && <p className="text-xs text-[var(--color-muted)]">Esperando al backend…</p>}
        {error && (
          <p className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-xs text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    </Modal>
  );
}
