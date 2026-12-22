import { describe, it, expect } from "vitest";
import {
  buildBchileRows,
  BCHILE_HEADERS,
  BCHILE_DEFAULT_EMAIL,
  rutWithDvNoDash,
  bchileAccountTypeCode,
  cleanText,
} from "./pagoFacilBchile";

// Índices de las columnas del archivo que ingiere el portal del banco.
const RUT = 0;
const NOMBRE = 1;
const CUENTA = 2;
const BANCO = 3;
const MONTO = 4;
const TIPO = 5;
const ID = 6;
const DESCRIPCION = 7;
const MAIL = 8;
const GLOSA_1 = 9;
const GLOSA_2 = 10;

const persona = (over = {}) => ({
  rut: "11111111-1",
  name: "Ana Silva",
  accountNumber: "12345678",
  accountType: 3,
  bankCode: "012",
  amount: 100000,
  ...over,
});

describe("buildBchileRows — forma del archivo", () => {
  it("cada fila tiene tantas columnas como el encabezado", () => {
    const filas = buildBchileRows([persona(), persona({ rut: "2-7", name: "Beto" })]);
    expect(filas).toHaveLength(2);
    for (const f of filas) expect(f).toHaveLength(BCHILE_HEADERS.length);
  });

  it("una nómina vacía no produce filas", () => {
    expect(buildBchileRows([])).toEqual([]);
    expect(buildBchileRows()).toEqual([]);
  });

  it("el monto va como entero redondeado, no como string", () => {
    const [f] = buildBchileRows([persona({ amount: 100000.6 })]);
    expect(f[MONTO]).toBe(100001);
    expect(typeof f[MONTO]).toBe("number");
  });

  it("la cuenta y el código de banco van como texto", () => {
    const [f] = buildBchileRows([persona({ accountNumber: 987654, bankCode: 12 })]);
    expect(f[CUENTA]).toBe("987654");
    expect(f[BANCO]).toBe("12");
  });

  it("la cuenta va solo con sus dígitos, sin ceros a la izquierda", () => {
    // Una nómina armada antes con el número como lo muestra el banco.
    const [f] = buildBchileRows([persona({ accountNumber: "00-123.456 78" })]);
    expect(f[CUENTA]).toBe("12345678");
  });
});

describe("a qué cuenta va la plata", () => {
  it("usa el paymentRut, no el RUT de la persona", () => {
    // El pago puede ir a la cuenta de un familiar; el portal del banco lo
    // valida contra la titularidad de la cuenta, así que manda paymentRut.
    const [f] = buildBchileRows([persona({ rut: "11111111-1", paymentRut: "22222222-2" })]);
    expect(f[RUT]).toBe(rutWithDvNoDash("22222222-2"));
  });

  it("en una cuenta de otra persona, el nombre sigue siendo el del trabajador", () => {
    // Dos trabajadores que cobran en la misma cuenta se distinguen por el nombre.
    const filas = buildBchileRows([
      persona({ name: "Ana Silva", paymentRut: "22222222-2", paymentName: "Pedro Rojas" }),
      persona({ rut: "2-7", name: "Beto Soto", paymentRut: "22222222-2", paymentName: "Pedro Rojas" }),
    ]);
    expect(filas.map((f) => f[RUT])).toEqual([rutWithDvNoDash("22222222-2"), rutWithDvNoDash("22222222-2")]);
    expect(filas.map((f) => f[NOMBRE])).toEqual(["Ana Silva XR", "Beto Soto XR"]);
  });

  it("la cuenta de otra persona lleva el RUT del trabajador y el nombre del titular", () => {
    const [f] = buildBchileRows([persona({ rut: "11.111.111-k", paymentRut: "22.222.222-2", paymentName: "Pedro Rojas Muñoz" })]);
    expect([f[NOMBRE], f[GLOSA_1], f[GLOSA_2]]).toEqual(["Ana Silva XR", "RT(11111111-K)", "Pedro Rojas Munoz"]);
  });

  it("sin el nombre del titular, la cuenta de otra persona igual se marca", () => {
    const [f] = buildBchileRows([persona({ paymentRut: "22222222-2" })]);
    expect([f[NOMBRE], f[GLOSA_1], f[GLOSA_2]]).toEqual(["Ana Silva XR", "RT(11111111-1)", ""]);
  });

  it("la cuenta del trabajador va como Pago propio, sin titular", () => {
    // El RUT de pago escrito con puntos sigue siendo el del trabajador.
    const [f] = buildBchileRows([persona({ paymentRut: "11.111.111-1", paymentName: "Ana Silva" })]);
    expect([f[NOMBRE], f[GLOSA_1], f[GLOSA_2]]).toEqual(["Ana Silva", "Pago propio", ""]);
  });

  it("la descripción del pago es el nombre de la nómina", () => {
    const [f] = buildBchileRows([persona()], { payrollName: "Nómina 1-15 Octubre" });
    expect(f[DESCRIPCION]).toBe("Nomina 1 15 Octubre");
    expect(buildBchileRows([persona()])[0][DESCRIPCION]).toBe("");
  });

  it("cae al RUT de la persona cuando no hay paymentRut", () => {
    const [f] = buildBchileRows([persona({ paymentRut: "" })]);
    expect(f[RUT]).toBe(rutWithDvNoDash("11111111-1"));
  });

  it("el RUT va sin guión y con el dígito verificador pegado", () => {
    const [f] = buildBchileRows([persona({ rut: "12345678-K" })]);
    expect(f[RUT]).toBe("12345678K");
    expect(f[RUT]).not.toContain("-");
  });

  it("el tipo de cuenta se traduce al código del banco", () => {
    const [f] = buildBchileRows([persona({ accountType: 3 })]);
    expect(f[TIPO]).toBe(bchileAccountTypeCode(3));
  });
});

describe("el filtro de cero-neto", () => {
  // Los items en $0 existen para liquidar anticipos (bruto = anticipo), y el
  // banco rechaza el archivo entero si trae una transferencia de $0.
  it("deja afuera a quien cobra cero", () => {
    const filas = buildBchileRows([
      persona({ name: "Ana", amount: 100000 }),
      persona({ name: "Beto", amount: 0 }),
    ]);
    expect(filas).toHaveLength(1);
    expect(filas[0][NOMBRE]).toBe("Ana");
  });

  it("también a los montos que redondean a cero o son negativos", () => {
    const filas = buildBchileRows([
      persona({ name: "Ana", amount: 0.4 }),
      persona({ name: "Beto", amount: -500 }),
      persona({ name: "Caro", amount: null }),
    ]);
    expect(filas).toEqual([]);
  });

  it("los excluidos no consumen correlativo", () => {
    // El filtro corre antes de numerar: el correlativo no queda con huecos.
    const filas = buildBchileRows([
      persona({ name: "Ana", amount: 0 }),
      persona({ name: "Beto", amount: 50000 }),
      persona({ name: "Caro", amount: 30000 }),
    ]);
    expect(filas.map((f) => f[ID])).toEqual(["A001", "A002"]);
  });
});

describe("el orden y el correlativo", () => {
  it("ordena alfabéticamente por nombre", () => {
    const filas = buildBchileRows([
      persona({ name: "Carlos Ruiz" }),
      persona({ name: "Ana Silva" }),
      persona({ name: "Beto Pérez" }),
    ]);
    expect(filas.map((f) => f[NOMBRE])).toEqual(["Ana Silva", "Beto Perez", "Carlos Ruiz"]);
  });

  it("el orden ignora tildes y mayúsculas", () => {
    const filas = buildBchileRows([
      persona({ name: "ZULEMA" }),
      persona({ name: "Ángel" }),
      persona({ name: "ana" }),
    ]);
    expect(filas.map((f) => f[NOMBRE])).toEqual(["ana", "Angel", "ZULEMA"]);
  });

  it("el correlativo arranca en A001 y va con tres dígitos", () => {
    const filas = buildBchileRows([
      persona({ name: "Ana" }),
      persona({ name: "Beto" }),
      persona({ name: "Caro" }),
    ]);
    expect(filas.map((f) => f[ID])).toEqual(["A001", "A002", "A003"]);
  });

  it("el correlativo sigue el orden alfabético, no el de entrada", () => {
    const filas = buildBchileRows([persona({ name: "Zoe" }), persona({ name: "Ana" })]);
    expect(filas[0][NOMBRE]).toBe("Ana");
    expect(filas[0][ID]).toBe("A001");
  });

  it("el correlativo es estable: dos corridas con el mismo set dan lo mismo", () => {
    const gente = [persona({ name: "Caro" }), persona({ name: "Ana" }), persona({ name: "Beto" })];
    const a = buildBchileRows(gente);
    const b = buildBchileRows([...gente].reverse());
    expect(a).toEqual(b);
  });

  it("pasado el 999 el correlativo se desborda en vez de truncarse", () => {
    // El relleno con ceros no trunca: A1000 sigue siendo único.
    const mil = Array.from({ length: 1000 }, (_, i) =>
      persona({ name: `P${String(i).padStart(4, "0")}` }),
    );
    const filas = buildBchileRows(mil);
    expect(filas[999][ID]).toBe("A1000");
    expect(new Set(filas.map((f) => f[ID])).size).toBe(1000);
  });
});

describe("el nombre y el mail", () => {
  it("el nombre va sin tildes, que es lo que acepta el banco", () => {
    const [f] = buildBchileRows([persona({ name: "José Muñoz" })]);
    expect(f[NOMBRE]).toBe(cleanText("José Muñoz"));
    expect(f[NOMBRE]).not.toMatch(/[éó]/);
  });

  it("sin mail se completa con la casilla de remuneraciones", () => {
    // El banco rechaza las filas sin mail.
    const [f] = buildBchileRows([persona({ email: "" })]);
    expect(f[MAIL]).toBe(BCHILE_DEFAULT_EMAIL);
  });

  it("con mail propio respeta el del trabajador", () => {
    const [f] = buildBchileRows([persona({ email: "ana@example.com" })]);
    expect(f[MAIL]).toBe("ana@example.com");
  });
});

describe("rutWithDvNoDash", () => {
  it("pega el dígito verificador y saca puntos", () => {
    expect(rutWithDvNoDash("12.345.678-5")).toBe("123456785");
    expect(rutWithDvNoDash("12345670-K")).toBe("12345670K");
    expect(rutWithDvNoDash("1234567-B")).toBe("1234567B");
  });

  it("limpia igual lo que no tiene forma de RUT", () => {
    expect(rutWithDvNoDash("TEMP-abc")).toBe("TEMPABC");
    expect(rutWithDvNoDash("")).toBe("");
  });
});

describe("bchileAccountTypeCode", () => {
  it("mapea los tipos conocidos", () => {
    expect(bchileAccountTypeCode(0)).toBe("CTD"); // corriente
    expect(bchileAccountTypeCode(1)).toBe("JUV"); // vista
    expect(bchileAccountTypeCode(3)).toBe("JUV"); // cuenta RUT
    expect(bchileAccountTypeCode("0")).toBe("CTD");
  });

  it("cae a JUV en silencio con un tipo desconocido", () => {
    expect(bchileAccountTypeCode(99)).toBe("JUV");
    expect(bchileAccountTypeCode(undefined)).toBe("JUV");
  });
});

describe("cleanText", () => {
  it("saca acentos y deja solo ASCII, que es lo que acepta el banco", () => {
    expect(cleanText("José Muñoz Ñandú")).toBe("Jose Munoz Nandu");
    expect(cleanText("O'Brien-Smith")).toBe("O Brien Smith");
    expect(cleanText("  doble   espacio  ")).toBe("doble espacio");
    expect(cleanText("")).toBe("");
    expect(cleanText(null)).toBe("");
  });
});
