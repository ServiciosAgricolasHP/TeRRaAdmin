import { useState } from "react";
import ConfirmDialog from "../../../components/ConfirmDialog";
import {
  ACCOUNT_TYPE_RUT,
  ACCOUNT_TYPES,
  BANKS,
  CASH_BANK_CODE,
  DEFAULT_BANK_CODE,
  bankName,
  cashBankDetails,
  cleanAccountNumber,
  isCashBank,
  rutWithoutDv,
} from "../../../utils/banks";
import { validateAccountNumber } from "../../../utils/payroll";
import { formatRutForDisplay, normalizeRut } from "../../../utils/rutUtils";
import { SEVERITY_ICON } from "../checkSeverity";

const BANK_OPTIONS = BANKS.filter((b) => !isCashBank(b.code));

const ownAccount = (rut) => rutWithoutDv(normalizeRut(rut));

// Con qué parte cada persona: por banco, con Cuenta RUT en BancoEstado a su
// nombre, la cuenta más usada, con su número ya puesto.
function startRow(rut) {
  return { include: true, cash: false, type: ACCOUNT_TYPE_RUT, bankCode: DEFAULT_BANK_CODE, number: ownAccount(rut) };
}

// La cuenta que se guarda. En efectivo no hay cuenta: el número es un relleno,
// el RUT sin dígito verificador. En una Cuenta RUT el banco y el número salen
// del RUT de pago.
function accountOf(a, row) {
  if (row.cash) return { bankCode: CASH_BANK_CODE, number: ownAccount(a.rut) };
  if (row.type === ACCOUNT_TYPE_RUT) return { bankCode: DEFAULT_BANK_CODE, number: ownAccount(a.rut) };
  return { bankCode: row.bankCode, number: cleanAccountNumber(row.number) };
}

const labelOf = (bankCode, type, number) =>
  isCashBank(bankCode)
    ? "efectivo"
    : [bankName(bankCode), ACCOUNT_TYPES.find((t) => t.value === Number(type))?.label, number].filter(Boolean).join(" · ");

const switchBtn = (on) =>
  `min-h-7 rounded px-2.5 py-1 font-medium transition-colors ${
    on ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]" : "text-[var(--color-muted)] hover:bg-[var(--color-accent-soft)]"
  }`;

// Las personas sin cuenta (o con una inválida), cada una con su forma de pago
// (banco o efectivo) y, por banco, su tipo, banco y número, y un botón que
// asigna las marcadas de una vez. `onAssign([{ person, rut, bankDetails }])`
// guarda la forma de pago en la ficha y en la nómina y devuelve si se guardó.
export function AccountAssignList({ alerts, onAssign, busy }) {
  const [rows, setRows] = useState(() => Object.fromEntries(alerts.map((a) => [a.person, startRow(a.rut)])));
  const [confirm, setConfirm] = useState(null);

  const setRow = (person, patch) => setRows((prev) => ({ ...prev, [person]: { ...prev[person], ...patch } }));
  // Deja en efectivo a todas las que están marcadas para asignar.
  const allCash = () =>
    setRows((prev) =>
      Object.fromEntries(
        alerts.map((a) => {
          const row = prev[a.person] || startRow(a.rut);
          return [a.person, row.include ? { ...row, cash: true } : row];
        }),
      ),
    );

  const chosen = alerts
    .map((a) => {
      const row = rows[a.person] || startRow(a.rut);
      const account = accountOf(a, row);
      return { a, row, account, issue: row.cash ? "" : validateAccountNumber(account.number, account.bankCode) };
    })
    .filter((x) => x.row.include);
  const ready = chosen.length > 0 && chosen.every((x) => !x.issue);
  const someBank = chosen.some((x) => !x.row.cash);

  const ask = () => {
    setConfirm(
      chosen.map(({ a, row, account }) => ({
        person: a.person,
        rut: a.rut,
        name: a.name,
        label: labelOf(account.bankCode, row.type, account.number),
        bankDetails: row.cash ? cashBankDetails({ rut: a.rut }) : [normalizeRut(a.rut), account.number, row.type, account.bankCode],
      })),
    );
  };

  const confirmText = (confirm || []).map((c) => `• ${c.name || formatRutForDisplay(c.rut)}: ${c.label}`).join("\n");

  return (
    <div className="space-y-2">
      {someBank && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={allCash}
            disabled={busy}
            title="Dejar en efectivo a todas las marcadas para asignar"
            className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-2)] px-2.5 py-1 text-xs hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
          >
            💵 Todas en efectivo
          </button>
        </div>
      )}
      <ul className="divide-y divide-[var(--color-border)]">
        {alerts.map((a) => {
          const row = rows[a.person] || startRow(a.rut);
          const account = accountOf(a, row);
          const issue = row.cash ? "" : validateAccountNumber(account.number, account.bankCode);
          return (
            <li key={a.key} className="space-y-2 py-2">
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <span aria-hidden="true">{SEVERITY_ICON[a.severity]}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <div className="font-medium">
                    {a.name || "(sin nombre)"} <span className="font-mono text-xs font-normal text-[var(--color-muted)]">{formatRutForDisplay(a.rut)}</span>
                  </div>
                  <div className="text-xs text-[var(--color-muted)]">{a.lines.join(" · ")}</div>
                </div>
                <label className="flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 text-xs">
                  <input type="checkbox" checked={!!row.include} onChange={(e) => setRow(a.person, { include: e.target.checked })} disabled={busy} />
                  Asignar
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2 pl-6">
                <div className="flex gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setRow(a.person, { cash: false })}
                    disabled={busy || !row.include}
                    title="Pago por transferencia"
                    className={switchBtn(!row.cash)}
                  >
                    🏦 Banco
                  </button>
                  <button
                    type="button"
                    onClick={() => setRow(a.person, { cash: true })}
                    disabled={busy || !row.include}
                    title="Pago en efectivo: no va al archivo del banco"
                    className={switchBtn(row.cash)}
                  >
                    💵 Efectivo
                  </button>
                </div>
                <select
                  value={row.type}
                  onChange={(e) => setRow(a.person, { type: Number(e.target.value) })}
                  disabled={busy || !row.include || row.cash}
                  aria-label={`Tipo de cuenta de ${a.name || a.rut}`}
                  className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm outline-none focus:border-[var(--color-accent)] disabled:opacity-60"
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <select
                  value={account.bankCode}
                  onChange={(e) => setRow(a.person, { bankCode: e.target.value })}
                  disabled={busy || !row.include || row.cash || row.type === ACCOUNT_TYPE_RUT}
                  aria-label={`Banco de ${a.name || a.rut}`}
                  className="min-h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-sm outline-none focus:border-[var(--color-accent)] disabled:opacity-60"
                >
                  {BANK_OPTIONS.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  value={row.cash ? "" : account.number}
                  onChange={(e) => setRow(a.person, { number: cleanAccountNumber(e.target.value) })}
                  disabled={busy || !row.include || row.cash || row.type === ACCOUNT_TYPE_RUT}
                  inputMode="numeric"
                  aria-label={`Número de cuenta de ${a.name || a.rut}`}
                  placeholder={row.cash ? "Sin cuenta" : "Número de cuenta"}
                  className="min-h-8 w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 font-mono text-sm outline-none focus:border-[var(--color-accent)] disabled:opacity-60"
                />
                {row.include && issue && <span className="text-xs text-[var(--color-danger)]">{issue}</span>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="text-xs text-[var(--color-muted)]">Se guarda en la ficha de cada persona y en la nómina.</span>
        <button
          type="button"
          onClick={ask}
          disabled={busy || !ready}
          className="min-h-8 rounded-md bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-[var(--color-accent-fg)] hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
        >
          {busy ? "Asignando…" : chosen.length === 1 ? "Asignar forma de pago a 1 persona" : `Asignar forma de pago a ${chosen.length} personas`}
        </button>
      </div>
      <ConfirmDialog
        open={!!confirm}
        title="Asignar forma de pago"
        message={`Se guardará esta forma de pago en la ficha y en la nómina:\n${confirmText}`}
        confirmLabel="Asignar"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const list = confirm;
          setConfirm(null);
          onAssign(list.map(({ person, rut, bankDetails }) => ({ person, rut, bankDetails })));
        }}
      />
    </div>
  );
}
