import { describe, it, expect } from "vitest";
import {
  TOKEN_LENGTH,
  addDays,
  formAgeOn,
  formCounts,
  hiringDraft,
  hiringError,
  hiringPatch,
  hiringRemovalMessage,
  latestHiring,
  linkDraft,
  linkError,
  linkMargin,
  linkMessage,
  linkPatch,
  linkState,
  linkUrl,
  minorForms,
  minorsMessage,
  newLinkToken,
  withPrincipal,
} from "./hirings";

const ts = (seconds) => ({ seconds, nanoseconds: 0 });
const HIRINGS = [
  { id: "h1", employerId: "e1", principalId: "p1", jobTitle: "Cosechero de cerezas", workType: "Temporada", createdAt: ts(100) },
  { id: "h2", employerId: "e2", principalId: "p2", jobTitle: "Podador", workType: "", createdAt: ts(300) },
  { id: "h3", employerId: "e1", principalId: "p1", jobTitle: "Embalaje", workType: "Por faena", createdAt: ts(200) },
];

describe("latestHiring", () => {
  it("da la más nueva, de cualquier contraparte o de una", () => {
    expect(latestHiring(HIRINGS).id).toBe("h2");
    expect(latestHiring(HIRINGS, "p1").id).toBe("h3");
    expect(latestHiring(HIRINGS, "p9")).toBeNull();
    expect(latestHiring([])).toBeNull();
  });
});

describe("hiringDraft y withPrincipal", () => {
  it("parte de la última contratación, con las fechas de hoy", () => {
    expect(hiringDraft(HIRINGS, "2026-12-22")).toEqual({
      employerId: "e2",
      principalId: "p2",
      signDate: "2026-12-22",
      startDate: "2026-12-22",
      endDate: "",
      jobTitle: "Podador",
      workType: "",
      expectedCount: "",
      notes: "",
    });
    expect(hiringDraft([], "2026-12-22").employerId).toBe("");
  });

  it("al elegir otra contraparte copia la empresa, la labor y el tipo de su última", () => {
    const draft = { ...hiringDraft(HIRINGS, "2026-12-22"), expectedCount: "20" };
    const next = withPrincipal(draft, HIRINGS, "p1");
    expect(next).toMatchObject({ principalId: "p1", employerId: "e1", jobTitle: "Embalaje", workType: "Por faena", expectedCount: "20" });
  });

  it("una contraparte sin contrataciones deja lo que había", () => {
    const draft = hiringDraft(HIRINGS, "2026-12-22");
    expect(withPrincipal(draft, HIRINGS, "p9")).toEqual({ ...draft, principalId: "p9" });
  });
});

describe("hiringError", () => {
  const ok = { employerId: "e1", principalId: "p1", signDate: "2026-12-20", startDate: "2026-12-22", endDate: "", jobTitle: "Cosechero", expectedCount: "20" };
  it("acepta una contratación completa", () => {
    expect(hiringError(ok)).toBe("");
  });
  it("pide cada dato", () => {
    expect(hiringError({ ...ok, employerId: "" })).toMatch(/empresa/);
    expect(hiringError({ ...ok, principalId: "" })).toMatch(/contraparte/);
    expect(hiringError({ ...ok, signDate: "" })).toMatch(/firma/);
    expect(hiringError({ ...ok, startDate: "22-12-2026" })).toMatch(/entrada/);
    expect(hiringError({ ...ok, jobTitle: "  " })).toMatch(/labor/);
    expect(hiringError({ ...ok, expectedCount: "0" })).toMatch(/personas/);
    expect(hiringError({ ...ok, expectedCount: "2.5" })).toMatch(/personas/);
  });
  it("no acepta un término antes de la entrada", () => {
    expect(hiringError({ ...ok, endDate: "2026-12-01" })).toMatch(/anterior/);
    expect(hiringError({ ...ok, endDate: "2027-03-31" })).toBe("");
  });
});

describe("hiringPatch", () => {
  it("limpia los textos y pasa los gritados a oración", () => {
    expect(
      hiringPatch({
        employerId: "e1",
        principalId: "p1",
        signDate: "2026-12-20",
        startDate: "2026-12-22",
        endDate: "",
        jobTitle: "  COSECHERO DE  CEREZAS ",
        workType: "Temporada",
        expectedCount: "20",
        notes: "",
      }),
    ).toEqual({
      employerId: "e1",
      principalId: "p1",
      signDate: "2026-12-20",
      startDate: "2026-12-22",
      endDate: "",
      jobTitle: "Cosechero de cerezas",
      workType: "Temporada",
      expectedCount: 20,
      notes: "",
    });
  });
});

describe("tokens y links", () => {
  it("arma un token de 24 caracteres que acepta la función", () => {
    const token = newLinkToken();
    expect(token).toHaveLength(TOKEN_LENGTH);
    expect(token).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    expect(newLinkToken()).not.toBe(token);
  });
  it("usa los 64 caracteres según los bytes al azar", () => {
    const bytes = (n) => Uint8Array.from({ length: n }, (_, i) => [0, 25, 26, 52, 62, 63, 64, 255][i % 8]);
    expect(newLinkToken(bytes)).toBe("AZa0-_A_".repeat(3));
  });
  it("arma la dirección del formulario", () => {
    expect(linkUrl("abc")).toBe("https://serviciosagricolashp.github.io/fichaIngreso_HP/?link=abc");
    expect(linkUrl("abc", "http://localhost:5198/fichaIngreso_HP/")).toBe("http://localhost:5198/fichaIngreso_HP/?link=abc");
  });
});

describe("linkDraft", () => {
  it("los cupos son los esperados más el margen", () => {
    expect(linkMargin(5)).toBe(2);
    expect(linkMargin(40)).toBe(4);
    expect(linkDraft({ expectedCount: 40, startDate: "2027-01-05" }, "2026-12-22")).toEqual({ supervisorName: "", maxUses: "44", expiresOn: "2027-01-12" });
  });
  it("vence una semana después de hoy si la entrada ya pasó", () => {
    expect(linkDraft({ expectedCount: 3, startDate: "2026-12-01" }, "2026-12-22").expiresOn).toBe("2026-12-29");
  });
  it("suma días cruzando el año", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
  });
});

describe("linkError y linkPatch", () => {
  const ok = { supervisorName: "Supervisora Uno", maxUses: "10", expiresOn: "2026-12-30" };
  it("acepta un link completo", () => {
    expect(linkError(ok, { today: "2026-12-22" })).toBe("");
  });
  it("pide a quién, cupos y un vencimiento que no pasó", () => {
    expect(linkError({ ...ok, supervisorName: " " }, { today: "2026-12-22" })).toMatch(/quién/);
    expect(linkError({ ...ok, maxUses: "0" }, { today: "2026-12-22" })).toMatch(/cupos/);
    expect(linkError({ ...ok, expiresOn: "2026-12-21" }, { today: "2026-12-22" })).toMatch(/pasó/);
  });
  it("los cupos no bajan de las fichas recibidas", () => {
    expect(linkError({ ...ok, maxUses: "3" }, { usedCount: 4, today: "2026-12-22" })).toMatch(/Ya recibió 4/);
  });
  it("guarda el nombre sin espacios de más y los cupos como número", () => {
    expect(linkPatch({ ...ok, supervisorName: "  Supervisora   Uno " })).toEqual({ supervisorName: "Supervisora Uno", maxUses: 10, expiresOn: "2026-12-30" });
  });
});

describe("linkState", () => {
  const link = { maxUses: 10, usedCount: 3, expiresOn: "2026-12-30", revoked: false };
  const open = { status: "open" };
  it("sigue las reglas de la función", () => {
    expect(linkState(link, open, "2026-12-22")).toBe("active");
    expect(linkState(link, open, "2026-12-30")).toBe("active");
    expect(linkState(link, open, "2026-12-31")).toBe("expired");
    expect(linkState({ ...link, usedCount: 10 }, open, "2026-12-22")).toBe("full");
    expect(linkState({ ...link, revoked: true }, open, "2026-12-22")).toBe("revoked");
    expect(linkState(link, { status: "closed" }, "2026-12-22")).toBe("closed");
  });
});

describe("linkMessage", () => {
  it("arma el mensaje para WhatsApp", () => {
    expect(
      linkMessage({ url: "https://x/?link=abc", employerName: "Empresa Demo", principalName: "Fundo Prueba", startDate: "2027-01-05", expiresOn: "2027-01-12" }),
    ).toBe(
      [
        "Ficha de ingreso para trabajar con Empresa Demo en Fundo Prueba, desde el 05-01-2027.",
        "Llénala desde tu teléfono, con tu carnet a mano para sacarle foto por los dos lados:",
        "https://x/?link=abc",
        "El link sirve hasta el 12-01-2027.",
      ].join("\n"),
    );
  });
});

describe("formCounts", () => {
  it("cuenta las fichas por estado", () => {
    expect(formCounts([{ status: "pending" }, { status: "applied" }, { status: "pending" }, { status: "otro" }])).toEqual({ pending: 2, applied: 1, rejected: 0 });
  });
});

describe("hiringRemovalMessage", () => {
  it("sin links ni fichas, se elimina sola", () => {
    expect(hiringRemovalMessage(0, 0)).toBe("No tiene links ni fichas. Se elimina.");
  });

  it("dice cuántos links y fichas se van con ella", () => {
    expect(hiringRemovalMessage(1, 0)).toBe("Se elimina junto con su link. Los links dejan de funcionar. No se puede deshacer.");
    expect(hiringRemovalMessage(2, 1)).toBe(
      "Se elimina junto con sus 2 links y su ficha de ingreso, con las fotos del carnet. Los links dejan de funcionar. No se puede deshacer.",
    );
    expect(hiringRemovalMessage(1, 3)).toMatch(/^Se elimina junto con su link y sus 3 fichas de ingreso/);
  });
});

describe("menores de edad", () => {
  const START = "2026-12-28";
  const forms = [
    { id: "a", birthDate: "1990-03-05" },
    { id: "b", birthDate: "2008-12-29" },
    { id: "c", birthDate: "2008-12-28" },
    { id: "d", birthDate: "1995-01-01", corrections: { birthDate: "2010-01-01" } },
    { id: "e", birthDate: "2010-01-01", corrections: { birthDate: "1995-01-01" } },
    { id: "f" },
  ];

  it("la edad es la del día de la entrada, con la fecha corregida si la hay", () => {
    expect(formAgeOn(forms[0], START)).toBe(36);
    expect(formAgeOn(forms[3], START)).toBe(16);
    expect(formAgeOn(forms[4], START)).toBe(31);
    expect(formAgeOn(forms[5], START)).toBeNull();
  });

  it("menor es quien no cumple 18 hasta después de la entrada", () => {
    expect(minorForms(forms, START).map((f) => f.id)).toEqual(["b", "d"]);
    expect(minorForms(undefined, START)).toEqual([]);
  });

  it("el aviso dice cuántos y a qué fecha", () => {
    expect(minorsMessage(1, START)).toBe("Hay una persona menor de edad en la lista: tiene menos de 18 años el 28-12-2026, el día de la entrada.");
    expect(minorsMessage(3, START)).toBe("Hay 3 personas menores de edad en la lista: tienen menos de 18 años el 28-12-2026, el día de la entrada.");
  });
});
