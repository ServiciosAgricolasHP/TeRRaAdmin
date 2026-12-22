import { useState } from "react";
import ScreenLoader from "../../components/ScreenLoader";
import { useToast } from "../../contexts/ToastContext";
import { useEmployers } from "../../hooks/useEmployers";
import { usePrincipals } from "../../hooks/usePrincipals";
import { dmyOf } from "../../utils/dates";
import { newestFirst } from "../../utils/syncedList";
import HiringFormModal from "./hiringsTab/HiringFormModal";
import HiringModal from "./hiringsTab/HiringModal";
import StatusChip from "./hiringsTab/StatusChip";
import { useHirings } from "./hiringsTab/useHirings";

// Las contrataciones: un grupo que entra a trabajar con una de nuestras
// empresas para una contraparte. Cada una tiene sus links, que los
// supervisores reenvían para que cada persona llene su ficha de ingreso desde
// el teléfono, y las fichas que llegan, que la oficina revisa y aplica.
export default function HiringsTab() {
  const toast = useToast();
  const { hirings, pendingCount, pendingByHiring, error, refreshing, reload } = useHirings();
  const { employers, nameOf: employerNameOf } = useEmployers();
  const { principals, nameOf: principalNameOf } = usePrincipals();
  const [view, setView] = useState("open");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const all = hirings || [];
  const counts = { open: all.filter((h) => h.status !== "closed").length, closed: all.filter((h) => h.status === "closed").length };
  const rows = newestFirst(all.filter((h) => (view === "closed" ? h.status === "closed" : h.status !== "closed")));
  const opened = all.find((h) => h.id === openId) || null;

  const segBtn = (v, label) => (
    <button
      type="button"
      onClick={() => setView(v)}
      className={`min-h-9 px-3 py-1.5 ${view === v ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]" : "bg-[var(--color-surface)] hover:bg-[var(--color-accent-soft)]"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1 text-sm text-[var(--color-muted)]">
          Cada contratación tiene sus links para que el grupo llene su ficha de ingreso desde el teléfono.
          <button
            type="button"
            onClick={reload}
            disabled={refreshing}
            aria-label="Traer lo que cambió"
            title="Traer las contrataciones y las fichas que llegaron recién."
            className="min-h-8 min-w-8 rounded-md hover:bg-[var(--color-accent-soft)] disabled:opacity-40"
          >
            <span className={refreshing ? "inline-block animate-spin" : "inline-block"}>↻</span>
          </button>
        </p>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="min-h-9 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)]"
        >
          + Contratación
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-[var(--color-border)] text-sm">
          {segBtn("open", `Abiertas (${counts.open})`)}
          {segBtn("closed", `Cerradas (${counts.closed})`)}
        </div>
        {pendingCount > 0 && <StatusChip tone="warning">📥 {pendingCount} ficha{pendingCount === 1 ? "" : "s"} por revisar</StatusChip>}
      </div>

      {error ? (
        <p className="text-sm text-[var(--color-danger)]">{error}</p>
      ) : !hirings ? (
        <ScreenLoader label="Cargando contrataciones…" />
      ) : rows.length === 0 ? (
        <div className="rounded-md border border-dashed border-[var(--color-border)] py-8 text-center text-sm text-[var(--color-muted)]">
          {view === "open" ? 'No hay contrataciones abiertas. Crea una con "+ Contratación".' : "No hay contrataciones cerradas."}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
          {rows.map((h) => {
            const waiting = pendingByHiring[h.id] || 0;
            return (
              <li key={h.id}>
                <button type="button" onClick={() => setOpenId(h.id)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-[var(--color-surface-2)]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {principalNameOf(h.principalId)} <span className="font-normal text-[var(--color-muted)]">· {employerNameOf(h.employerId)}</span>
                    </div>
                    <div className="text-xs text-[var(--color-muted)]">
                      {h.jobTitle} · entrada {dmyOf(h.startDate)}
                      {h.endDate ? ` → ${dmyOf(h.endDate)}` : ""} · {h.expectedCount} persona{h.expectedCount === 1 ? "" : "s"}
                    </div>
                  </div>
                  {waiting > 0 && <StatusChip tone="warning">{waiting} por revisar</StatusChip>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {creating && (
        <HiringFormModal
          hirings={all}
          employers={employers}
          principals={principals}
          onClose={() => setCreating(false)}
          onSaved={(saved) => {
            setCreating(false);
            toast.success("Contratación creada");
            setView("open");
            reload();
            setOpenId(saved.id);
          }}
        />
      )}
      {opened && (
        <HiringModal
          hiring={opened}
          hirings={all}
          employers={employers}
          principals={principals}
          onClose={() => {
            setOpenId(null);
            reload();
          }}
          onChanged={reload}
          onRemoved={() => {
            setOpenId(null);
            toast.success("Contratación eliminada");
            reload();
          }}
        />
      )}
    </div>
  );
}
