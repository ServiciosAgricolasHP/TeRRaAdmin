import { useEffect, useMemo, useState } from "react";
import Modal from "../../components/Modal";
import { hasChanges } from "../../utils/formChanges";
import TextField from "../../components/TextField";
import Select from "../../components/Select";
import { ensureGroupLeaders, workersService } from "../../services";
import { findWorkerByRut, createTempWorker, createWorker, listWorkers } from "../../services/workersService";
import { formatRutForDisplay, normalizeRut, validateRut, isForeignRut } from "../../utils/rutUtils";
import { useAuth } from "../../contexts/AuthContext";
import {
  BANKS,
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_RUT,
  CASH_BANK_CODE,
  DEFAULT_BANK_CODE,
  rutWithoutDv,
  paysToOtherPerson,
  cleanAccountNumber,
} from "../../utils/banks";
import { toProperName } from "../../utils/nameUtils";
import { matchesSearchQuery } from "../../utils/textSearch";
import { greeting, GREETING_SLOTS } from "../../utils/greetings";
import { attempt } from "../../utils/attempt";
import { useValuesChanged } from "../../hooks/useValuesChanged";
import { realWorkers } from "../../utils/workerMerge";
import { nameSearchOf } from "../../utils/similarity";
import { newWorkerFromSearch } from "../../utils/workerSearch";
import { errorText } from "../../utils/errorText";

const MIN_SEARCH = 3;
const LEADER_LOCAL = "CHILENOS";
const LEADER_FOREIGN = "EXTRANJEROS";

function defaultLeaderForRut(rut) {
  return isForeignRut(rut) ? LEADER_FOREIGN : LEADER_LOCAL;
}

// Deja el líder en la lista de líderes si no está, y no deja usar uno
// deshabilitado.
async function checkLeader(leader) {
  const { disabled } = await ensureGroupLeaders([leader]);
  if (disabled.length) throw new Error(`El grupo ${leader} está deshabilitado en la lista de líderes`);
}

// Las otras fichas con un nombre parecido: elegir la equivocada deja los días
// en la ficha de otra persona.
function LookalikeNote({ others, prefix }) {
  if (!others.length) return null;
  const names = others.slice(0, 2).map((o) => `${o.name} (${formatRutForDisplay(o.rut || o.id)})`);
  const rest = others.length - names.length;
  return (
    <span className="block text-[11px] leading-snug text-[var(--color-warning)]">
      ⚠ {prefix}: {names.join(" y ")}
      {rest > 0 ? ` y ${rest} más` : ""}
    </span>
  );
}

function emptyNewWorker() {
  return {
    rut: "",
    name: "",
    bd_paymentRut: "",
    paymentName: "",
    bd_accountNumber: "",
    bd_accountType: ACCOUNT_TYPE_RUT,
    bd_bankCode: DEFAULT_BANK_CODE,
    leader: "",
  };
}

// El alta con otro RUT: el RUT de pago pasa a ser ese, y el número de una
// Cuenta RUT, el suyo. El líder vuelve al de por defecto para ese RUT, salvo
// que se haya elegido otro (distinto del de por defecto del RUT anterior).
function withRut(w, v) {
  const norm = normalizeRut(v);
  const next = { ...w, rut: v, bd_paymentRut: norm };
  if (Number(w.bd_accountType) === ACCOUNT_TYPE_RUT && String(w.bd_bankCode).toUpperCase() !== CASH_BANK_CODE) {
    next.bd_accountNumber = rutWithoutDv(norm);
  }
  const prevDefault = w.rut ? defaultLeaderForRut(w.rut) : LEADER_LOCAL;
  const userOverridden = w.leader && w.leader !== prevDefault;
  if (!userOverridden) next.leader = defaultLeaderForRut(norm);
  return next;
}

export default function WorkerPickerModal({ open, onClose, onPick, excludeRuts = [], allowTemp = false, title = "Agregar trabajador", availableLeaders = [], excludedLabel = "Ya en la labor" }) {
  const { user } = useAuth();
  // Saludo personalizado en el tag de los trabajadores ya agregados, si el
  // usuario tiene uno cargado en su propio doc. El resto ve el label que pase
  // el caller (default "Ya en la labor"). Ver `utils/greetings.js`.
  const resolvedExcludedLabel = greeting(user, GREETING_SLOTS.workerAlreadyInLabor, excludedLabel);
  const [allWorkers, setAllWorkers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [creatingTemp, setCreatingTemp] = useState(false);
  const [tempName, setTempName] = useState("");
  const [tempLeader, setTempLeader] = useState("");
  const [newWorker, setNewWorker] = useState(emptyNewWorker());
  // Cómo empezó el alta, para avisar si se cierra con cambios.
  const [newBaseline, setNewBaseline] = useState(emptyNewWorker());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Líderes para los formularios de alta y de temporal: los habilitados que
  // pasa el padre más los dos por defecto, así la lista nunca queda vacía. El
  // elegido entra a la lista de líderes si no está (`ensureGroupLeaders`).
  const leaderOptions = useMemo(() => {
    const set = new Set([LEADER_LOCAL, LEADER_FOREIGN, ...availableLeaders.map((l) => String(l || "").toUpperCase())]);
    return [...set].filter(Boolean).sort();
  }, [availableLeaders]);

  // Al abrir, vuelve a la búsqueda vacía.
  if (useValuesChanged([open], { onMount: true }) && open) {
    setSearch("");
    setCreating(false);
    setCreatingTemp(false);
    setTempName("");
    setNewWorker(emptyNewWorker());
    setNewBaseline(emptyNewWorker());
    setError("");
    setTempLeader(LEADER_LOCAL);
    setLoading(true);
  }
  // Carga la lista de trabajadores compartida (`listWorkers`), puesta al día
  // con lo que cambió. Un trabajador creado desde este modal entra a esa copia
  // al crearse y aparece en las búsquedas siguientes.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    listWorkers()
      .then((list) => {
        if (cancelled) return;
        setAllWorkers(realWorkers(list));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open]);

  const excluded = useMemo(() => new Set(excludeRuts.map((r) => normalizeRut(r))), [excludeRuts]);

  const queryRaw = search.trim();
  const queryReady = queryRaw.replace(/[.\s-]/g, "").length >= MIN_SEARCH;

  // Búsqueda sobre la lista cacheada: cada palabra escrita tiene que aparecer
  // en el nombre, en cualquier orden y sin distinguir acentos ("juan perez"
  // encuentra a "Juan Andrés Pérez"). Si la búsqueda es solo dígitos, también
  // busca en el RUT.
  //
  // Los trabajadores de `excluded` (ya en la labor o el ciclo) aparecen igual,
  // deshabilitados y con su tag, para que no se creen de nuevo.
  const filtered = useMemo(() => {
    if (!queryReady) return [];
    const isDigits = /^[\d.\s-]+$/.test(queryRaw);
    const qDigits = queryRaw.replace(/[.\s-]/g, "").toLowerCase();
    const out = [];
    for (const w of allWorkers) {
      const nameMatch = matchesSearchQuery(w.name, queryRaw);
      const rutMatch = isDigits && (String(w.id).toLowerCase().includes(qDigits) || String(w.rut || "").toLowerCase().includes(qDigits));
      if (nameMatch || rutMatch) out.push(w);
      if (out.length >= 50) break;
    }
    return out;
  }, [queryReady, queryRaw, allWorkers]);

  // Las fichas con nombre parecido a cada resultado y al nombre de una ficha
  // nueva, palabra por palabra (`nameSearchOf`).
  const searchName = useMemo(() => nameSearchOf(allWorkers), [allWorkers]);
  const lookalikes = useMemo(
    () => new Map(filtered.map((w) => [w.id, searchName(w.name).map((m) => m.worker).filter((o) => o.id !== w.id)])),
    [filtered, searchName],
  );
  const newName = newWorker.name;
  const newLookalikes = useMemo(() => (creating ? searchName(newName).map((m) => m.worker) : []), [creating, newName, searchName]);

  const accType = Number(newWorker.bd_accountType);
  const isCash = String(newWorker.bd_bankCode).toUpperCase() === CASH_BANK_CODE;
  const isCuentaRutSelected = accType === ACCOUNT_TYPE_RUT && !isCash;
  const payeeIsOther = paysToOtherPerson(newWorker.rut, newWorker.bd_paymentRut);

  const onRutChange = (v) => setNewWorker((w) => withRut(w, v));

  // El alta parte con lo que se buscó, en el RUT o en el nombre. Si ya se
  // había escrito algo en ella, lo conserva.
  const startCreate = () => {
    if (!hasChanges(newBaseline, newWorker)) {
      const draft = newWorkerFromSearch(search);
      const start = draft.rut ? withRut(emptyNewWorker(), draft.rut) : { ...emptyNewWorker(), name: draft.name };
      setNewWorker(start);
      setNewBaseline(start);
    }
    setCreating(true);
  };

  const onPaymentRutChange = (v) => {
    setNewWorker((w) => {
      const norm = normalizeRut(v);
      const next = { ...w, bd_paymentRut: norm };
      if (Number(w.bd_accountType) === ACCOUNT_TYPE_RUT && String(w.bd_bankCode).toUpperCase() !== CASH_BANK_CODE) {
        next.bd_accountNumber = rutWithoutDv(norm);
      }
      return next;
    });
  };

  const onAccountTypeChange = (v) => {
    const t = Number(v);
    setNewWorker((w) => {
      const next = { ...w, bd_accountType: t };
      if (t === ACCOUNT_TYPE_RUT && String(w.bd_bankCode).toUpperCase() !== CASH_BANK_CODE) {
        next.bd_bankCode = DEFAULT_BANK_CODE;
        next.bd_accountNumber = rutWithoutDv(w.bd_paymentRut || normalizeRut(w.rut));
      }
      return next;
    });
  };

  const setQuickCash = () => {
    setNewWorker((w) => ({
      ...w,
      bd_accountType: ACCOUNT_TYPE_RUT,
      bd_bankCode: CASH_BANK_CODE,
      bd_accountNumber: "EFECTIVO",
    }));
  };

  const setQuickCuentaRut = () => {
    setNewWorker((w) => {
      const payRut = w.bd_paymentRut || normalizeRut(w.rut);
      return {
        ...w,
        bd_accountType: ACCOUNT_TYPE_RUT,
        bd_bankCode: DEFAULT_BANK_CODE,
        bd_paymentRut: payRut,
        bd_accountNumber: rutWithoutDv(payRut),
      };
    });
  };

  const submitNew = async (e) => {
    e.preventDefault();
    setError("");
    const rut = normalizeRut(newWorker.rut);
    if (!validateRut(rut)) return setError("RUT inválido");
    if (excluded.has(rut)) return setError("El trabajador ya está en el ciclo");
    if (!newWorker.name.trim()) return setError("Ingresa el nombre");

    // En efectivo no hay cuenta: el pago queda a nombre del trabajador, sin
    // titular.
    const payRut = isCash ? rut : normalizeRut(newWorker.bd_paymentRut || rut);
    if (!validateRut(payRut)) return setError("RUT de pago inválido");
    const paymentName = isCash ? "" : toProperName(newWorker.paymentName);
    if (paysToOtherPerson(rut, payRut) && !paymentName) {
      return setError("El RUT de pago es de otra persona: ingresa el nombre del titular");
    }
    const bankCode = isCash ? CASH_BANK_CODE : (accType === ACCOUNT_TYPE_RUT ? DEFAULT_BANK_CODE : newWorker.bd_bankCode);
    if (!bankCode) return setError("Selecciona el banco");
    const accNumber = isCash
      ? "EFECTIVO"
      : (accType === ACCOUNT_TYPE_RUT ? rutWithoutDv(payRut) : cleanAccountNumber(newWorker.bd_accountNumber));
    if (!accNumber) return setError("Número de cuenta requerido");

    setBusy(true);
    const { error: err } = await attempt(async () => {
      const existing = await findWorkerByRut(rut);
      if (existing) {
        onPick({ id: existing.id, rut: existing.id, name: existing.name, doc: existing });
        return;
      }
      const leaderChoice = String(newWorker.leader || "").trim().toUpperCase() || defaultLeaderForRut(rut);
      await checkLeader(leaderChoice);
      const created = await createWorker({ rut, name: newWorker.name });
      const bankDetails = [payRut, accNumber, accType, bankCode];
      const groupLeader = [leaderChoice];
      const fields = { bankDetails, paymentName, groupLeader, idQr: [] };
      await workersService.update(created.id, fields);
      onPick({ id: created.id, rut: created.id, name: created.name, doc: { ...created, ...fields } });
    });
    if (err) setError(errorText(err));
    setBusy(false);
  };

  const submitTemp = async (e) => {
    e.preventDefault();
    setError("");
    const name = tempName.trim();
    if (!name) return setError("Ingresa el nombre");
    const leader = String(tempLeader || "").trim().toUpperCase() || LEADER_LOCAL;
    setBusy(true);
    const { error: err } = await attempt(async () => {
      await checkLeader(leader);
      const created = await createTempWorker({ name, groupLeader: leader });
      onPick({ id: created.id, rut: created.id, name: created.name, isTemp: true, doc: created });
    });
    setBusy(false);
    if (err) return setError(errorText(err));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      // Lo escrito en el alta de un trabajador o de un temporal se pierde al cerrar.
      dirty={
        !busy &&
        (creatingTemp
          ? hasChanges({ name: "", leader: LEADER_LOCAL }, { name: tempName, leader: tempLeader })
          : creating && hasChanges(newBaseline, newWorker))
      }
      title={title}
      size={creating ? "lg" : "md"}
    >
      {creatingTemp ? (
        <form onSubmit={submitTemp} className="space-y-3">
          <div className="rounded-md border border-[var(--color-warning)] bg-[var(--color-warning-soft)] px-3 py-2 text-xs text-[var(--color-warning)]">
            Trabajador <b>temporal</b>: su ficha queda esperando el RUT y se ignora al pagar nóminas. Cuando el RUT llegue, usa <b>Asignar RUT</b> en su fila.
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Nombre" required autoFocus value={tempName} onChange={setTempName} />
            <Select
              label="Líder del grupo"
              required
              value={tempLeader}
              onChange={setTempLeader}
              options={leaderOptions.map((l) => ({ value: l, label: l }))}
              placeholder="Selecciona"
            />
          </div>
          {error && <div className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</div>}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => { setCreatingTemp(false); setError(""); }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)]"
            >
              Volver
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
            >
              Crear temporal
            </button>
          </div>
        </form>
      ) : !creating ? (
        <div className="space-y-3">
          <TextField label="Buscar por RUT, nombre o apellido" value={search} onChange={setSearch} autoFocus />
          <div className="max-h-72 overflow-y-auto rounded-md border border-[var(--color-border)]">
            {loading && allWorkers.length === 0 ? (
              <div className="p-3 text-sm text-[var(--color-muted)]">Cargando catálogo...</div>
            ) : !queryReady ? (
              <div className="p-3 text-sm text-[var(--color-muted)]">
                Escribe al menos {MIN_SEARCH} caracteres (RUT, nombre o apellido).
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-3 text-sm text-[var(--color-muted)]">Sin coincidencias.</div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {filtered.map((w) => {
                  const isExcluded = excluded.has(w.id);
                  return (
                    <li key={w.id}>
                      <button
                        onClick={() => !isExcluded && onPick({ id: w.id, rut: w.id, name: w.name, doc: w })}
                        disabled={isExcluded}
                        title={isExcluded ? resolvedExcludedLabel : ""}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left ${
                          isExcluded
                            ? "cursor-not-allowed opacity-60"
                            : "hover:bg-[var(--color-accent-soft)]"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="text-sm font-medium">{w.name}</span>
                            {isExcluded && (
                              <span className="rounded-full bg-[var(--color-success-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-success)]">
                                ✓ {resolvedExcludedLabel}
                              </span>
                            )}
                          </span>
                          <LookalikeNote others={lookalikes.get(w.id) || []} prefix="Nombre parecido" />
                        </span>
                        <span className="text-xs text-[var(--color-muted)] whitespace-nowrap">{formatRutForDisplay(w.rut || w.id)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              onClick={startCreate}
              className="rounded-md border border-dashed border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)]"
            >
              + Crear nuevo trabajador
            </button>
            {allowTemp && (
              <button
                onClick={() => { setCreatingTemp(true); setTempName(""); setError(""); }}
                className="rounded-md border border-dashed border-[var(--color-warning)] px-3 py-2 text-sm text-[var(--color-warning)] hover:bg-[var(--color-warning-soft)]"
                title="Crear un trabajador solo para este ciclo, sin RUT, mientras llega la información"
              >
                + Crear trabajador temporal
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={submitNew} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <TextField
                label="RUT"
                required
                autoFocus
                placeholder="12345678-K o 12345678-B"
                value={newWorker.rut}
                onChange={onRutChange}
              />
            </div>
            <div>
              <TextField
                label="Nombre"
                required
                value={newWorker.name}
                onChange={(v) => setNewWorker((w) => ({ ...w, name: v }))}
              />
              <LookalikeNote others={newLookalikes} prefix="Ya hay una ficha con nombre parecido" />
            </div>
            <Select
              label="Líder del grupo"
              required
              value={newWorker.leader || (newWorker.rut ? defaultLeaderForRut(newWorker.rut) : LEADER_LOCAL)}
              onChange={(v) => setNewWorker((w) => ({ ...w, leader: String(v || "").toUpperCase() }))}
              options={leaderOptions.map((l) => ({ value: l, label: l }))}
              placeholder="Selecciona"
            />
          </div>

          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-2)] p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">Datos bancarios</h3>
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={setQuickCash}
                  className={`rounded-md border px-2 py-1 text-xs ${isCash ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]" : "border-[var(--color-border)] hover:bg-[var(--color-accent-soft)]"}`}
                >
                  💵 Efectivo
                </button>
                <button
                  type="button"
                  onClick={setQuickCuentaRut}
                  className={`rounded-md border px-2 py-1 text-xs ${isCuentaRutSelected ? "border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]" : "border-[var(--color-border)] hover:bg-[var(--color-accent-soft)]"}`}
                >
                  🏦 Cuenta RUT
                </button>
              </div>
            </div>

            {isCash ? (
              <p className="text-xs text-[var(--color-muted)]">
                💵 Cobra en efectivo: no se envía a la nómina del banco, así que no lleva RUT de pago, titular ni cuenta. Para pagarle por banco, 🏦 Cuenta RUT.
              </p>
            ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label="RUT de pago"
                required
                value={newWorker.bd_paymentRut}
                onChange={onPaymentRutChange}
                placeholder="Puede diferir del trabajador"
              />
              <TextField
                label="Nombre del titular"
                required={payeeIsOther}
                value={newWorker.paymentName}
                onChange={(v) => setNewWorker((w) => ({ ...w, paymentName: v }))}
                placeholder={payeeIsOther ? "La cuenta es de otra persona" : "Opcional: la cuenta es del trabajador"}
              />
              <Select
                label="Tipo de cuenta"
                required
                value={String(newWorker.bd_accountType)}
                onChange={onAccountTypeChange}
                options={ACCOUNT_TYPES.map((t) => ({ value: String(t.value), label: t.label }))}
                placeholder="Selecciona"
              />
              <TextField
                label="Número de cuenta"
                required
                inputMode="numeric"
                value={newWorker.bd_accountNumber}
                onChange={(v) => setNewWorker((w) => ({ ...w, bd_accountNumber: cleanAccountNumber(v) }))}
              />
              <Select
                label="Banco"
                required
                value={newWorker.bd_bankCode}
                onChange={(v) => setNewWorker((w) => ({ ...w, bd_bankCode: v }))}
                options={BANKS.map((b) => ({ value: b.code, label: `${b.code} · ${b.name}` }))}
                placeholder="Selecciona"
              />
            </div>
            )}
          </div>

          {error && <div className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">{error}</div>}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCreating(false)}
              disabled={busy}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--color-accent-soft)] disabled:opacity-60"
            >
              Volver
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60"
            >
              {busy ? "..." : "Crear y agregar"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
