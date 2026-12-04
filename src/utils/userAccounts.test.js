import { describe, expect, it } from "vitest";
import {
  accessOf,
  birthdayLabel,
  birthdayOf,
  birthdayParts,
  closeSessionsBlock,
  devicesOf,
  daysInMonthOf,
  isBirthdayOn,
  isValidBirthday,
  isAdminRole,
  isHarvestRole,
  harvestAllows,
  lastSeenLabel,
  parseNewAccount,
  passwordResetBlock,
  roleChangeBlock,
  roleChoiceBlock,
  roleLabel,
  sortProfiles,
  suspendBlock,
  VISIT_INTERVAL_MS,
  visitDue,
} from "./userAccounts";

const ME = "me";

describe("roles", () => {
  it("admin se reconoce sin distinguir mayúsculas", () => {
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("user")).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });

  it("cosecha se reconoce sin distinguir mayúsculas", () => {
    expect(isHarvestRole("harvest")).toBe(true);
    expect(isHarvestRole("Harvest")).toBe(true);
    expect(isHarvestRole("user")).toBe(false);
    expect(isHarvestRole(null)).toBe(false);
  });

  it("todo lo que no es admin ni cosecha se muestra como usuario", () => {
    expect(roleLabel("Admin")).toBe("Admin");
    expect(roleLabel("harvest")).toBe("Cosecha QR");
    expect(roleLabel("user")).toBe("Usuario");
    expect(roleLabel("supervisor")).toBe("Usuario");
    expect(roleLabel(null)).toBe("Usuario");
  });
});

describe("rutas de una cuenta de cosecha", () => {
  it("abre Cosecha QR y la ayuda, con sus subrutas", () => {
    expect(harvestAllows("/harvest-qr")).toBe(true);
    expect(harvestAllows("/ayuda")).toBe(true);
    expect(harvestAllows("/ayuda/cosecha-qr")).toBe(true);
  });

  it("nada más, aunque empiece igual", () => {
    expect(harvestAllows("/")).toBe(false);
    expect(harvestAllows("/faenas")).toBe(false);
    expect(harvestAllows("/admin/harvest-qr")).toBe(false);
    expect(harvestAllows("/harvest-qr-otra")).toBe(false);
  });
});

describe("accessOf", () => {
  it("sin perfil no hay acceso", () => {
    expect(accessOf(null)).toBe("none");
    expect(accessOf(undefined)).toBe("none");
  });

  it("un perfil suspendido no tiene acceso", () => {
    expect(accessOf({ role: "user", disabled: true })).toBe("disabled");
  });

  it("cualquier otro perfil tiene acceso", () => {
    expect(accessOf({ role: "user" })).toBe("ok");
    expect(accessOf({ role: "admin", disabled: false })).toBe("ok");
    expect(accessOf({})).toBe("ok");
  });
});

describe("cambiar rol", () => {
  it("nunca el propio", () => {
    expect(roleChangeBlock({ id: ME, role: "admin" }, ME)).toMatch(/propio rol/);
  });

  it("una cuenta suspendida no pasa a admin", () => {
    expect(roleChoiceBlock({ id: "u1", role: "user", disabled: true }, "admin")).toMatch(/Reactiva/);
    expect(roleChoiceBlock({ id: "u1", role: "harvest", disabled: true }, "admin")).toMatch(/Reactiva/);
  });

  it("pero sí a otro rol", () => {
    expect(roleChoiceBlock({ id: "u1", role: "user", disabled: true }, "harvest")).toBeNull();
    expect(roleChoiceBlock({ id: "u1", role: "harvest" }, "admin")).toBeNull();
  });

  it("el resto se puede cambiar", () => {
    expect(roleChangeBlock({ id: "u1", role: "user", disabled: true }, ME)).toBeNull();
    expect(roleChangeBlock({ id: "a2", role: "admin" }, ME)).toBeNull();
  });
});

describe("suspender", () => {
  it("nunca la propia cuenta", () => {
    expect(suspendBlock({ id: ME, role: "user" }, ME)).toMatch(/propia cuenta/);
  });

  it("un admin activo no se suspende", () => {
    expect(suspendBlock({ id: "a2", role: "ADMIN" }, ME)).toMatch(/rol de admin/);
  });

  it("un usuario se suspende y se reactiva", () => {
    expect(suspendBlock({ id: "u1", role: "user" }, ME)).toBeNull();
    expect(suspendBlock({ id: "u1", role: "user", disabled: true }, ME)).toBeNull();
  });
});

describe("restablecer contraseña", () => {
  it("necesita el correo del perfil", () => {
    expect(passwordResetBlock({ id: "u1" })).toMatch(/Sin correo/);
    expect(passwordResetBlock({ id: "u1", email: "u1@terra.test" })).toBeNull();
  });
});

describe("parseNewAccount", () => {
  it("deja el correo en minúsculas y sin espacios", () => {
    expect(parseNewAccount({ email: "  Ana.Perez@Terra.TEST ", role: "user" })).toEqual({
      value: { email: "ana.perez@terra.test", role: "user" },
    });
  });

  it("guarda el alias recortado, y nada si viene vacío", () => {
    expect(parseNewAccount({ email: "a@x.cl", role: "admin", alias: "  Ana  " }).value).toEqual({
      email: "a@x.cl",
      role: "admin",
      alias: "Ana",
    });
    expect(parseNewAccount({ email: "a@x.cl", role: "user", alias: "   " }).value).not.toHaveProperty("alias");
    expect(parseNewAccount({ email: "a@x.cl", role: "user", alias: "x".repeat(60) }).value.alias).toHaveLength(40);
  });

  it("rechaza un correo inválido", () => {
    expect(parseNewAccount({ email: "ana", role: "user" }).error).toMatch(/correo/);
    expect(parseNewAccount({ email: "ana@terra", role: "user" }).error).toMatch(/correo/);
    expect(parseNewAccount({ email: "", role: "user" }).error).toMatch(/correo/);
  });

  it("rechaza un rol que no existe", () => {
    expect(parseNewAccount({ email: "a@x.cl", role: "root" }).error).toMatch(/rol/);
  });
});

describe("lastSeenLabel", () => {
  const now = new Date(2026, 9, 8, 12, 0);
  const minutesAgo = (m) => new Date(now.getTime() - m * 60000);

  it("sin fecha no hay registro", () => {
    expect(lastSeenLabel(null, now)).toBe("Sin registro");
    expect(lastSeenLabel(new Date("x"), now)).toBe("Sin registro");
  });

  it("minutos, horas y días", () => {
    expect(lastSeenLabel(minutesAgo(0), now)).toBe("recién");
    expect(lastSeenLabel(minutesAgo(5), now)).toBe("hace 5 min");
    expect(lastSeenLabel(minutesAgo(180), now)).toBe("hace 3 h");
    expect(lastSeenLabel(minutesAgo(60 * 24), now)).toBe("hace 1 día");
    expect(lastSeenLabel(minutesAgo(60 * 24 * 6), now)).toBe("hace 6 días");
  });

  it("desde la semana, la fecha", () => {
    expect(lastSeenLabel(new Date(2026, 8, 3, 9, 30), now)).toBe("03-09-2026");
  });
});

describe("visitDue", () => {
  const now = 1_800_000_000_000;

  it("sin visita grabada, toca grabarla", () => {
    expect(visitDue(0, now)).toBe(true);
  });

  it("como mucho una vez cada 30 minutos", () => {
    expect(visitDue(now - 60_000, now)).toBe(false);
    expect(visitDue(now - VISIT_INTERVAL_MS + 1, now)).toBe(false);
    expect(visitDue(now - VISIT_INTERVAL_MS, now)).toBe(true);
    expect(visitDue(now - 22 * 3600_000, now)).toBe(true);
  });
});

describe("sortProfiles", () => {
  it("la cuenta propia, admins, usuarios y suspendidas, cada grupo por correo", () => {
    const list = [
      { id: "s1", role: "user", disabled: true, email: "a@x" },
      { id: "u2", role: "user", email: "z@x" },
      { id: "a1", role: "admin", email: "m@x" },
      { id: ME, role: "user", email: "y@x" },
      { id: "u1", role: "user", email: "b@x" },
      { id: "u3", role: "user" },
    ];
    expect(sortProfiles(list, ME).map((p) => p.id)).toEqual([ME, "a1", "u1", "u3", "u2", "s1"]);
  });

  it("no modifica la lista original", () => {
    const list = [{ id: "b" }, { id: "a" }];
    sortProfiles(list, ME);
    expect(list.map((p) => p.id)).toEqual(["b", "a"]);
  });
});

describe("cumpleaños", () => {
  it("se guarda como MM-DD y solo si es una fecha", () => {
    expect([birthdayOf(5, 3), birthdayOf(29, 2), birthdayOf(31, 4), birthdayOf(0, 1), birthdayOf(1, 13)]).toEqual(["03-05", "02-29", "", "", ""]);
    expect([isValidBirthday("12-31"), isValidBirthday("02-30"), isValidBirthday("1-5"), isValidBirthday(""), isValidBirthday(null)]).toEqual([true, false, false, false, false]);
    expect(birthdayParts("03-05")).toEqual({ day: 5, month: 3 });
    expect([daysInMonthOf(2), daysInMonthOf(4), daysInMonthOf(12)]).toEqual([29, 30, 31]);
  });

  it("se muestra con el nombre del mes", () => {
    expect([birthdayLabel("03-12"), birthdayLabel(""), birthdayLabel("02-30")]).toEqual(["12 de marzo", "", ""]);
  });

  it("el día del cumpleaños; el 29 de febrero, el 28 en los años no bisiestos", () => {
    expect([isBirthdayOn("10-20", "2026-10-20"), isBirthdayOn("10-20", "2026-10-21"), isBirthdayOn("", "2026-10-20")]).toEqual([true, false, false]);
    expect([isBirthdayOn("02-29", "2027-02-28"), isBirthdayOn("02-29", "2028-02-28"), isBirthdayOn("02-29", "2028-02-29"), isBirthdayOn("02-29", "2100-02-28"), isBirthdayOn("02-29", "2000-02-28")]).toEqual([true, false, true, true, false]);
  });
});
describe("teléfonos de la app de escaneo", () => {
  const ts = (iso) => ({ toMillis: () => new Date(iso).getTime() });
  const now = new Date("2026-12-04T12:00:00Z");
  const profile = {
    activeDevice: "b",
    devices: {
      a: { model: "Motorola Edge", appVersion: "1.1", lastSeenAt: ts("2026-10-01T10:00:00Z") },
      b: { model: "Samsung SM-A566B", appVersion: "1.2", lastSeenAt: ts("2026-12-04T11:55:00Z") },
      c: { signedInAt: ts("2026-12-01T09:00:00Z") },
    },
  };

  it("lista del más reciente al más antiguo, con el activo y los recientes", () => {
    const list = devicesOf(profile, now);
    expect(list.map((d) => d.id)).toEqual(["b", "c", "a"]);
    expect(list[0]).toMatchObject({ model: "Samsung SM-A566B", appVersion: "1.2", active: true, recent: true });
    expect(list[1]).toMatchObject({ model: "Teléfono", active: false, recent: true });
    expect(list[2]).toMatchObject({ active: false, recent: false });
  });

  it("sin teléfonos, una lista vacía", () => {
    expect(devicesOf({}, now)).toEqual([]);
    expect(devicesOf(null, now)).toEqual([]);
  });

  it("cerrar las sesiones no se repite", () => {
    expect(closeSessionsBlock({ activeDevice: "b" })).toBeNull();
    expect(closeSessionsBlock({})).toBeNull();
    expect(closeSessionsBlock({ activeDevice: null })).toMatch(/ya está cerrada/);
  });
});
