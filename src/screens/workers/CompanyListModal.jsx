import { useState } from "react";
import Modal from "../../components/Modal";
import { normalizeRut, validateRut, formatRutForDisplay } from "../../utils/rutUtils";
import { errorText } from "../../utils/errorText";
import { attempt } from "../../utils/attempt";

const EMPTY_FORM = { id: null, name: "", rut: "", address: "", commune: "" };

const inputCls =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--color-accent)]";

// Una lista de empresas de los contratos (los empleadores o los mandantes):
// alta, edición y desactivar. Una desactivada no se ofrece para períodos
// nuevos, pero sigue en los que ya tiene. `noun` es el nombre de una, en
// minúscula ("empleador"). Con `withAddress` lleva además la dirección y la
// comuna (los mandantes, que las piden los contratos).
export default function CompanyListModal({ title, noun, placeholder, items, service, withAddress = false, onClose, onChanged }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const name = form.name.trim();
    const rut = form.rut.trim() ? normalizeRut(form.rut) : "";
    if (!name) return setError("Falta el nombre.");
    if (rut && !validateRut(rut)) return setError("RUT inválido.");
    const id = form.id;
    const data = withAddress ? { name, rut, address: form.address.trim(), commune: form.commune.trim() } : { name, rut };
    const write = id ? () => service.update(id, data) : () => service.create({ ...data, enabled: true });
    setBusy(true);
    const { error: err } = await attempt(async () => {
      await write();
      await onChanged();
    });
    if (err) setError(errorText(err, "No se pudo guardar."));
    else {
      setForm(EMPTY_FORM);
      setError("");
    }
    setBusy(false);
  };

  const toggle = async (x) => {
    const enabled = x.enabled === false;
    setBusy(true);
    const { error: err } = await attempt(async () => {
      await service.update(x.id, { enabled });
      await onChanged();
    });
    if (err) setError(errorText(err, "No se pudo guardar."));
    setBusy(false);
  };

  return (
    <Modal open onClose={onClose} busy={busy} title={title} size="md">
      <div className="space-y-4">
        <ul className="divide-y divide-[var(--color-border)] rounded-md border border-[var(--color-border)]">
          {items.length === 0 && <li className="px-3 py-2 text-sm text-[var(--color-muted)]">Todavía no hay {title.toLowerCase()}.</li>}
          {items.map((x) => (
            <li key={x.id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm ${x.enabled === false ? "opacity-60" : ""}`}>
              <span>
                <b>{x.name}</b>
                {x.rut && <span className="text-[var(--color-muted)]"> · {formatRutForDisplay(x.rut)}</span>}
                {x.enabled === false && <span className="text-[var(--color-muted)]"> · desactivado</span>}
                {withAddress && (x.address || x.commune) && (
                  <span className="block text-xs text-[var(--color-muted)]">{[x.address, x.commune].filter(Boolean).join(", ")}</span>
                )}
              </span>
              <span className="flex gap-1">
                <button type="button" disabled={busy} onClick={() => setForm({ id: x.id, name: x.name || "", rut: x.rut || "", address: x.address || "", commune: x.commune || "" })} className="rounded border border-[var(--color-border)] px-2 py-1 text-xs hover:bg-[var(--color-surface-2)]">
                  ✏️ Editar
                </button>
                <button type="button" disabled={busy} onClick={() => toggle(x)} className="rounded border border-[var(--color-border)] px-2 py-1 text-xs hover:bg-[var(--color-surface-2)]">
                  {x.enabled === false ? "Activar" : "Desactivar"}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="rounded-md border border-[var(--color-border)] p-3">
          <div className="mb-2 text-sm font-medium">{form.id ? `Editar ${noun}` : `Nuevo ${noun}`}</div>
          <div className={`grid gap-2 ${withAddress ? "sm:grid-cols-[1fr_10rem]" : "sm:grid-cols-[1fr_10rem_auto]"}`}>
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={placeholder} className={inputCls} />
            <input value={form.rut} onChange={(e) => setForm((f) => ({ ...f, rut: e.target.value }))} placeholder="RUT" className={inputCls} />
            {withAddress && (
              <>
                <input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="Dirección" className={inputCls} />
                <input value={form.commune} onChange={(e) => setForm((f) => ({ ...f, commune: e.target.value }))} placeholder="Comuna" className={inputCls} />
              </>
            )}
            <button type="button" onClick={save} disabled={busy} className={`rounded-md bg-[var(--color-accent)] px-3 py-2 text-sm font-medium text-[var(--color-accent-fg)] disabled:opacity-60 ${withAddress ? "sm:col-span-2 sm:justify-self-end" : ""}`}>
              {form.id ? "Guardar" : "+ Agregar"}
            </button>
          </div>
          {form.id && (
            <button type="button" onClick={() => setForm(EMPTY_FORM)} className="mt-2 text-xs text-[var(--color-muted)] underline">
              Cancelar edición
            </button>
          )}
          {error && <p className="mt-2 text-sm text-[var(--color-danger)]">{error}</p>}
        </div>
      </div>
    </Modal>
  );
}
