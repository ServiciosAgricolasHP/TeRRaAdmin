# Ayuda / Help

- Pantalla: `src/screens/Help.jsx`. Rutas `/ayuda` (el índice) y `/ayuda/:guideId` (una guía), para toda cuenta con acceso. Se carga en su propio chunk (`React.lazy` en `App.jsx`), con `marked` y `minisearch`: nada de eso se baja hasta abrir la ayuda.
- Se llega por **❓ Ayuda**, al final del menú, o por el botón **?** de la barra de arriba, que abre la guía de la pantalla en que se está (`HELP_GUIDE_BY_PATH` en `components/layout/helpLinks.js`) o el índice si no tiene guía. El botón le pasa a la ayuda la ruta de donde se vino (`state.from`).
- Sus piezas, en `src/screens/help/`: `HelpSearch` (el buscador), `GuideView` (una guía), `HelpIndex` (las tarjetas de las guías), `useMissingHelpReport` ("Avisar que falta"), `renderGuide.js` (Markdown → HTML con `marked`), `guides.js` (el registro de las guías), `guides/*.md` (el texto) e `imageSizes.json` (ancho y alto de cada captura, lo escribe el generador). El cálculo, en `utils/helpGuides.js` (leer una guía por secciones) y `utils/helpSearch.js` (la búsqueda), con tests; `screens/help/guides.test.js` revisa el contenido.
- Costo: **0 lecturas**. Las guías son texto del bundle y se indexan en el navegador. Lo único que escribe es "Avisar que falta" (colección `helpQuestions`, ver `docs/data-model.md`).

## Las guías y sus pantallas

Cuando un cambio de interfaz en una de estas pantallas está aprobado, en su funcionamiento y en su interfaz, se actualiza su guía y se regeneran sus capturas (`HELP_GUIDES=<guía> npm run help:shots`), en un commit propio.

| Guía | Pantalla | Datos que siembra el guion además de la semilla |
|---|---|---|
| `primeros-pasos` | el inicio de sesión, el menú, el encabezado y la ayuda | |
| `glosario` | ninguna: define las palabras de la app (la columna "En pantalla" del Glosario de AGENTS.md), sin capturas. Un término nuevo en pantalla suma su definición | |
| `faenas-y-ciclos` | Faenas (`/faenas`): crear una faena con su dueño y su contraparte, su subfaena y su ciclo, cerrar, reabrir, eliminar y buscar | |
| `grilla-del-ciclo` | la grilla del ciclo (`/cycles/:id`): anotar, agregar personas y días, la anotación del día con sus archivos y el escáner de fotos, el teléfono, importar la cosecha y limpiar una labor | `seedHarvestImport` |
| `precios-del-dia` | los precios y el piso de cada tipo de labor, en la grilla del ciclo | `seedLaborTypes` |
| `resumen-del-ciclo` | el resumen del ciclo (`CycleSummaryModal`): para pagar y para cobrar, la factura informal y los adjuntos del ciclo | `seedDayNote`, `seedCycleFiles`, `seedCompany` |
| `nomina` | Nómina: generar y revisar las alertas, el historial, el detalle por pago y por grupo, descargar, imprimir los comprobantes, pagar y el portal de trabajadores | `seedCashWorkers` |
| `corregir-nomina` | el detalle de una nómina: recalcular, agregar y sacar | `seedCashWorkers`, `seedLaborTypes` |
| `anticipos-y-bonos` | Anticipos / Bonos (`/advances`) y cómo los aplica Nómina | `seedCashWorkers`, `seedAdvances` |
| `trabajadores` | Trabajadores (`/workers`): la lista, la ficha, la forma de pago, la cuenta del líder, compartir la ficha, los datos personales, el resumen y unir fichas | `seedCashWorkers`, `seedWorkerDetails`, `seedDuplicateWorker`, `seedLeaderAccount` |
| `contratos` | Las pestañas Contratos (con los empleadores y los mandantes), Honorarios e Imposiciones de Trabajadores, el historial de la ficha y la vista "Por contrato" de la grilla | `seedEmployments` |
| `fichas-de-ingreso` | La pestaña Ingresos de Trabajadores: la contratación, sus links, revisar, corregir y aplicar las fichas de ingreso, la hoja Datos y cerrar o eliminar | `seedHiringParties`, `seedOnboardingForms` |
| `transportes` | Transportes (`/transports`): transportistas, vueltas (también las del ciclo), vueltas sin precio y el resumen del transportista | `seedLaborTypes`, `seedTransports` |
| `pagar-transportes` | Transportes: pago por faena, resúmenes, abonos, quincenas, liquidar un resumen y los balances | `seedLaborTypes`, `seedTransports` |
| `nomina-de-transporte` | Transportes, pestaña Nóminas: armar la nómina, elegir qué resúmenes paga cada fila, la revisión, la hoja del banco, pagar las transferencias, entregar un cheque y deshacer una fila | `seedLaborTypes`, `seedTransports`, `seedFortnight`, `seedLooseSummary` |
| `facturacion` | Facturación (`/facturacion`): las empresas, importar el RCV y lo que borra, los estados de pago y los abonos, los pendientes y las facturas informales, las retenciones, los centros de costo y el resumen del año | `seedBilling`, `seedBillingPending`, `seedLaborTypes`, `seedInformalInvoices` |
| `cheques-y-pagos` | Cheques y pagos (`/cheques-pagos`): los próximos, anotar un cheque o un crédito, el IVA, pagar, aplazar, abonar, ajustar una serie, el informe general y el de una contraparte, y los avisos | `seedCommitments` |
| `cosecha-qr` | Cosecha QR (`/harvest-qr`): los prefijos, sincronizar, los pesajes y los QR de cada persona | `seedLaborTypes`, `seedHarvestQr` |
| `calendario-y-dashboard` | Calendario (`/calendar`) y Dashboard (`/dashboard`) | `seedLaborTypes`, `seedTransports`, `seedCommitments`, `seedBilling`, `seedPayrollHistory` |
| `agenda-precios-y-links` | Agenda y Cuentas (`/info-cuentas`), Libro de Precios (`/price-book`) y Links útiles (`/links`) | `seedInfoAndLinks` |
| `administracion` | Solo admin: Usuarios (las cuentas nuevas, el rol y las contraseñas), Auditoría, la consola, publicar en el portal y los ajustes de admin de otras pantallas | `seedAdmin` |

## Cómo se escribe una guía

- Un `.md` en `src/screens/help/guides/`, registrado en `guides.js` con su `id` (el de la URL), su ícono y, si es solo para admins, `adminOnly: true`.
- **Las pantallas solo para admin (las rutas con `adminOnly`) se explican solo en guías `adminOnly`.** Una guía para todos puede decir que algo lo hace un admin ("pídele a un administrador…"), sin explicar cómo.
- `# Título`, una introducción corta y una sección `## ` por tarea. **La búsqueda sugiere secciones**, así que cada `##` es una tarea con título propio ("Agregar a una persona a la labor"), y el enlace a una sección es `/ayuda/<guía>#<sección>` (el slug del título).
- Debajo de cada título, las preguntas con que alguien buscaría esa sección, escondidas: `<!-- preguntas: cómo agrego a alguien; falta una persona en la grilla -->`. Pesan más que el texto al ordenar los resultados y son lo que hace que una pregunta encuentre su sección aunque use otras palabras. `guides.test.js` exige al menos una por sección.
- Las palabras son las de la pantalla (la columna "En pantalla" del Glosario de AGENTS.md), tratando de "tú", sin voseo. Pasos numerados, con una captura donde ayuda; al final de la guía, lo que hay que saber si algo no funciona.
- Una imagen se escribe `![Texto](help/<guía>/<nombre>.webp)`: `renderGuide.js` le pone la ruta base, su ancho y alto, `loading="lazy"` y `decoding="async"`.
- Un enlace a otra guía (`/ayuda/<guía>#<sección>`) navega dentro de la app.
- Las preguntas típicas de una guía van en `guides.test.js`, con la sección que tienen que encontrar primero.

## La búsqueda

- `termKeys` (`utils/helpSearch.js`) lleva cada palabra, de las guías y de la pregunta, a sus formas de búsqueda: sin mayúsculas ni tildes, sin palabras vacías (cómo, a, una, de…), con dos raíces (la corta saca la terminación verbal o de plural, la larga solo la vocal o la s final: agrego, agregar, agregué y agregado calzan, y también olvidó con olvidé) y con los sinónimos del negocio llevados a una sola forma (`SYNONYM_GROUPS`: persona = trabajador = alguien; agregar = sumar = añadir; sacar = quitar = borrar; vuelta = viaje = flete…). Un grupo nuevo entra cuando una pregunta real no encuentra su sección por usar otra palabra.
- MiniSearch indexa título, preguntas, texto y título de la guía, con más peso en las preguntas (4) y el título (3). Tolera un error de tipeo en palabras de 4 letras o más (dos desde 7) y busca por prefijo, así sugiere mientras se escribe.
- Una pregunta por el significado de una palabra ("qué es…", "qué significa…", "diferencia entre…", `isDefinitionQuestion`) triplica el puntaje de las secciones del glosario (`GLOSSARY_GUIDE_ID`), así "qué es una faena" abre la definición y "cómo creo una faena", los pasos.
- Se muestran hasta 5 secciones; lo que queda por debajo del 30% del puntaje de la primera no sale. Las de una guía `adminOnly` solo salen para un admin.
- Cada sugerencia muestra su guía, su título y la frase de la sección con más palabras de la pregunta, con esas palabras marcadas (`snippetOf`, dibujado sin HTML). Al tocarla se abre la guía en esa sección (`#sección`), que se marca unos segundos.
- **Avisar que falta**: con una pregunta de 3 letras o más se ofrece siempre, haya o no resultados. Guarda la pregunta, la guía abierta y la pantalla de donde se vino, una vez por pregunta.

## Las capturas

- Se generan, no se sacan a mano: **`npm run help:shots`** (con `HELP_GUIDES=<id>,<id>` solo esas guías). Levanta los emuladores de Firestore, Authentication y Storage (`emulators:exec`), arranca Vite contra ellos con un proyecto `demo-` y, para cada guía, vacía la base, siembra los datos de demo y corre su guion con Playwright sobre el Edge o el Chrome instalados (`HELP_BROWSER` para otra ruta). Necesita JDK 21 (por los emuladores) y las dependencias de `functions/` (la semilla usa `firebase-admin`).
- `scripts/help/seed.mjs`: una faena, un ciclo de cinco días y siete personas, todo inventado (el repo es público). Solo escribe en los emuladores. Cada guía parte de esos datos, así sus capturas salen iguales se genere sola o con las demás; lo que necesita además (como el ciclo con una labor de cada tipo, `seedLaborTypes`) lo siembra su guion al empezar.
- La prueba de humo (`npm run test:smoke`, `tests/smoke/smoke.mjs`) usa la misma maquinaria: `startApp`, `findBrowser` y `requireEmulators` de `lib.mjs`, y la semilla. Un cambio en ellos se prueba también con ella.
- La cuenta de demo lleva la marca de acceso (`appAccess`), así los guiones suben adjuntos al emulador de Storage. Los archivos que suben (la foto de un comprobante, la de un cheque y un PDF) los arma `scripts/help/demoFiles.mjs`, inventados, y `attachFiles` (`lib.mjs`) los sube desde el modal de adjuntos.
- `scripts/help/guides/<guía>.mjs`: hace el flujo por la interfaz con clics reales y saca una captura por paso. Si un paso ya no existe en la pantalla, el guion falla y avisa que la guía quedó vieja; la pantalla al fallar queda en la carpeta temporal del sistema.
- `scripts/help/lib.mjs`: fecha fija (`page.clock`, 9 de octubre de 2026), tema claro, la versión del encabezado sin número, el mouse fuera de la zona, un borde (y un número, si son varios) sobre lo que hay que tocar, y el recorte del elemento o de varios a la vez. Guarda WebP (con `sharp`) en `public/help/<guía>/` y anota el ancho y alto en `imageSizes.json`. Regenerar una guía borra antes su carpeta.
- Las capturas **no se precargan**: `globIgnores: ['help/**']` en la PWA (`vite.config.js`). Cada una se baja al abrir su guía, y después queda en la caché del navegador.
