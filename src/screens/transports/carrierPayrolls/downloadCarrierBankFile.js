import { getPayrollConfig } from "../../../services/payrollsService";
import { bankFormatOf } from "../../../utils/bankFormats";
import { carrierBankItems } from "../../../utils/carrierBankFile";
import { downloadBankFileXlsx } from "../../../utils/payroll";

// La hoja del banco de una nómina de transporte, en el formato configurado para
// las nóminas (`payrollConfig/main.bankFormat`): es el mismo banco y el mismo
// portal. Se relee en cada descarga, así sigue a un cambio de formato aunque
// alguien lo haya cambiado con la pantalla abierta.
//
// Lanza si no se puede leer el formato: un archivo en un formato que no es el
// vigente se sube igual y el banco lo rechaza, o paga mal.
export async function downloadCarrierBankFile(payroll) {
  const items = carrierBankItems(payroll);
  if (items.length === 0) throw new Error("Esta nómina no tiene transferencias: todo va con cheque.");
  const config = await getPayrollConfig();
  const format = bankFormatOf(config.bankFormat);
  const name = payroll.name || "Nomina de transporte";
  await downloadBankFileXlsx(items, `${name}_${format.fileSuffix}`, format, { payrollName: name });
}
