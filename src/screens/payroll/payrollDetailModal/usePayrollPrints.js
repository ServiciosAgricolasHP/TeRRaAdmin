import { useState } from "react";
import { downloadCashReceiptsPdf, downloadPaymentDetailsPdf, printCashReceipts, printPaymentDetails } from "../printReceipts";
import { attempt } from "../../../utils/attempt";
import { errorText } from "../../../utils/errorText";

// Las impresiones del detalle: comprobantes de efectivo, detalle de pago y el
// detalle de un solo grupo, y los PDF de los dos primeros, con su estado de
// carga.
export function usePayrollPrints({ allGroups, cashGroups, catalogs, cyclesApart, cycleTitleOverrides, detailSummaries, getPayrollData, payroll, rutOf, showGross, subfaenaSummary, toast }) {
  const [printingGroupLeader, setPrintingGroupLeader] = useState(null);

  const [printing, setPrinting] = useState(false);
  const [printingDetail, setPrintingDetail] = useState(false);

  const handlePrint = async () => {
    setPrinting(true);
    const { error: err } = await attempt(async () => printCashReceipts(payroll, cashGroups, cycleTitleOverrides, catalogs, await getPayrollData(), rutOf, allGroups));
    if (err) toast.error(errorText(err, "Error al imprimir"));
    setPrinting(false);
  };

  const handlePrintDetail = async () => {
    setPrintingDetail(true);
    const { error: err } = await attempt(async () => printPaymentDetails(payroll, allGroups, cycleTitleOverrides, detailSummaries, catalogs, subfaenaSummary, await getPayrollData(), rutOf, { cyclesApart, net: !showGross }));
    if (err) toast.error(errorText(err, "Error al imprimir"));
    setPrintingDetail(false);
  };

  // Imprime el detalle de pago de un solo grupo (un líder). `key` distingue
  // banco y efectivo del mismo líder en el estado de carga (ej. CHILENOS puede
  // tener gente en los dos).
  const handlePrintGroupDetail = async (group, key) => {
    const loadingKey = key || group.leader;
    setPrintingGroupLeader(loadingKey);
    const { error: err } = await attempt(async () => printPaymentDetails(payroll, [group], cycleTitleOverrides, [], catalogs, null, await getPayrollData(), rutOf, { cyclesApart, net: !showGross }));
    if (err) toast.error(errorText(err, "Error al imprimir grupo"));
    setPrintingGroupLeader(null);
  };

  // `pdfBusy` dice qué PDF se está armando: "detail" o "cash".
  const [pdfBusy, setPdfBusy] = useState(null);
  const downloadPdf = async (kind, write) => {
    setPdfBusy(kind);
    const { error: err } = await attempt(write);
    if (err) toast.error(errorText(err, "Error al descargar el PDF"));
    setPdfBusy(null);
  };
  const handleDetailPdf = () =>
    downloadPdf("detail", async () => downloadPaymentDetailsPdf(payroll, allGroups, cycleTitleOverrides, detailSummaries, catalogs, subfaenaSummary, await getPayrollData(), rutOf, { cyclesApart, net: !showGross }));
  const handleCashPdf = () =>
    downloadPdf("cash", async () => downloadCashReceiptsPdf(payroll, cashGroups, cycleTitleOverrides, catalogs, await getPayrollData(), rutOf, allGroups));

  // El gato con la barra mientras se arma lo que se imprime o se descarga:
  // con una nómina grande toma su tiempo y la pantalla queda quieta. Los pasos
  // no se pueden medir (el trabajo es una sola pasada), así que la barra late.
  const printStep =
    printing ? "Armando los comprobantes de efectivo..." :
    printingDetail ? "Armando el detalle de pago..." :
    printingGroupLeader ? "Armando el detalle del grupo..." :
    pdfBusy === "detail" ? "Armando el PDF del detalle de pago..." :
    pdfBusy === "cash" ? "Armando el PDF de los comprobantes..." :
    "";
  const printProgress = printStep ? { step: printStep, indeterminate: true } : null;

  return {
    handleCashPdf,
    handleDetailPdf,
    handlePrint,
    handlePrintDetail,
    handlePrintGroupDetail,
    pdfBusy,
    printing,
    printingDetail,
    printingGroupLeader,
    printProgress,
  };
}
