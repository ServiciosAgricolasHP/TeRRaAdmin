import { describe, it, expect } from "vitest";
import { tripsService, paymentsService } from "../../src/services/transportsService";
import {
  carrierPayrollsService,
  createCarrierPayroll,
  payBankRows,
  payChequeRow,
  revertCarrierPayrollRow,
} from "../../src/services/carrierPayrollsService";
import { set, get } from "./helpers/seed";

const RIOS = "carrier-rios";
const NORTE = "carrier-norte";

const BANCO = {
  holderRut: "76987650-3",
  holderName: "Transportes Ríos Ltda.",
  bankCode: "037",
  accountType: 0,
  accountNumber: "61234509",
  email: "pagos@ejemplo.cl",
};

async function seedCarriers() {
  await set("carriers", RIOS, { alias: "Ríos", name: "Transportes Ríos Ltda.", type: "contracted", deleted: false });
  await set("carriers", NORTE, { alias: "Furgón Norte", name: "Norte Ltda.", type: "contracted", deleted: false });
}

const nuevaVuelta = (carrierId, over = {}) =>
  tripsService.create({
    carrierId,
    vehicleAlias: "Camión 1",
    cycleId: "ciclo-1",
    faenaId: "faena-1",
    subfaenaId: "sub-1",
    date: "2026-11-05",
    kind: "regular",
    qty: 1,
    rate: 1_000_000,
    status: "pending",
    ...over,
  });

// Dos resúmenes del mismo transportista: el más antiguo de $2.000.000 y el
// siguiente de $3.000.000, cada uno con su vuelta.
async function seedDosResumenes() {
  const a = await nuevaVuelta(RIOS, { date: "2026-11-05", rate: 2_000_000 });
  const b = await nuevaVuelta(RIOS, { date: "2026-12-05", rate: 3_000_000 });
  const viejo = await paymentsService.createSummary({
    carrierId: RIOS,
    periodFrom: "2026-11-01",
    periodTo: "2026-11-30",
    tripIds: [a.id],
    total: 2_000_000,
  });
  const nuevo = await paymentsService.createSummary({
    carrierId: RIOS,
    periodFrom: "2026-12-01",
    periodTo: "2026-12-31",
    tripIds: [b.id],
    total: 3_000_000,
  });
  return { viejo, nuevo, vueltaVieja: a, vueltaNueva: b };
}

const abonosDe = async (id) => (await get("transportPayments", id)).abonos || [];

const filaDe = (payroll, carrierId) => payroll.items.find((it) => it.carrierId === carrierId);

describe("pagar una nómina de transporte", () => {
  it("el pago cierra los resúmenes que cubre entero y abona en el primero que no alcanza", async () => {
    await seedCarriers();
    const { viejo, nuevo, vueltaVieja, vueltaNueva } = await seedDosResumenes();

    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 4_000_000 }],
    });
    await payBankRows(nomina.id);

    // El de $2.000.000 queda pagado con su abono; al de $3.000.000 le entran
    // $2.000.000 y le quedan debiendo $1.000.000.
    const cerrado = await get("transportPayments", viejo.id);
    expect(cerrado.status).toBe("paid");
    expect(cerrado.abonos.map((a) => a.amount)).toEqual([2_000_000]);

    const abierto = await get("transportPayments", nuevo.id);
    expect(abierto.status).toBe("pending");
    expect(abierto.abonos.map((a) => a.amount)).toEqual([2_000_000]);

    // Las vueltas siguen al resumen que las contiene.
    expect((await get("transports", vueltaVieja.id)).status).toBe("paid");
    expect((await get("transports", vueltaNueva.id)).status).toBe("pending");

    const guardada = await carrierPayrollsService.getById(nomina.id);
    expect(guardada.status).toBe("paid");
    expect(guardada.bankPaidAt).toBeTruthy();
    expect(filaDe(guardada, RIOS).applications).toEqual([
      { paymentId: viejo.id, amount: 2_000_000, kind: "settle", abonoId: expect.any(String) },
      { paymentId: nuevo.id, amount: 2_000_000, kind: "abono", abonoId: expect.any(String) },
    ]);
  });

  it("una fila que nombra resúmenes paga solo esos, aunque haya uno más antiguo", async () => {
    await seedCarriers();
    const { viejo, nuevo, vueltaVieja, vueltaNueva } = await seedDosResumenes();

    const nomina = await createCarrierPayroll({
      name: "Pago del resumen nuevo",
      items: [
        {
          carrierId: RIOS,
          carrierName: "Ríos",
          method: "bank",
          bank: BANCO,
          paymentIds: [nuevo.id],
          pending: 3_000_000,
          amount: 3_000_000,
        },
      ],
    });
    await payBankRows(nomina.id);

    // El más antiguo queda intacto: no recibió plata ni se cerró.
    const intacto = await get("transportPayments", viejo.id);
    expect(intacto.status).toBe("pending");
    expect(intacto.abonos || []).toEqual([]);
    expect((await get("transports", vueltaVieja.id)).status).toBe("pending");

    const pagado = await get("transportPayments", nuevo.id);
    expect(pagado.status).toBe("paid");
    expect(pagado.abonos.map((a) => a.amount)).toEqual([3_000_000]);
    expect((await get("transports", vueltaNueva.id)).status).toBe("paid");

    const guardada = await carrierPayrollsService.getById(nomina.id);
    expect(filaDe(guardada, RIOS).applications).toEqual([
      { paymentId: nuevo.id, amount: 3_000_000, kind: "settle", abonoId: expect.any(String) },
    ]);
  });

  it("revertir una fila que nombra resúmenes deshace solo lo suyo", async () => {
    await seedCarriers();
    const { viejo, nuevo } = await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "Pago del resumen nuevo",
      items: [
        {
          carrierId: RIOS,
          carrierName: "Ríos",
          method: "bank",
          bank: BANCO,
          paymentIds: [nuevo.id],
          pending: 3_000_000,
          amount: 1_000_000,
        },
      ],
    });
    await payBankRows(nomina.id);
    expect((await abonosDe(nuevo.id)).map((a) => a.amount)).toEqual([1_000_000]);

    await revertCarrierPayrollRow(nomina.id, RIOS);
    expect(await abonosDe(nuevo.id)).toEqual([]);
    expect(await abonosDe(viejo.id)).toEqual([]);
    expect((await get("transportPayments", nuevo.id)).status).toBe("pending");
  });

  it("revertir una fila reabre lo que cerró y saca sus abonos", async () => {
    await seedCarriers();
    const { viejo, nuevo, vueltaVieja } = await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 4_000_000 }],
    });
    await payBankRows(nomina.id);

    await revertCarrierPayrollRow(nomina.id, RIOS);

    const reabierto = await get("transportPayments", viejo.id);
    expect(reabierto.status).toBe("pending");
    expect(reabierto.abonos).toEqual([]);
    expect(reabierto.paidAt).toBe(null);
    expect((await abonosDe(nuevo.id))).toEqual([]);
    expect((await get("transports", vueltaVieja.id)).status).toBe("pending");

    const guardada = await carrierPayrollsService.getById(nomina.id);
    expect(guardada.status).toBe("pending");
    expect(guardada.bankPaidAt).toBe(null);
    expect(filaDe(guardada, RIOS)).toMatchObject({ paidAt: null, applications: [] });
  });

  it("revertir deja los abonos que se cargaron a mano", async () => {
    await seedCarriers();
    const { viejo } = await seedDosResumenes();
    await paymentsService.addAbono(viejo.id, { amount: 500_000, date: "2026-11-20", notes: "A cuenta" });

    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      // Con el abono a mano, el transportista debe $4.500.000.
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 4_500_000, amount: 1_500_000 }],
    });
    await payBankRows(nomina.id);
    expect((await get("transportPayments", viejo.id)).status).toBe("paid");

    await revertCarrierPayrollRow(nomina.id, RIOS);

    const reabierto = await get("transportPayments", viejo.id);
    expect(reabierto.status).toBe("pending");
    expect(reabierto.abonos.map((a) => a.amount)).toEqual([500_000]);
    expect(reabierto.abonos[0].notes).toBe("A cuenta");
  });

  it("el abono que escribe la nómina queda a su nombre", async () => {
    await seedCarriers();
    const { viejo } = await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 1_000_000 }],
    });
    await payBankRows(nomina.id);

    const [abono] = await abonosDe(viejo.id);
    expect(abono.carrierPayrollId).toBe(nomina.id);
    expect(abono.notes).toBe("Nómina de transporte: Pago de Diciembre");
  });

  it("las transferencias salen primero y el cheque se entrega después", async () => {
    await seedCarriers();
    await seedDosResumenes();
    const vueltaNorte = await nuevaVuelta(NORTE, { rate: 800_000 });
    const resumenNorte = await paymentsService.createSummary({
      carrierId: NORTE,
      periodFrom: "2026-11-01",
      periodTo: "2026-11-30",
      tripIds: [vueltaNorte.id],
      total: 800_000,
    });

    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [
        { carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 5_000_000 },
        { carrierId: NORTE, carrierName: "Furgón Norte", method: "cheque", pending: 800_000, amount: 800_000 },
      ],
    });

    await payBankRows(nomina.id);
    const mitad = await carrierPayrollsService.getById(nomina.id);
    expect(mitad.status).toBe("pending");
    expect(mitad.bankPaidAt).toBeTruthy();
    expect(mitad.paidAt).toBe(null);
    expect(filaDe(mitad, NORTE).paidAt).toBe(null);
    // El cheque no mueve plata hasta que se entrega.
    expect(await abonosDe(resumenNorte.id)).toEqual([]);

    await payChequeRow(nomina.id, NORTE, { bankCode: "012", chequeNumber: "4521", dueDate: "2027-01-15" });

    const completa = await carrierPayrollsService.getById(nomina.id);
    expect(completa.status).toBe("paid");
    expect(completa.paidAt).toBeTruthy();
    expect(filaDe(completa, NORTE).cheque).toEqual({ bankCode: "012", chequeNumber: "4521", dueDate: "2027-01-15" });
    expect((await get("transportPayments", resumenNorte.id)).status).toBe("paid");
  });

  it("no paga de nuevo lo que ya pagó", async () => {
    await seedCarriers();
    await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 1_000_000 }],
    });
    await payBankRows(nomina.id);
    await expect(payBankRows(nomina.id)).rejects.toThrow(/transferencias pendientes/);
  });

  it("no paga una fila cuyo transportista ya no debe tanto", async () => {
    await seedCarriers();
    const { viejo, nuevo } = await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 5_000_000 }],
    });
    // Entre generar y pagar, los resúmenes se pagaron por otro lado.
    await paymentsService.markPaid(viejo.id);
    await paymentsService.markPaid(nuevo.id);

    await expect(payBankRows(nomina.id)).rejects.toThrow(/ya no debe/);
    const guardada = await carrierPayrollsService.getById(nomina.id);
    expect(filaDe(guardada, RIOS).paidAt).toBe(null);
  });

  it("una nómina pagada no se elimina", async () => {
    await seedCarriers();
    await seedDosResumenes();
    const nomina = await createCarrierPayroll({
      name: "Pago de diciembre",
      items: [{ carrierId: RIOS, carrierName: "Ríos", method: "bank", bank: BANCO, pending: 5_000_000, amount: 1_000_000 }],
    });
    await payBankRows(nomina.id);
    const { deleteCarrierPayroll } = await import("../../src/services/carrierPayrollsService");
    await expect(deleteCarrierPayroll(nomina.id)).rejects.toThrow(/revierte el pago/);
  });
});
