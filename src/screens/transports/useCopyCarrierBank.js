import { useToast } from "../../contexts/ToastContext";
import { attempt } from "../../utils/attempt";
import { carrierBankText } from "../../utils/carrierBank";

// Copiar la cuenta de un transportista como para pegarla en la transferencia:
// el titular, su RUT, el banco, el tipo de cuenta y el número, con el número
// solo con sus dígitos aunque se haya guardado con guiones. Lo usan su tarjeta
// y su resumen, así que las dos copian lo mismo.
export function useCopyCarrierBank() {
  const toast = useToast();
  return async (carrier) => {
    const text = carrierBankText(carrier?.bank, carrier?.name);
    const { error: err } = await attempt(() => navigator.clipboard.writeText(text));
    if (err) toast.error("No se pudieron copiar los datos bancarios");
    else toast.success(`Datos bancarios de ${carrier?.alias || "el transportista"} copiados`);
  };
}
