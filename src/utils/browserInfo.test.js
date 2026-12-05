import { describe, expect, it } from "vitest";
import { browserInfoOf, browserKindLabel, browserLabel } from "./browserInfo";

const UA = {
  chromeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edgeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70",
  firefoxWindows: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  chromeAndroidTablet:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  samsungInternet:
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A566B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  firefoxAndroid: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  safariIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  safariMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  chromeOs:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  chromeLinux:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

const info = (userAgent, extra = {}) => browserInfoOf({ userAgent, ...extra });

describe("navegador, sistema y equipo", () => {
  it("reconoce el navegador aunque diga ser otro", () => {
    expect(info(UA.chromeWindows)).toMatchObject({ browser: "Chrome", browserVersion: "131", os: "Windows", kind: "computer" });
    expect(info(UA.edgeWindows)).toMatchObject({ browser: "Edge", browserVersion: "131" });
    expect(info(UA.firefoxWindows)).toMatchObject({ browser: "Firefox", browserVersion: "133" });
    expect(info(UA.samsungInternet)).toMatchObject({ browser: "Samsung Internet", browserVersion: "26" });
    expect(info(UA.chromeIphone)).toMatchObject({ browser: "Chrome", os: "iOS" });
    expect(info(UA.safariIphone)).toMatchObject({ browser: "Safari", browserVersion: "18" });
  });

  it("separa teléfono, tablet y computador", () => {
    expect(info(UA.chromeAndroid)).toMatchObject({ os: "Android", kind: "phone" });
    expect(info(UA.chromeAndroidTablet)).toMatchObject({ os: "Android", kind: "tablet" });
    expect(info(UA.firefoxAndroid)).toMatchObject({ os: "Android", kind: "phone" });
    expect(info(UA.safariIphone)).toMatchObject({ os: "iOS", kind: "phone" });
    expect(info(UA.chromeOs)).toMatchObject({ os: "ChromeOS", kind: "computer" });
    expect(info(UA.chromeLinux)).toMatchObject({ os: "Linux", kind: "computer" });
  });

  it("un Mac con pantalla táctil es un iPad", () => {
    expect(info(UA.safariMac)).toMatchObject({ os: "macOS", kind: "computer" });
    expect(info(UA.safariMac, { touchPoints: 5 })).toMatchObject({ os: "iPadOS", kind: "tablet" });
  });

  it("el modelo viene del navegador o del texto, salvo el que Chrome y Firefox esconden", () => {
    expect(info(UA.chromeAndroid).model).toBe("");
    expect(info(UA.chromeAndroid, { model: "SM-A566B" }).model).toBe("SM-A566B");
    expect(info(UA.samsungInternet).model).toBe("SAMSUNG SM-A566B");
    expect(info(UA.firefoxAndroid).model).toBe("");
    expect(info(UA.chromeWindows, { model: "" }).model).toBe("");
  });

  it("anota si la app está instalada", () => {
    expect(info(UA.chromeAndroid).installed).toBe(false);
    expect(info(UA.chromeAndroid, { standalone: true }).installed).toBe(true);
  });

  it("sin texto, un navegador sin nombre en un computador", () => {
    expect(browserInfoOf()).toEqual({ browser: "", browserVersion: "", os: "", kind: "computer", model: "", installed: false });
  });

  it("arma el nombre y el tipo de equipo para la pantalla", () => {
    expect(browserLabel(info(UA.chromeWindows))).toBe("Chrome en Windows");
    expect(browserLabel(info(UA.safariIphone))).toBe("Safari en iPhone");
    expect(browserLabel(info(UA.safariMac, { touchPoints: 5 }))).toBe("Safari en iPad");
    expect(browserLabel({ browser: "", os: "" })).toBe("Navegador");
    expect(browserLabel({ browser: "Chrome", os: "" })).toBe("Chrome");
    expect([browserKindLabel("phone"), browserKindLabel("tablet"), browserKindLabel("computer"), browserKindLabel(undefined)]).toEqual([
      "teléfono",
      "tablet",
      "computador",
      "computador",
    ]);
  });
});
