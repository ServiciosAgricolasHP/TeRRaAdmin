import { useState } from "react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import Modal, { ModalCloseButton } from "../../../components/Modal";
import { useToast } from "../../../contexts/ToastContext";
import { removeHiring, updateHiring } from "../../../services/hiringsService";
import { listWorkers } from "../../../services/workersService";
import { attempt } from "../../../utils/attempt";
import { dmyOf, localIsoDate } from "../../../utils/dates";
import { errorText } from "../../../utils/errorText";
import { dataRow, principalGaps, workerGaps } from "../../../utils/hiringDataSheet";
import { HIRING_STATUSES, formCounts, hiringRemovalMessage } from "../../../utils/hirings";
import { formatRutForDisplay } from "../../../utils/rutUtils";
import { workerByRutResolver } from "../../../utils/workerRut";
import HiringFormModal from "./HiringFormModal";
import HiringForms from "./hiringModal/HiringForms";
import HiringLinks from "./hiringModal/HiringLinks";
import { useHiring } from "./hiringModal/useHiring";
import StatusChip from "./StatusChip";
import { writeHiringDataXlsx } from "./writeHiringDataXlsx";

const btnCls =
  "min-h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-50";

const MAX_LISTED = 8;

// Los trabajadores de las fichas aplicadas, con sus datos al día y por nombre.
async function appliedWorkers(forms) {
  const workers = await listWorkers({ fresh: true });
  const byId = new Map(workers.map((w) => [w.id, w]));
  const byRut = workerByRutResolver(workers);
  const seen = new Map();
  for (const f of forms) {
    if (f.status !== "applied") continue;
    const w = byId.get(f.workerId) || byRut(f.rut);
    if (w && !seen.has(w.id)) seen.set(w.id, w);
  }
  return [...seen.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
}

// Lo que falta antes de bajar la hoja, en palabras.
function gapsMessage(principal, missing) {
  const lines = [];
  const pGaps = principalGaps(principal);
  if (pGaps.length) lines.push(`A ${principal?.name || "la contraparte"} le falta ${pGaps.join(", ")} (📄 Contratos → ⚙ Mandantes).`);
  if (missing.length) {
    lines.push(`A ${missing.length} persona${missing.length === 1 ? "" : "s"} le${missing.length === 1 ? "" : "s"} falta algo en su ficha:`);
    for (const { worker, gaps } of missing.slice(0, MAX_LISTED)) lines.push(`• ${worker.name}: ${gaps.join(", ")}`);
    if (missing.length > MAX_LISTED) lines.push(`• y ${missing.length - MAX_LISTED} más`);
  }
  lines.push("Esas celdas quedan vacías en el contrato.");
  return lines.join("\n");
}

// Una contratación: sus datos, sus links y las fichas que llegaron. Desde
// aquí se corrige, se cierra (sus links dejan de recibir fichas) o se vuelve a
// abrir, y se baja la hoja `Datos` de las fichas aplicadas para el generador
// de contratos. Sin fichas aplicadas se elimina, con sus links y sus fichas.
export default function HiringModal({ hiring, hirings, employers, principals, onClose, onChanged, onRemoved }) {
  const toast = useToast();
  const data = useHiring(hiring.id);
  const today = localIsoDate();
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState("");
  const [exportCheck, setExportCheck] = useState(null);
  const [busy, setBusy] = useState(false);

  const employer = employers.find((x) => x.id === hiring.employerId) || null;
  const principal = principals.find((x) => x.id === hiring.principalId) || null;
  const employerName = employer?.name || "—";
  const principalName = principal?.name || "—";
  const counts = formCounts(data.forms);
  const closed = hiring.status === "closed";
  const fileName = `Datos_${principalName}_${hiring.startDate}.xlsx`.replace(/[^\w.-]+/g, "_");

  const refresh = () => {
    data.reload();
    onChanged();
  };

  const download = async (people) => {
    const { error } = await attempt(() => writeHiringDataXlsx({ rows: people.map((worker) => dataRow({ worker, hiring, principal })), fileName }));
    if (error) toast.error(errorText(error, "No se pudo armar el Excel."));
  };

  const exportSheet = async () => {
    setBusy(true);
    const { value: people, error } = await attempt(() => appliedWorkers(data.forms));
    setBusy(false);
    if (error) return toast.error(errorText(error, "No se pudieron leer los trabajadores."));
    if (!people.length) return toast.warning("No se encontraron las fichas de los trabajadores aplicados.");
    const missing = people.map((worker) => ({ worker, gaps: workerGaps(worker) })).filter((x) => x.gaps.length);
    if (missing.length || principalGaps(principal).length) setExportCheck({ people, message: gapsMessage(principal, missing) });
    else await download(people);
  };

  const act = async () => {
    const action = asking;
    setBusy(true);
    const { error } = await attempt(() =>
      action === "remove" ? removeHiring(hiring) : updateHiring(hiring.id, { status: action === "close" ? "closed" : "open" }),
    );
    setBusy(false);
    setAsking("");
    if (error) return toast.error(errorText(error, action === "remove" ? "No se pudo eliminar la contratación." : "No se pudo guardar."));
    if (action === "remove") return onRemoved();
    toast.success(action === "close" ? "Contratación cerrada" : "Contratación abierta de nuevo");
    onChanged();
  };

  const field = (label, value) => (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="break-words">{value || "—"}</dd>
    </div>
  );

  const asks = {
    close: { title: "Cerrar contratación", message: "Sus links dejan de recibir fichas, también para corregirlas. Las que llegaron siguen aquí.", label: "Cerrar", danger: false },
    reopen: { title: "Volver a abrir", message: "Sus links vuelven a recibir fichas, salvo los revocados o vencidos.", label: "Abrir", danger: false },
    remove: { title: "Eliminar contratación", message: hiringRemovalMessage(data.links.length, data.forms.length), label: "Eliminar", danger: true },
  };
  const ask = asks[asking] || null;

  return (
    <Modal
      open
      onClose={onClose}
      title={`${principalName} · ${employerName}`}
      size="xl"
      section="Contratación"
      footer={
        <ModalCloseButton className="min-h-9 rounded-md border border-[var(--color-border)] px-4 py-2 text-sm hover:bg-[var(--color-surface-2)]">Cerrar</ModalCloseButton>
      }
    >
      <div className="space-y-5">
        <section className="space-y-3">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            {field("Nuestra empresa", employerName)}
            {field("Contraparte", principal ? `${principalName} (${formatRutForDisplay(principal.rut)})` : principalName)}
            {field("Labor", hiring.jobTitle)}
            {field("Tipo de trabajo", hiring.workType)}
            {field("Firma", dmyOf(hiring.signDate))}
            {field("Entrada", dmyOf(hiring.startDate))}
            {field("Término", hiring.endDate ? dmyOf(hiring.endDate) : "Sin término")}
            {field("Personas esperadas", String(hiring.expectedCount ?? ""))}
          </dl>
          {hiring.notes && <p className="text-sm text-[var(--color-muted)]">{hiring.notes}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={closed ? "muted" : "success"}>{HIRING_STATUSES[closed ? "closed" : "open"]}</StatusChip>
            <button type="button" onClick={() => setEditing(true)} className={btnCls}>
              ✎ Corregir
            </button>
            <button
              type="button"
              onClick={exportSheet}
              disabled={busy || counts.applied === 0}
              title={counts.applied === 0 ? "Aplica las fichas primero" : "Una fila por persona, para el generador de contratos"}
              className={btnCls}
            >
              📊 Hoja Datos ({counts.applied})
            </button>
            <button type="button" onClick={() => setAsking(closed ? "reopen" : "close")} disabled={busy} className={btnCls}>
              {closed ? "Volver a abrir" : "Cerrar contratación"}
            </button>
            {!data.loading && !data.error && (
              <button
                type="button"
                onClick={() => setAsking("remove")}
                disabled={busy || counts.applied > 0}
                title={counts.applied > 0 ? "Tiene fichas aplicadas: se puede cerrar, no eliminar" : undefined}
                className={`${btnCls} text-[var(--color-danger)]`}
              >
                Eliminar
              </button>
            )}
          </div>
        </section>

        {data.error ? (
          <p className="text-sm text-[var(--color-danger)]">{data.error}</p>
        ) : data.loading ? (
          <p className="text-sm text-[var(--color-muted)]">Cargando links y fichas…</p>
        ) : (
          <>
            <HiringLinks
              hiring={hiring}
              links={data.links}
              forms={data.forms}
              employerName={employerName}
              principalName={principalName}
              today={today}
              onChanged={refresh}
            />
            <HiringForms
              hiring={hiring}
              forms={data.forms}
              links={data.links}
              workers={data.workers}
              employments={data.employments}
              employerName={employerName}
              principalName={principalName}
              refreshing={data.refreshing}
              onRefresh={refresh}
              onChanged={refresh}
            />
          </>
        )}
      </div>

      {editing && (
        <HiringFormModal
          hiring={hiring}
          hirings={hirings}
          employers={employers}
          principals={principals}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            toast.success("Contratación guardada");
            onChanged();
          }}
        />
      )}
      <ConfirmDialog
        open={!!ask}
        title={ask?.title}
        message={ask?.message}
        confirmLabel={ask?.label}
        danger={ask?.danger}
        busy={busy}
        onConfirm={act}
        onCancel={() => setAsking("")}
      />
      <ConfirmDialog
        open={!!exportCheck}
        title="Falta información"
        message={exportCheck?.message}
        confirmLabel="Bajar igual"
        onConfirm={async () => {
          const people = exportCheck?.people || [];
          setExportCheck(null);
          await download(people);
        }}
        onCancel={() => setExportCheck(null)}
      />
    </Modal>
  );
}
