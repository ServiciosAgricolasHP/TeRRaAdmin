import firstSteps from "./guides/primeros-pasos.md?raw";
import glossary from "./guides/glosario.md?raw";
import cycleGrid from "./guides/grilla-del-ciclo.md?raw";
import jobsAndCycles from "./guides/faenas-y-ciclos.md?raw";
import dayPrices from "./guides/precios-del-dia.md?raw";
import payroll from "./guides/nomina.md?raw";
import payrollFixes from "./guides/corregir-nomina.md?raw";
import advances from "./guides/anticipos-y-bonos.md?raw";
import workers from "./guides/trabajadores.md?raw";
import employments from "./guides/contratos.md?raw";
import onboarding from "./guides/fichas-de-ingreso.md?raw";
import cycleSummary from "./guides/resumen-del-ciclo.md?raw";
import transports from "./guides/transportes.md?raw";
import transportPayments from "./guides/pagar-transportes.md?raw";
import carrierPayrolls from "./guides/nomina-de-transporte.md?raw";
import billing from "./guides/facturacion.md?raw";
import commitments from "./guides/cheques-y-pagos.md?raw";
import harvestQr from "./guides/cosecha-qr.md?raw";
import calendarAndDashboard from "./guides/calendario-y-dashboard.md?raw";
import infoAndLinks from "./guides/agenda-precios-y-links.md?raw";
import admin from "./guides/administracion.md?raw";

// Las guías de la ayuda, en el orden del índice. El texto de cada una vive en
// su `.md` de `guides/` y sus capturas en `public/help/<id>/`, que regenera
// `npm run help:shots`. Una guía con `adminOnly` solo la ve un admin.
export const GUIDES = [
  { id: "primeros-pasos", icon: "👋", source: firstSteps },
  { id: "glosario", icon: "📖", source: glossary },
  { id: "faenas-y-ciclos", icon: "🌾", source: jobsAndCycles },
  { id: "grilla-del-ciclo", icon: "🗓", source: cycleGrid },
  { id: "precios-del-dia", icon: "💲", source: dayPrices },
  { id: "resumen-del-ciclo", icon: "📊", source: cycleSummary },
  { id: "nomina", icon: "💰", source: payroll },
  { id: "corregir-nomina", icon: "🛠", source: payrollFixes },
  { id: "anticipos-y-bonos", icon: "🪙", source: advances },
  { id: "trabajadores", icon: "👷", source: workers },
  { id: "contratos", icon: "📄", source: employments },
  { id: "fichas-de-ingreso", icon: "📝", source: onboarding },
  { id: "transportes", icon: "🚐", source: transports },
  { id: "pagar-transportes", icon: "💸", source: transportPayments },
  { id: "nomina-de-transporte", icon: "🏦", source: carrierPayrolls },
  { id: "facturacion", icon: "🧾", source: billing },
  { id: "cheques-y-pagos", icon: "📆", source: commitments },
  { id: "cosecha-qr", icon: "📷", source: harvestQr },
  { id: "calendario-y-dashboard", icon: "📅", source: calendarAndDashboard },
  { id: "agenda-precios-y-links", icon: "📇", source: infoAndLinks },
  { id: "administracion", icon: "🛡️", source: admin, adminOnly: true },
];
