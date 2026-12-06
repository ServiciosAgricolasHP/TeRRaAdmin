import { describe, expect, it } from "vitest";
import {
  accessOf,
  birthdayLabel,
  birthdayOf,
  birthdayParts,
  browsersOf,
  closeSessionsBlock,
  devicesOf,
  daysInMonthOf,
  isBirthdayOn,
  isValidBirthday,
  isAdminRole,
  isHarvestRole,
  harvestAllows,
  MAX_BROWSERS,
  lastSeenLabel,
  generatePassword,
  parseNewAccount,
  passwordBlock,
  passwordProblem,
  passwordResetBlock,
  passwordSetBlock,
  profilesWithBrowser,
  roleChangeBlock,
  roleChoiceBlock,
  roleLabel,
  sortProfiles,
  staleBrowserIds,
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

describe("asignar contraseña", () => {
  it("vale para otra cuenta que no es admin", () => {
    expect(passwordSetBlock({ id: "u2", role: "harvest" }, "u1")).toBeNull();
    expect(passwordSetBlock({ id: "u2", role: "user", disabled: true }, "u1")).toBeNull();
  });

  it("no para la propia ni para una admin", () => {
    expect(passwordSetBlock({ id: "u1", role: "harvest" }, "u1")).toMatch(/propia/);
    expect(passwordSetBlock({ id: "u2", role: "Admin" }, "u1")).toMatch(/admin/);
  });

  it("el botón se apaga solo si no vale ningún camino", () => {
    expect(passwordBlock({ id: "u2", role: "harvest" }, "u1")).toBeNull();
    expect(passwordBlock({ id: "u2", role: "admin", email: "a@terra.test" }, "u1")).toBeNull();
    expect(passwordBlock({ id: "u2", role: "admin" }, "u1")).toMatch(/Sin correo/);
  });

  it("pide de 6 a 64 caracteres, sin espacios en los bordes", () => {
    expect(passwordProblem("abc12")).toMatch(/al menos 6/);
    expect(passwordProblem("")).toMatch(/al menos 6/);
    expect(passwordProblem(null)).toMatch(/al menos 6/);
    expect(passwordProblem("a".repeat(65))).toMatch(/como mucho 64/);
    expect(passwordProblem(" cosecha")).toMatch(/espacio/);
    expect(passwordProblem("cosecha ")).toMatch(/espacio/);
    expect(passwordProblem("con espacio")).toBeNull();
    expect(passwordProblem("abc123")).toBeNull();
  });

  it("genera 6 letras, un guion y 4 números, sin los que se confunden", () => {
    expect(generatePassword(() => 0)).toBe("aaaaaa-2222");
    expect(generatePassword((n) => n - 1)).toBe("zzzzzz-9999");
    for (let i = 0; i < 50; i++) {
      const password = generatePassword();
      expect(password).toMatch(/^[a-hj-km-np-z]{6}-[2-9]{4}$/);
      expect(passwordProblem(password)).toBeNull();
    }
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

describe("navegadores de TeRRa", () => {
  const ts = (iso) => ({ toMillis: () => new Date(iso).getTime() });
  const now = new Date("2026-12-04T12:00:00Z");
  const profile = {
    browsers: {
      pc: { browser: "Chrome", os: "Windows", kind: "computer", appVersion: "v1.4.40", name: "PC Oficina", lastSeenAt: ts("2026-12-04T11:50:00Z"), firstSeenAt: ts("2026-11-01T09:00:00Z") },
      phone: { browser: "Chrome", os: "Android", kind: "phone", model: "SM-A566B", installed: true, lastSeenAt: ts("2026-12-02T08:00:00Z") },
      old: { browser: "Safari", os: "iOS", kind: "phone", lastSeenAt: ts("2026-09-01T08:00:00Z") },
    },
  };

  it("lista del más reciente al más antiguo, con el nombre, el equipo y el navegador de quien mira", () => {
    const list = browsersOf(profile, "phone", now);
    expect(list.map((b) => b.id)).toEqual(["pc", "phone", "old"]);
    expect(list[0]).toMatchObject({ name: "PC Oficina", label: "Chrome en Windows", kind: "computer", appVersion: "v1.4.40", recent: true, current: false });
    expect(list[0].firstSeen).toEqual(new Date("2026-11-01T09:00:00Z"));
    expect(list[1]).toMatchObject({ name: "", label: "Chrome en Android", kind: "phone", model: "SM-A566B", installed: true, current: true });
    expect(list[1].firstSeen).toBeNull();
    expect(list[2]).toMatchObject({ label: "Safari en iPhone", recent: false });
  });

  it("el de quien mira, recién grabado y todavía sin hora, cuenta como usado ahora", () => {
    const pending = { browsers: { here: { browser: "Chrome", lastSeenAt: null }, other: { browser: "Edge", lastSeenAt: null } } };
    const list = browsersOf(pending, "here", now);
    expect(list.find((b) => b.id === "here")).toMatchObject({ recent: true, current: true, lastSeen: now });
    expect(list.find((b) => b.id === "other")).toMatchObject({ recent: false, lastSeen: null });
  });

  it("el nombre de un navegador se guarda en cada cuenta que entró desde él", () => {
    const profiles = [
      { id: "u1", browsers: { pc: {}, phone: {} } },
      { id: "u2", browsers: { pc: {} } },
      { id: "u3", browsers: { other: {} } },
      { id: "u4" },
    ];
    expect(profilesWithBrowser(profiles, "pc").map((p) => p.id)).toEqual(["u1", "u2"]);
    expect(profilesWithBrowser(profiles, "none")).toEqual([]);
    expect(profilesWithBrowser(profiles, "")).toEqual([]);
    expect(profilesWithBrowser(null, "pc")).toEqual([]);
  });

  it("sin navegadores, una lista vacía", () => {
    expect(browsersOf({}, null, now)).toEqual([]);
    expect(browsersOf(null, null, now)).toEqual([]);
  });

  it("borra los que llevan más de 60 días sin usarse, nunca el de la visita", () => {
    expect(staleBrowserIds(profile.browsers, "pc", now)).toEqual(["old"]);
    expect(staleBrowserIds({ old: profile.browsers.old }, "old", now)).toEqual([]);
    expect(staleBrowserIds({ x: {} }, "pc", now)).toEqual(["x"]);
    expect(staleBrowserIds(null, "pc", now)).toEqual([]);
  });

  it("guarda como mucho 15, contando el de la visita", () => {
    const many = {};
    for (let i = 0; i < 20; i += 1) {
      many[`b${i}`] = { lastSeenAt: ts(`2026-12-0${1 + (i % 3)}T${String(i).padStart(2, "0")}:00:00Z`) };
    }
    const drop = staleBrowserIds(many, "new", now);
    expect(Object.keys(many).length - drop.length).toBe(MAX_BROWSERS - 1);
    const kept = Object.keys(many).filter((id) => !drop.includes(id));
    const oldestKept = Math.min(...kept.map((id) => many[id].lastSeenAt.toMillis()));
    expect(drop.every((id) => many[id].lastSeenAt.toMillis() <= oldestKept)).toBe(true);
  });
});
