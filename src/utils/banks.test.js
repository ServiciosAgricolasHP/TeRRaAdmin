import { describe, it, expect } from "vitest";
import {
  BANKS,
  ACCOUNT_TYPES,
  CASH_BANK_CODE,
  DEFAULT_BANK_CODE,
  ACCOUNT_TYPE_RUT,
  bankName,
  newWorkerDefaults,
  accountTypeLabel,
  rutWithoutDv,
  cashBankDetails,
  defaultBankDetails,
  isCuentaRut,
  isCashBank,
  paysToOtherPerson,
  lacksPaymentName,
  cleanAccountNumber,
  payableAccountNumber,
  lacksAccount,
  paymentFieldsOf,
  paymentOfForm,
} from "./banks";

describe("lacksPaymentName", () => {
  const other = { rut: "12345678-5", bankDetails: ["11111111-1", "1", 0, "001"] };

  it("falta cuando la cuenta es de otra persona y no tiene nombre", () => {
    expect(lacksPaymentName(other)).toBe(true);
    expect(lacksPaymentName({ ...other, paymentName: "   " })).toBe(true);
  });

  it("no falta si tiene el nombre o si la cuenta es del trabajador", () => {
    expect(lacksPaymentName({ ...other, paymentName: "María Soto" })).toBe(false);
    expect(lacksPaymentName({ rut: "12345678-5", bankDetails: ["12345678-5", "12345678", 3, "012"] })).toBe(false);
  });

  it("en efectivo no falta, aunque traiga el RUT de otra persona", () => {
    expect(lacksPaymentName({ ...other, bankDetails: ["11111111-1", "1", 3, "EFE"] })).toBe(false);
  });

  it("sin el campo `rut`, compara con el id", () => {
    expect(lacksPaymentName({ id: "11111111-1", bankDetails: ["11111111-1"] })).toBe(false);
  });
});

describe("paysToOtherPerson", () => {
  it("es otra persona cuando el RUT de pago no es el del trabajador", () => {
    expect(paysToOtherPerson("12345678-5", "11111111-1")).toBe(true);
  });

  it("no lo es con el mismo RUT, aunque venga con puntos o minúscula", () => {
    expect(paysToOtherPerson("12345678-k", "12.345.678-K")).toBe(false);
  });

  it("sin RUT de pago, la cuenta es la del trabajador", () => {
    expect(paysToOtherPerson("12345678-5", "")).toBe(false);
    expect(paysToOtherPerson("12345678-5", undefined)).toBe(false);
  });
});

describe("isCashBank", () => {
  // Es el único predicado que decide si a alguien se le transfiere o se le
  // entrega la plata en la mano.
  it("reconoce el código de efectivo", () => {
    expect(isCashBank("EFE")).toBe(true);
  });

  it("no distingue mayúsculas", () => {
    expect(isCashBank("efe")).toBe(true);
    expect(isCashBank("Efe")).toBe(true);
  });

  it("cualquier otro banco es transferencia", () => {
    expect(isCashBank("012")).toBe(false);
    expect(isCashBank("001")).toBe(false);
  });

  it("sin dato NO se asume efectivo", () => {
    // Un trabajador sin banco cargado cae del lado de transferencia, donde la
    // nómina lo marca como dato faltante.
    expect(isCashBank("")).toBe(false);
    expect(isCashBank(null)).toBe(false);
    expect(isCashBank(undefined)).toBe(false);
  });

  it("el código de efectivo está en el catálogo de bancos", () => {
    expect(BANKS.some((b) => b.code === CASH_BANK_CODE)).toBe(true);
  });
});

describe("catálogo de bancos", () => {
  it("no hay códigos repetidos", () => {
    const codes = BANKS.map((b) => b.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("bankName resuelve un código conocido", () => {
    expect(bankName(DEFAULT_BANK_CODE)).toBe(
      BANKS.find((b) => b.code === DEFAULT_BANK_CODE).name,
    );
  });

  it("cada código es de tres dígitos, salvo el efectivo", () => {
    const codes = BANKS.map((b) => b.code).filter((c) => c !== CASH_BANK_CODE);
    expect(codes.every((c) => /^\d{3}$/.test(c))).toBe(true);
  });

  it("incluye Coopeuch y Caja Los Andes con sus códigos", () => {
    expect(bankName("672")).toBe("Coopeuch");
    expect(bankName("732")).toBe("Caja Los Andes (Tapp)");
    expect(bankName("730")).toBe("Tenpo");
  });

  it("bankName devuelve el código crudo si no lo conoce", () => {
    expect(bankName("999")).toBe("999");
  });

  it("bankName sin dato devuelve el guión, no vacío", () => {
    expect(bankName("")).toBe("—");
    expect(bankName(null)).toBe("—");
  });

  it("accountTypeLabel acepta el tipo como string o número", () => {
    const rut = ACCOUNT_TYPES.find((t) => t.value === ACCOUNT_TYPE_RUT);
    expect(accountTypeLabel(ACCOUNT_TYPE_RUT)).toBe(rut.label);
    expect(accountTypeLabel(String(ACCOUNT_TYPE_RUT))).toBe(rut.label);
  });

  it("accountTypeLabel con un tipo desconocido no inventa", () => {
    expect(accountTypeLabel(99)).toBe("—");
    expect(accountTypeLabel(undefined)).toBe("—");
  });
});

describe("rutWithoutDv", () => {
  it("saca el dígito verificador", () => {
    expect(rutWithoutDv("12345678-9")).toBe("12345678");
    expect(rutWithoutDv("12345678-K")).toBe("12345678");
  });

  it("un RUT sin guión queda igual", () => {
    expect(rutWithoutDv("12345678")).toBe("12345678");
  });

  it("sin dato devuelve vacío", () => {
    expect(rutWithoutDv("")).toBe("");
    expect(rutWithoutDv(null)).toBe("");
  });
});

describe("defaultBankDetails", () => {
  it("arma una Cuenta RUT del Banco Estado", () => {
    // El orden del array es contrato: [paymentRut, cuenta, tipo, banco].
    expect(defaultBankDetails("12345678-9")).toEqual([
      "12345678-9",
      "12345678",
      ACCOUNT_TYPE_RUT,
      DEFAULT_BANK_CODE,
    ]);
  });

  it("el número de cuenta es el RUT sin dígito verificador", () => {
    const [, cuenta] = defaultBankDetails("9876543-K");
    expect(cuenta).toBe("9876543");
  });

  it("lo que arma pasa el reconocedor de Cuenta RUT", () => {
    expect(isCuentaRut(defaultBankDetails("12345678-9"))).toBe(true);
  });
});

describe("cashBankDetails", () => {
  it("deja el pago a nombre del trabajador y conserva el número y el tipo de la ficha", () => {
    expect(cashBankDetails({ rut: "12345678-9", bankDetails: ["11111111-1", "987654", 0, "016"] })).toEqual(["12345678-9", "987654", 0, CASH_BANK_CODE]);
  });

  it("sin número, el relleno es el RUT sin dígito verificador", () => {
    expect(cashBankDetails({ id: "9876543-K", bankDetails: [] })).toEqual(["9876543-K", "9876543", ACCOUNT_TYPE_RUT, CASH_BANK_CODE]);
    expect(cashBankDetails({ rut: "12.345.678-9" })).toEqual(["12345678-9", "12345678", ACCOUNT_TYPE_RUT, CASH_BANK_CODE]);
  });

  it("lo que arma cuenta como efectivo", () => {
    expect(isCashBank(cashBankDetails({ rut: "12345678-9" })[3])).toBe(true);
  });
});

describe("isCuentaRut", () => {
  it("mira el tipo de cuenta, no el banco", () => {
    expect(isCuentaRut(["1-9", "1", ACCOUNT_TYPE_RUT, "001"])).toBe(true);
  });

  it("acepta el tipo como string", () => {
    expect(isCuentaRut(["1-9", "1", String(ACCOUNT_TYPE_RUT), "012"])).toBe(true);
  });

  it("una cuenta corriente no es Cuenta RUT", () => {
    expect(isCuentaRut(["1-9", "1", 1, "012"])).toBe(false);
  });

  it("sin datos bancarios no revienta", () => {
    expect(isCuentaRut(undefined)).toBe(false);
    expect(isCuentaRut([])).toBe(false);
  });
});

describe("cleanAccountNumber", () => {
  it("deja solo los dígitos y quita los ceros de la izquierda", () => {
    expect(cleanAccountNumber("00-123-45678-09")).toBe("1234567809");
    expect(cleanAccountNumber("Cta. 0012 3456")).toBe("123456");
    expect(cleanAccountNumber("12.345.678")).toBe("12345678");
    expect(cleanAccountNumber(" 1234 5678 ")).toBe("12345678");
  });

  it("conserva los ceros del medio y del final", () => {
    expect(cleanAccountNumber("0102030")).toBe("102030");
  });

  it("acepta números y valores vacíos", () => {
    expect(cleanAccountNumber(987654)).toBe("987654");
    expect(cleanAccountNumber("")).toBe("");
    expect(cleanAccountNumber(null)).toBe("");
    expect(cleanAccountNumber(undefined)).toBe("");
  });

  it("sin dígitos, o solo con ceros, queda vacío", () => {
    expect(cleanAccountNumber("---")).toBe("");
    expect(cleanAccountNumber("0000")).toBe("");
  });
});

describe("payableAccountNumber", () => {
  it("limpia el número de una cuenta de banco", () => {
    expect(payableAccountNumber("00-123-456", "001")).toBe("123456");
  });

  it("en efectivo deja el relleno tal cual", () => {
    expect(payableAccountNumber("EFECTIVO", CASH_BANK_CODE)).toBe("EFECTIVO");
    expect(payableAccountNumber("EFECTIVO", "efe")).toBe("EFECTIVO");
  });
});

describe("lacksAccount", () => {
  it("falta si no tiene banco o número", () => {
    expect(lacksAccount(["1-9", "1234", 0, ""])).toBe(true);
    expect(lacksAccount(["1-9", "", 0, "001"])).toBe(true);
  });

  it("un número sin dígitos, o solo con ceros, cuenta como faltante", () => {
    expect(lacksAccount(["1-9", " - ", 0, "001"])).toBe(true);
    expect(lacksAccount(["1-9", "000", 0, "001"])).toBe(true);
  });

  it("con banco y número no falta, aunque el número traiga guiones", () => {
    expect(lacksAccount(["1-9", "00-123-456", 0, "001"])).toBe(false);
  });

  it("en efectivo no falta", () => {
    expect(lacksAccount(["1-9", "EFECTIVO", 3, CASH_BANK_CODE])).toBe(false);
  });
});

describe("paymentFieldsOf", () => {
  it("arma los campos desde lo guardado", () => {
    expect(paymentFieldsOf(["22222222-2", "123456", 1, "001"], "Carla Inventada", "11111111-1")).toEqual({
      bd_paymentRut: "22222222-2",
      paymentName: "Carla Inventada",
      bd_accountNumber: "123456",
      bd_accountType: 1,
      bd_bankCode: "001",
    });
  });

  it("sin cuenta, parte de la Cuenta RUT del trabajador", () => {
    expect(paymentFieldsOf(null, undefined, "11111111-1")).toEqual({
      bd_paymentRut: "11111111-1",
      paymentName: "",
      bd_accountNumber: "11111111",
      bd_accountType: ACCOUNT_TYPE_RUT,
      bd_bankCode: DEFAULT_BANK_CODE,
    });
  });
});

describe("paymentOfForm", () => {
  const RUT = "11111111-1";
  const fields = (over) => ({ ...paymentFieldsOf(null, "", RUT), ...over });

  it("una Cuenta RUT usa el RUT de pago sin dígito como número y el Banco Estado", () => {
    expect(paymentOfForm(fields({ bd_accountNumber: "999", bd_bankCode: "001" }), RUT)).toEqual({
      bankDetails: [RUT, "11111111", ACCOUNT_TYPE_RUT, DEFAULT_BANK_CODE],
      paymentName: "",
    });
  });

  it("otra cuenta guarda el número limpio y el banco elegido", () => {
    expect(paymentOfForm(fields({ bd_accountType: 1, bd_accountNumber: "00-123-456", bd_bankCode: "037" }), RUT).bankDetails).toEqual([
      RUT,
      "123456",
      1,
      "037",
    ]);
  });

  it("la cuenta de otra persona pide el titular y lo deja como nombre propio", () => {
    const other = fields({ bd_paymentRut: "22.222.222-2", bd_accountType: 1, bd_accountNumber: "123", bd_bankCode: "037" });
    expect(paymentOfForm(other, RUT).error).toMatch(/titular/);
    expect(paymentOfForm({ ...other, paymentName: "carla inventada" }, RUT)).toEqual({
      bankDetails: ["22222222-2", "123", 1, "037"],
      paymentName: "Carla Inventada",
    });
  });

  it("en efectivo va a nombre del trabajador, sin titular", () => {
    const cash = fields({ bd_paymentRut: "22222222-2", paymentName: "Carla Inventada", bd_bankCode: CASH_BANK_CODE });
    expect(paymentOfForm(cash, RUT)).toEqual({ bankDetails: [RUT, "11111111", ACCOUNT_TYPE_RUT, CASH_BANK_CODE], paymentName: "" });
  });

  it("avisa lo que falta", () => {
    expect(paymentOfForm(fields({ bd_paymentRut: "22222222-3" }), RUT).error).toBe("RUT de pago inválido");
    expect(paymentOfForm(fields({ bd_accountType: 1, bd_accountNumber: "--" }), RUT).error).toBe("Número de cuenta requerido");
    expect(paymentOfForm(fields({ bd_accountType: 1, bd_accountNumber: "123", bd_bankCode: "" }), RUT).error).toBe("Selecciona el banco");
  });
});

describe("la ficha nueva de la que solo se sabe el RUT", () => {
  it("una ficha nueva bajo 23 millones es chilena con Cuenta RUT y sobre 30 es extranjera en efectivo", () => {
    expect(newWorkerDefaults("15.555.555-6")).toEqual({
      groupLeader: "CHILENOS",
      bankDetails: ["15555555-6", "15555555", 3, "012"],
    });
    expect(newWorkerDefaults("22999999-2")).toEqual({
      groupLeader: "CHILENOS",
      bankDetails: ["22999999-2", "22999999", 3, "012"],
    });
    // El cero inicial no cambia la persona ni la cuenta.
    expect(newWorkerDefaults("07.337.750-1")).toEqual({
      groupLeader: "CHILENOS",
      bankDetails: ["7337750-1", "7337750", 3, "012"],
    });
    expect(newWorkerDefaults("31111111-6")).toEqual({ groupLeader: "EXTRANJEROS", cash: true });
    expect(newWorkerDefaults("100000001-B")).toEqual({ groupLeader: "EXTRANJEROS", cash: true });
    // Entre 23 y 30 millones, y en los bordes, queda para completar a mano.
    expect(newWorkerDefaults("23000000-2")).toEqual({});
    expect(newWorkerDefaults("25555555-3")).toEqual({});
    expect(newWorkerDefaults("30000000-2")).toEqual({});
    expect(newWorkerDefaults("")).toEqual({});
  });
});
