import Select from "../../components/Select";
import TextField from "../../components/TextField";
import { ACCOUNT_TYPE_RUT, ACCOUNT_TYPES, BANKS, CASH_BANK_CODE, cleanAccountNumber, rutWithoutDv } from "../../utils/banks";
import { withCuentaRut } from "../../utils/carrierBank";
import { normalizeRut, validateRut } from "../../utils/rutUtils";

// Los campos de los datos bancarios de un transportista: a quién se le
// transfiere. Los usan su ficha y, a través de `CarrierBankModal`, su tarjeta,
// su resumen y una fila de la nómina de transporte.
//
// El formulario entra y sale como texto (`carrierBankForm`); lo que se guarda
// lo arma `cleanCarrierBank`, y `carrierBankError` dice qué falta.

const BANK_OPTIONS = BANKS.filter((b) => b.code !== CASH_BANK_CODE).map((b) => ({ value: b.code, label: b.name }));
const ACCOUNT_TYPE_OPTIONS = ACCOUNT_TYPES.map((t) => ({ value: String(t.value), label: t.label }));

export function CarrierBankFields({ bank, onChange, nameHint = "", title = "", optional = false }) {
  const setBankField = (field, value) => onChange({ ...bank, [field]: value });
  const cuentaRutNumber =
    bank.accountType === String(ACCOUNT_TYPE_RUT) && validateRut(bank.holderRut) ? rutWithoutDv(normalizeRut(bank.holderRut)) : "";

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {title ? (
          <h3 className="text-sm font-medium">
            {title} {optional && <span className="text-xs font-normal text-[var(--color-muted)]">(opcional)</span>}
          </h3>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => onChange(withCuentaRut(bank))}
          disabled={!validateRut(bank.holderRut)}
          className="min-h-[32px] rounded border border-[var(--color-border)] px-2 py-1 text-xs hover:bg-[var(--color-accent-soft)] disabled:opacity-50"
          title="Cuenta RUT del Banco Estado, con el RUT del titular"
        >
          Cuenta RUT
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label="RUT del titular"
          value={bank.holderRut}
          onChange={(v) => setBankField("holderRut", v)}
          placeholder="12.345.678-9"
        />
        <TextField
          label="Titular"
          value={bank.holderName}
          onChange={(v) => setBankField("holderName", v)}
          placeholder={nameHint || "Nombre del titular"}
        />
        <Select label="Banco" value={bank.bankCode} onChange={(v) => setBankField("bankCode", v)} options={BANK_OPTIONS} />
        <Select
          label="Tipo de cuenta"
          value={bank.accountType}
          onChange={(v) => setBankField("accountType", v)}
          options={ACCOUNT_TYPE_OPTIONS}
        />
        <TextField
          label="N° de cuenta"
          inputMode="numeric"
          value={bank.accountNumber}
          onChange={(v) => setBankField("accountNumber", cleanAccountNumber(v))}
          placeholder={cuentaRutNumber || "Número de cuenta"}
        />
        <TextField
          label="Correo"
          value={bank.email}
          onChange={(v) => setBankField("email", v)}
          placeholder="Para el aviso de la transferencia"
        />
      </div>
    </div>
  );
}
