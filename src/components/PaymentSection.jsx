import TextField from "./TextField";
import FoldSection from "./FoldSection";
import Select from "./Select";
import { normalizeRut } from "../utils/rutUtils";
import {
  BANKS,
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_RUT,
  DEFAULT_BANK_CODE,
  CASH_BANK_CODE,
  isCashBank,
  bankName,
  accountTypeLabel,
  rutWithoutDv,
  paysToOtherPerson,
  cleanAccountNumber,
} from "../utils/banks";
import { isLeaderAccount, leaderPaymentFields } from "../utils/leaderAccounts";

// La forma de pago de la ficha: banco o efectivo, y la cuenta. Edita `form`
// de la ficha con `setForm`. Se pliega, con la cuenta como resumen, y abre
// desplegada. Con `leaderAccount` (`leaderAccountOf`), "👥 Cuenta del líder"
// pone la cuenta del líder de grupo en un clic.
export default function PaymentSection({ form, setForm, leaderAccount = null }) {
  const accType = Number(form.bd_accountType);
  const isCuentaRutSelected = accType === ACCOUNT_TYPE_RUT;
  const isCash = isCashBank(form.bd_bankCode);
  const payeeIsOther = paysToOtherPerson(form.rut, form.bd_paymentRut);
  const onLeaderAccount = !isCash && isLeaderAccount(form, leaderAccount);
  const summary = isCash
    ? "💵 Efectivo"
    : `🏦 ${bankName(form.bd_bankCode)} · ${accountTypeLabel(accType)} · ${form.bd_accountNumber || "sin número"}`;

  const switchToCash = () => {
    setForm((f) => ({
      ...f,
      // Guarda los datos bancarios previos para volver a ellos con un click.
      bd_prevBankCode: isCashBank(f.bd_bankCode) ? (f.bd_prevBankCode || DEFAULT_BANK_CODE) : f.bd_bankCode,
      bd_prevAccountType: isCashBank(f.bd_bankCode) ? (f.bd_prevAccountType ?? ACCOUNT_TYPE_RUT) : f.bd_accountType,
      bd_prevAccountNumber: isCashBank(f.bd_bankCode) ? (f.bd_prevAccountNumber ?? "") : f.bd_accountNumber,
      bd_bankCode: CASH_BANK_CODE,
    }));
  };

  const switchToBank = () => {
    setForm((f) => ({
      ...f,
      bd_bankCode: f.bd_prevBankCode || DEFAULT_BANK_CODE,
      bd_accountType: f.bd_prevAccountType != null ? Number(f.bd_prevAccountType) : ACCOUNT_TYPE_RUT,
      bd_accountNumber: f.bd_prevAccountNumber || rutWithoutDv(f.bd_paymentRut || f.rut),
    }));
  };

  // Asigna Cuenta RUT de Banco Estado en un click: RUT de pago = RUT del
  // trabajador y número = RUT sin DV. Si estaba en efectivo, vuelve a banco.
  // La cuenta pasa a ser del trabajador, así que se borra el titular.
  const assignCuentaRut = () => {
    setForm((f) => {
      const rut = normalizeRut(f.rut);
      return {
        ...f,
        bd_paymentRut: rut,
        paymentName: "",
        bd_accountNumber: rutWithoutDv(rut),
        bd_accountType: ACCOUNT_TYPE_RUT,
        bd_bankCode: DEFAULT_BANK_CODE,
      };
    });
  };

  // La cuenta del líder, con él (o el titular de su cuenta) como titular.
  const assignLeaderAccount = () => {
    if (!leaderAccount) return;
    setForm((f) => ({ ...f, ...leaderPaymentFields(leaderAccount, normalizeRut(f.rut)) }));
  };

  const onAccountTypeChange = (v) => {
    const t = Number(v);
    setForm((f) => {
      const next = { ...f, bd_accountType: t };
      if (t === ACCOUNT_TYPE_RUT) {
        next.bd_bankCode = DEFAULT_BANK_CODE;
        next.bd_accountNumber = rutWithoutDv(f.bd_paymentRut || form.rut);
      }
      return next;
    });
  };

  const onPaymentRutChange = (v) => {
    setForm((f) => {
      const norm = normalizeRut(v);
      const next = { ...f, bd_paymentRut: norm };
      if (Number(f.bd_accountType) === ACCOUNT_TYPE_RUT) next.bd_accountNumber = rutWithoutDv(norm);
      return next;
    });
  };

  return (
    <FoldSection title="Forma de pago" summary={summary} defaultOpen>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {!isCash && isCuentaRutSelected && (
            <span className="rounded bg-[var(--color-accent-soft)] px-2 py-0.5 text-xs text-[var(--color-accent)]">
              Cuenta RUT (Banco Estado)
            </span>
          )}
          {onLeaderAccount && (
            <span className="rounded bg-[var(--color-accent-soft)] px-2 py-0.5 text-xs text-[var(--color-accent)]">
              👥 Cuenta de {leaderAccount.name}, su líder
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {leaderAccount && !onLeaderAccount && (
            <button
              type="button"
              onClick={assignLeaderAccount}
              className="min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs hover:bg-[var(--color-accent-soft)]"
              title={`Cobrar en la cuenta de ${leaderAccount.name}, líder de ${leaderAccount.group}`}
            >
              👥 Cuenta del líder
            </button>
          )}
          <button
            type="button"
            onClick={assignCuentaRut}
            className="min-h-[32px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs hover:bg-[var(--color-accent-soft)]"
            title="Asignar Cuenta RUT del Banco Estado usando el RUT del trabajador"
          >
            🆔 Asignar Cuenta RUT
          </button>
          <div className="flex gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={switchToBank}
              className={`min-h-[28px] rounded px-3 py-1 font-medium transition-colors ${
                !isCash
                  ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]"
                  : "text-[var(--color-muted)] hover:bg-[var(--color-accent-soft)]"
              }`}
              title="Pago por transferencia"
            >
              🏦 Banco
            </button>
            <button
              type="button"
              onClick={switchToCash}
              className={`min-h-[28px] rounded px-3 py-1 font-medium transition-colors ${
                isCash
                  ? "bg-[var(--color-accent)] text-[var(--color-accent-fg)]"
                  : "text-[var(--color-muted)] hover:bg-[var(--color-accent-soft)]"
              }`}
              title="Pago en efectivo"
            >
              💵 Efectivo
            </button>
          </div>
        </div>
      </div>

      {isCash ? (
        <div className="space-y-3">
          <div className="rounded-md border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-2 text-xs text-[var(--color-accent)]">
            💵 Este trabajador cobra en efectivo. No se envía a la nómina del banco, así que no lleva RUT de pago ni titular.
          </div>
          {(form.bd_prevBankCode || form.bd_prevAccountNumber) && (
            <p className="text-[10px] text-[var(--color-muted)]">
              Datos bancarios guardados (se restauran si vuelves a Banco):
              {form.bd_prevBankCode && ` ${bankName(form.bd_prevBankCode)}`}
              {form.bd_prevAccountNumber && ` · ${form.bd_prevAccountNumber}`}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="RUT de pago"
              required
              value={form.bd_paymentRut}
              onChange={onPaymentRutChange}
              placeholder="Puede diferir del trabajador"
            />
            <TextField
              label="Nombre del titular"
              required={payeeIsOther}
              value={form.paymentName}
              onChange={(v) => setForm((f) => ({ ...f, paymentName: v }))}
              placeholder={payeeIsOther ? "La cuenta es de otra persona" : "Opcional: la cuenta es del trabajador"}
            />
            <Select
              label="Tipo de cuenta"
              required
              value={String(form.bd_accountType)}
              onChange={onAccountTypeChange}
              options={ACCOUNT_TYPES.map((t) => ({ value: String(t.value), label: t.label }))}
              placeholder="Selecciona"
            />
            <TextField
              label="Número de cuenta"
              required
              inputMode="numeric"
              value={form.bd_accountNumber}
              onChange={(v) => setForm((f) => ({ ...f, bd_accountNumber: cleanAccountNumber(v) }))}
            />
            <Select
              label="Banco"
              required
              value={form.bd_bankCode}
              onChange={(v) => setForm((f) => ({ ...f, bd_bankCode: v }))}
              options={BANKS.filter((b) => b.code !== CASH_BANK_CODE).map((b) => ({ value: b.code, label: `${b.code} · ${b.name}` }))}
              placeholder="Selecciona"
            />
          </div>
        </>
      )}
    </FoldSection>
  );
}
