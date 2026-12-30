# Modelo de datos — Firestore (`hpdatabase`)

Sólo cabeceras de cada colección que la app está usando hoy. Tipos en notación informal: `string`, `number`, `bool`, `ts` (Timestamp), `ref→col` (id de doc en otra colección), `[]` (array), `{}` (objeto/map).

Convenciones comunes (todas las colecciones via `firestoreBase.createService`):
- `createdAt: ts`, `createdBy: string` (uid)
- `updatedAt: ts`, `updatedBy: string` (uid)

---

## Colecciones

### `faenas`
Lugar de trabajo (campo, predio).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | |
| `owner` | string? | el dueño del negocio al que se le presta el servicio, como título (`toTitleName`) |
| `counterparties` | `{ rut, name }[]`? | las contrapartes: el RUT (sin puntos, `"76123456-0"`, con el dígito verificador revisado) y la razón social (tal cual, es el nombre legal del SII) de cada empresa a la que se le presta el servicio. Casi siempre una, y ahí la razón social es opcional; con más de una, cada una la lleva (`counterpartiesError`, `utils/jobCounterparties.js`) |
| `notes` | string? | |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`. La copia que comparten las pantallas se pone al día con él (`listJobs`) |

### `subfaenas`
Subdivisión dentro de una faena (cuartel, sector). Los ciclos siempre cuelgan de una.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `faenaId` | ref→`faenas` | |
| `name` | string | |
| `counterpartyRut` | string? | la contraparte de la subfaena: el RUT de una de las `counterparties` de su faena, que trae la razón social. Vacío: sin elegir. Se elige cuando la faena tiene más de una |
| `notes` | string? | |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`. La copia que comparten las pantallas se pone al día con él (`listSubjobs`) |

### `cycles`
Período de trabajo en una subfaena. Contiene labores anidadas y la matriz de precios por día.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `faenaId` | ref→`faenas` | |
| `subfaenaId` | ref→`subfaenas` \| null | |
| `label` | string | prefijo + sufijo |
| `startDate` | string (YYYY-MM-DD) | |
| `status` | `"open"` \| `"closed"` | |
| `notes` | string? | |
| `days` | string[] | fechas YYYY-MM-DD |
| `labors` | `Labor[]` | embebido (ver abajo) |
| `dayPrices` | `{ [laborId]: { [date]: PriceEntry } }` | combos/tiers. En cosecha y trato, el día puede llevar `piso` (monto del piso del día) y, en cosecha, `floorByContainer` (`{ [envase]: monto }`, un piso por envase; ver `docs/labor-types.md`) |
| `dayNotes` | `{ [date]: string }` | anotación compartida del día, de antes de que cada labor tuviera la suya: la app solo la lee |
| `dayNotesByLabor` | `{ [laborId]: { [date]: string } }`? | anotación del día de cada labor (clic sobre la fecha del encabezado de la grilla) |
| `attachments` | `[{ id, name, path, contentType, size, uploadedAt, uploadedBy, uploadedByName, laborId, date }]`? | fotos y documentos de las anotaciones del día (la hoja de asistencia, por ejemplo), igual que en `commitments`: el archivo en Cloud Storage, en `path` (`cycles/{cycleId}/{id}-{name}`), y acá su ficha, con la labor (`laborId`) y el día (`date`, YYYY-MM-DD) que respalda. Quitar la labor borra sus archivos, y eliminar el ciclo (o su faena o subfaena), todos. Con el ciclo cerrado no se escribe |
| `summaryTotals` | `{ pagar, cobrar, at }`? | totales del resumen del ciclo, escritos por `CycleSummaryModal` al cerrarse (solo si cambiaron). Alimentan el margen por ciclo del Dashboard: van acá y no en `cycleSummaries` porque el Dashboard ya carga la lista de ciclos y así le salen gratis. Ausente en los ciclos cuyo resumen nunca se abrió. |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`. La copia que comparten las pantallas se pone al día con él (`listCycles`) |

`Labor` (embebido en `cycles.labors`):
- `id`, `name`, `type` (`cosecha` \| `trato` \| `tratoHE` \| `main` \| `supervision` \| `extra`)
- `laborGroupId?: ref→laborGroups` — hila esta labor con las de mismo tipo en otros ciclos de la misma subfaena (ej. "Poda" del ciclo pasado con "Poda" del actual). Opcional, aditivo — `workdays`/`payroll` siguen usando `cycleId`+`laborId` (el id local del ciclo) igual que siempre; esto no lo reemplaza.
- `workers: WorkerEntry[]` — referencias al trabajador, no solo RUT:
  - `rut`, `name` — `rut` es el id de la ficha (el RUT con que se creó), y es la clave con que la grilla la busca y con que se guardan sus jornadas (`workday.workerRut`). Una entrada vieja puede traer otro RUT de la persona, de antes de que corrigiera su cédula: lo que busca una ficha por el RUT de una entrada mira también el vigente y los anteriores (`utils/workerRut.js`)
  - `isTemp?: bool` — trabajador temporal: su ficha todavía espera el RUT (`worker.isTemp`). Es lo que la grilla mira para mostrar su fila sin RUT; el RUT se le asigna uniendo su ficha a la del trabajador real ("Asignar RUT")
  - `groupLeader?: string` — el líder de un temporal sin ficha (los demás lo tienen en `worker.groupLeader`)
  - `monthly?: bool` — sueldo mensual: las celdas pasan a checkbox de asistencia, workdays con `amount: 0` y `attendanceOnly: true`, excluidos de la nómina, badge "M". Se usa en labores al día (`main`, `supervision`, `extra`) y en `tratoHE`
- `baseDayDefault?`, `bonusManejo?`, `bonusSupervision?`, `overtimeRate?`

### `laborGroups`
Agrupación de labores a través de ciclos, scoped a una subfaena (puede haber varias por subfaena: Poda, Riego, etc.). Renombrar el grupo no reescribe retroactivamente el `name` de las labores ya vinculadas — cada ciclo conserva el nombre que tenía al crearse.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `subfaenaId` | ref→`subfaenas` | |
| `name` | string | |
| `active` | bool | |

### `worker` (singular en Firestore)
Trabajador. **DocId = rut con el que se creó** (ej. `12345678-9`, `12345678-B`) — pero
desde la migración "rut editable" (fase 1) ese id se trata como un **`workerId`
estable**: nunca se vuelve a tocar aunque el rut legal cambie después (Firestore
no soporta rename de doc id). El rut ACTUAL vive en el campo `rut`, editable —
arranca igual al id pero puede divergir (típico: trabajador con cédula de
extranjería provisoria `-B`/`-H` que después obtiene rut definitivo). Todo lo
que necesite identidad estable (agrupar workdays, nóminas, auditoría) debe usar
el id/workerId, nunca el campo `rut`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | `workerId` estable — rut de creación, no cambia nunca |
| `rut` | string | rut legal ACTUAL, editable (campo agregado en fase 1; workers viejos necesitan backfill, ver AdminConsole → "Backfill: campo rut en trabajadores") |
| `isTemp` | bool? | la ficha de un trabajador temporal: alguien que está trabajando y cuyo RUT todavía no llega. Su id es un `TEMP-*` en lugar de un RUT y su `rut` arranca igual, como el de cualquier ficha (`createTempWorker`, `services/workersService.js`). La crean el alta de la grilla del ciclo y la importación de la cosecha, para quien el archivo de la empresa trae con un RUT que no es un RUT; la de la importación guarda ese RUT en `fileAliases`. Sus jornadas no entran a ninguna nómina (`pendingTempWorkers`, `utils/tempWorkers.js`), y no se la puede elegir donde hace falta un RUT (`realWorkers`, `utils/workerMerge.js`): aparece en Trabajadores, esperando su RUT. Cuando el RUT llega, la ficha se une a la del trabajador real y queda con `mergedInto` |
| `rutHistory` | string[]? | los otros RUT de la persona: el que tenía al corregirse el RUT en la ficha (`WorkerEditModal`) y los de una ficha duplicada que se le unió (Unir fichas). Las búsquedas de sus jornadas y su resumen los incluyen (`workerKeys`), y la importación de cosecha calza con ellos |
| `name` | string | UPPERCASE típicamente |
| `email` | string? | |
| `bankDetails` | `[paymentRut, accountNumber, accountType, bankCode]` | tupla. accountType: 0 cta corriente, 1 cta vista, 3 cuenta RUT. bankCode `EFE` = efectivo. TeRRa guarda `accountNumber` solo con sus dígitos y sin los ceros de la izquierda (`cleanAccountNumber`, `utils/banks.js`); una ficha anterior, o una que escribió el escáner, puede traer guiones, puntos o espacios, y la nómina lo usa limpio (`payableAccountNumber`). En efectivo es un relleno (`EFECTIVO` o el RUT sin dígito) |
| `paymentName` | string? | el titular de la cuenta. Obligatorio cuando `paymentRut` es de otra persona (`paysToOtherPerson`, `utils/banks.js`); opcional si es el mismo RUT del trabajador. En efectivo no hay cuenta: la ficha lo guarda vacío y `paymentRut` es el RUT del trabajador |
| `groupLeader` | string[] | historial; `[0]` = actual (ej. `CHILENOS`, `EXTRANJEROS`) |
| `leadsGroup` | string? | el grupo de la lista de líderes que lidera esta ficha, en mayúsculas ("👥 Lidera el grupo" en la ficha). Un grupo lo lidera una sola ficha: al elegirlo, la que lo tenía queda en `""`. Su cuenta es la que copia "👥 Cuenta del líder" en la ficha de quien tiene ese líder (`leaderAccountOf`, `utils/leaderAccounts.js`). CHILENOS y EXTRANJEROS no son una persona y no se lideran (`GROUP_ONLY_LEADERS`) |
| `idQr` | string[] | códigos QR asignados |
| `fileAliases` | `{ rut, name }[]`? | cómo trae a la persona el archivo de cosecha de una empresa cuando no calza solo con la ficha: otro RUT (típico de un extranjero) o un nombre distinto (le dicen Patricio y la empresa lo trae como José). El RUT va sin puntos y el nombre, como viene en el archivo. Lo guarda **Importar cosecha** al elegir la ficha a mano y al crear una ficha temporal, y la importación siguiente calza sola con un RUT de la ficha o de esta lista si el nombre se parece al de la ficha o a uno guardado con ese RUT: una empresa puede reasignar un RUT (`matchFilePeople`, `utils/harvestImport.js`) |
| `mergedInto` | ref→`worker`? | la ficha a la que se unió esta, que era un duplicado (**Unir fichas**, `services/workerMergeService.js`). Es un borrado suave: la ficha queda para las nóminas y jornadas pagadas que la nombran, pero no aparece en las listas ni en los buscadores (`activeWorkers`, `utils/workerMerge.js`), y `findWorkerByRut` devuelve la otra. Sus RUT quedan en el `rutHistory` de la otra |
| `mergedAt`, `mergedBy` | ts, string? | cuándo y quién la unió |
| `address`, `commune` | string? | dirección y comuna; las piden las boletas de honorarios |
| `phone` | string? | teléfono, como se escribió |
| `sex` | `"male"` \| `"female"` \| `""` | lo piden los contratos |
| `nationality` | string? | texto libre ("Chilena") |
| `maritalStatus` | `"single"` \| `"married"` \| `"civilUnion"` \| `"divorced"` \| `"widowed"` \| `""` | |
| `birthDate` | string (YYYY-MM-DD)? | |
| `pensionFund` | string? | nombre de la AFP |
| `healthInsurance` | string? | "Fonasa" o el nombre de la Isapre |
| `updatedAt` | timestamp | lo pone el servicio en cada escritura de TeRRa. La lista de trabajadores del navegador se pone al día con él (`listWorkers`, `services/workersService.js`). El escáner con sesión también lo pone, con `updatedBy`. Lo que se escribe sin él (un escáner de una versión anterior, o una edición a mano en la consola de Firebase) entra con la carga completa, cada 30 días; un alta o una eliminación hecha en otro equipo, con el conteo de la siguiente puesta al día |

**Búsqueda**: `findWorkerByRut()` resuelve por **las dos vías** — primero el docId, y si no hay, por el campo `rut`. Un rut que se escribió en otro documento (`workday.workerRut`, `harvestWeights.rut`, items de nómina) puede ser cualquiera de los dos según cuándo se creó, así que buscar solo por docId pierde a los que corrigieron su cédula. Quien necesite **escribir** contra el trabajador encontrado tiene que usar el `.id` del doc devuelto, nunca el rut con el que buscó.

### `workdays`
Una fila por (cycleId × laborId × workerRut × date). Es la tabla "transaccional" de producción.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | compuesto: `${cycleId}__${laborId}__${rut}__${date}[__${comboKey}]` (ver `utils/cosechaCombos.js` → `workdayDocId`). El segmento de rut queda congelado con el valor que tenía el worker AL CREAR el workday — no se reescribe si el trabajador edita su rut después. |
| `cycleId` | ref→`cycles` | |
| `laborId` | string | id dentro de `cycles.labors` |
| `workerRut` | string | rut del trabajador AL MOMENTO de crear/editar este workday — puede quedar desactualizado si el trabajador edita su rut después |
| `workerId` | ref→`worker` (por id, estable) | agregado en fase 2 de la migración "rut editable"; es la forma correcta de unir con el worker, no `workerRut`. Workdays viejos (pre-migración) no lo tienen — fallback a `workerRut` en ese caso |
| `date` | string (YYYY-MM-DD) | |
| `qty` | number? | kilos / cantidad |
| `qualityX`, `containerY` | number? | ejes del combo (cosecha) |
| `amount` | number | $ calculado |
| `payrollId` | ref→`payrolls` \| null | tag al liquidar |
| `payrollTaggedAt`, `payrollTaggedBy` | ts, string? | |
| `paidAt`, `paidBy` | ts?, string? | sello al marcar pagado |
| `attendanceOnly` | bool? | `true` para asistencia de trabajador mensual (amount = 0, no entra al payroll) |
| `tiers` | `{ [tierKey]: { qty, amount } }` | trato multi-precio; suma con `getTratoTierTotals(wd)` |
| `overtimeHours`, `hasManejo`, `hasSupervision`, `extras` | number? / bool? | solo `tratoHE` |
| `pisoOnly` | bool? | `true` para workdays de piso: combo `_piso` (el del día) o `_piso_<envase>` (piso por envase, con `containerY`). `qty: 0`, `amount: pisoAmount`. Un doc por (worker × date × labor × piso). Solo trato/cosecha (el piso por envase, solo cosecha). Tag con `payrollId` igual que cualquier otro workday. |
| `harvestImported` | bool? | `true` en la producción y los pisos que escribió **Importar cosecha** (`services/harvestImportService.js`). Volver a importar las mismas fechas borra los importados de esas personas que ya no vienen; lo escrito a mano no se borra |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | la última escritura de `workdaysService` (la grilla, un pesaje editado en Pesajes QR) o de una escritura en lote (Importar cosecha, Limpiar labor, Unir fichas y lo que pasa por `writeWorkdays`, en `services/workdayBatches.js`: la cascada, mover jornadas de ciclo, el piso a todos y sincronizar Pesajes QR), que lo escribe en cada jornada, o de la nómina al etiquetarla, soltarla o marcarla pagada (`batchUpdateWorkdays`, `services/payrollsService.js`). Las copias por mes del Calendario se ponen al día con él (`syncWorkdayMonth`) |

### `workdayDeletions`
La marca de una jornada eliminada, para que las copias de jornadas del navegador (Nómina por ciclo y el Calendario por mes) la saquen sin releer el ciclo o el mes (`services/workdayDeletions.js`). Toda eliminación de jornadas de TeRRa la deja: `workdaysService.remove` y los lotes (`deleteWorkdayInBatch`: la grilla, Limpiar labor, Importar cosecha, Unir fichas, mover jornadas a otro ciclo y la eliminación en cascada de Faenas).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | el id de la jornada eliminada. Si se vuelve a eliminar, la marca se reescribe |
| `deletedAt` | ts | `serverTimestamp()`. Las copias traen las marcas desde su marca de tiempo, como `updatedAt` en `workdays` |
| `deletedBy` | string? | uid |
| `expiresAt` | ts | 30 días después. Para una política TTL de Firestore sobre este campo: las copias se releen enteras una vez por semana, así que una marca más vieja ya no sirve |

### `payrolls`
Nómina = lote de pago. Agrupa las jornadas de sus personas (`items[].workdayIds`) y `advanceIds`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | |
| `format` | string | el formato del archivo del banco configurado al generarla (`payrollConfig/main.bankFormat`, ej. `"pagoFacilBchile"`). Las nóminas anteriores dicen `"bchile"`, que es el mismo formato. Es solo un registro: las descargas usan el formato configurado al descargar |
| `status` | `"pending"` \| `"paid"` | binario. Una nómina con las transferencias pagadas y el efectivo debiendo sigue siendo `pending` |
| `paidAt` | string (ISO) \| null | |
| `bankPaidAt`, `bankPaidBy` | string (ISO)? / string? | **pago en dos tiempos**: salieron las transferencias pero el efectivo no. Es el flag que convierte el efectivo de esta nómina en *deuda* |
| `cashPaidRuts` | string[] | ruts de efectivo que ya cobraron sueltos; se descuentan de la deuda. NO estampan `paidAt` en sus workdays |
| `cycleIds` | string[] | refs a `cycles` |
| `cycleLabels` | snapshot | |
| `cycleDetails` | `{ id, label, faena…, firstDay, lastDay, laborIds? }[]` | `label`, `faenaName`, `subfaenaName`: los nombres al generar, que Recalcular pone al día. `firstDay`/`lastDay`: primer y último día que la nómina le paga al ciclo (de sus jornadas); se ponen al día al recalcular y al agregar. Las nóminas anteriores guardan el rango de `cycle.days` hasta que se recalculan. `laborIds`: qué labores del ciclo le pertenecen a la nómina (lo que Recalcular puede traer). Sin el campo = el ciclo entero; `[]` = solo días puntuales de personas, elegidos a mano al generar o con "+ Agregar persona". Sacar labores en el detalle las quita de la lista, y un ciclo que estaba entero pasa a llevar la lista de las que le quedan; sacar el ciclo entero lo quita de `cycleIds`, `cycleLabels` y `cycleDetails`. Ver "Agrandar" y "Achicar una nómina pendiente" en `docs/screens/payroll.md` |
| `items` | `PayrollItem[]` | snapshot por trabajador |
| `total`, `bankTotal`, `cashTotal` | number | |
| `workerCount`, `bankCount`, `cashCount` | number | |
| `workdayIds` | ref→`workdays`[]? | solo en las nóminas guardadas antes: la unión de `items[].workdayIds`. No se escribe ni se lee: las jornadas de la nómina son las de sus personas (`payrollWorkdayIdsOf`, `utils/payroll.js`), y solo una nómina cuyas personas no traen `workdayIds` usa esta lista. Sin ella, una nómina de 250 personas y 3.000 jornadas pesa ~460 KB en vez de ~680 |
| `advanceIds` | ref→`advances`[] | |
| `removedWorkerKeys` | string[]? | las personas que se sacaron de la nómina a mano (el ✕ de una persona o "✕ Sacar grupo"), por su ficha y su RUT (`workerKeysOf`, `utils/payrollRemoval.js`). Recalcular y "✎ Editar ciclos" no las vuelven a traer aunque tengan jornadas pendientes en sus labores, y la vista previa lo dice; "+ Agregar persona" la vuelve a admitir y la saca de la lista. Sin el campo, ninguna |
| `skippedAdvanceIds` | ref→`advances`[]? | los anticipos y bonos que la nómina deja fuera a propósito: la cuota desmarcada o lo bajado a $0 al generarla (`skippedAdvancesOf`), lo desmarcado al recalcularla y lo quitado desde "📋 Ver anticipos y bonos". Recalcular, "✎ Editar ciclos" y "+ Agregar persona" no los aplican solos (`holdReasonOf`, `utils/advanceSchedule.js`). Sin el campo, ninguno |
| `advanceTotal` | number | |
| `payoutCycleDetails` | `{ id, label, faenaId, faenaName, subfaenaId, subfaenaName }[]`? | los ciclos a los que se asocian las entregas de anticipos (`items[].payoutApplications[].cycleId`), con sus nombres al entregar. Pueden no estar en `cycleIds`. El resumen los usa para la fila de cada uno |
| `reviewedChecks` | `{ keys: string[], by, byName, at, place?, signatures? }[]`? | las alertas de la revisión de la nómina marcadas revisadas: una entrada por cada vez que alguien marcó, con las claves (`checkId|workerId`), su uid, su nombre (`signerName`), la hora ISO, dónde marcó (`place`: `"generate"` o `"detail"`) y la huella de lo que decía cada alerta (`signatures`: clave → huella, `alertSignature`). La última marca de una clave manda, y vale mientras la alerta diga lo mismo; una entrada sin `signatures` vale siempre. Lo escribe Generar con lo marcado en la vista previa, y el detalle de una nómina pendiente aplica cada cambio sobre lo guardado (`saveReviewChange`); sin nada marcado, la nómina no lo trae. Ver "Revisión de la nómina" en `docs/screens/payroll.md` |
| `payoutTotal` | number? | lo que la nómina entrega en anticipos (Σ `items[].payoutTotal`). Lo escriben las ediciones de la nómina (`recalcPayrollAggregates`) |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | toda escritura de `payrollsService` los pone. La copia que comparten Nómina y el Dashboard se pone al día con él (`listPayrolls`) |
| `attachments` | `[{ id, name, path, contentType, size, uploadedAt, uploadedBy, uploadedByName }]`? | adjuntos de la nómina (el comprobante de las transferencias, la cartola), igual que en `commitments`: el archivo en Cloud Storage, en `path` (`payrolls/{payrollId}/{id}-{name}`), y acá su ficha. Eliminar la nómina borra sus archivos |
| `updatedByName` | string? | quién hizo la última escritura: su alias o, sin alias, su correo (`signerName`, `services/signer.js`). Toda escritura de `payrollsService` lo pone, y el detalle lo muestra con `updatedAt`. Las nóminas escritas antes no lo tienen |

`PayrollItem` (embebido):
- `rut` (el campo real en código es `rut`, no `workerRut` a pesar de lo que sugiere el nombre del doc — mismatch histórico), `workerId` (agregado en fase 2, ref estable al worker), `workerName`, `bankDetails`
- `amount`, `advance`, `anticiposTotal`, `adelantosTotal` (**legacy: siempre 0** de acá en adelante; se sigue escribiendo solo para que los snapshots viejos se lean igual)
- `paymentRut`, `paymentName`, `accountNumber`, `bankCode`, `accountType`, `email`, `groupLeader`: los datos de cuenta y de grupo de la ficha al generar, al agregar a la persona o al recalcular. `paymentName` es el titular de la cuenta (`worker.paymentName`; vacío si la ficha no lo tiene) y el archivo del banco lo usa cuando la cuenta es de otra persona; las nóminas anteriores al campo no lo traen hasta que se recalculan. `accountNumber` va solo con sus dígitos y sin los ceros de la izquierda (`payableAccountNumber`, `utils/banks.js`; en efectivo, el relleno de la ficha); una nómina anterior puede traerlo como estaba en la ficha, el archivo del banco lo escribe limpio y Recalcular la pone al día como un cambio de "N° de cuenta"
- `byCycle: { [cycleId]: {...} }`
- `workdayIds: string[]`, `advanceIds: string[]`
- `payoutApplications: [{ advanceId, amount, cycleId, date, note }]` y `payoutTotal`: los anticipos que la nómina le entrega a la persona (se los paga) y su suma, que va al líquido: `amount = grossAmount − advance + bonus + payoutTotal`. `cycleId` es el ciclo al que se asocia la entrega, que puede no estar en la nómina; `date` y `note`, copia de los del anticipo al entregarlo. No están en `advanceIds`: la nómina no los descuenta. Quien entra solo por una entrega tiene `grossAmount: 0`, `byCycle: {}` y `workdayIds: []`

### `payrollConfig`
Configuración compartida de la nómina. **Un único doc `payrollConfig/main`**; sin él valen los valores por defecto. Lo cambia un admin desde Nómina → ⚙ Configuración (las reglas no distinguen el rol, igual que `commitmentConfig`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | siempre `"main"` |
| `bankFormat` | string | id del formato del archivo del banco (`utils/bankFormats.js`); por defecto `"pagoFacilBchile"`. Lo usan "🏦 Sólo Nómina" y la primera hoja del XLSX completo, también al volver a descargar una nómina anterior |

### `payrollSnapshots`
Snapshot JSON de cada nómina, separado del documento de `payrolls` para no engordar la lista. Lo escribe la app al generar la nómina, lo pone al día al editarla mientras está pendiente (sacar o agregar a una persona, Recalcular, "✎ Editar ciclos") y lo consume el **portal de trabajadores** (read-only) para construir su resumen. Las formas de cada parte salen de `utils/snapshotShapes.js` (`snapshotCycleOf`, `snapshotWorkdayOf`, `snapshotAdvanceOf`).

Este documento es la **cabecera**: todo menos las jornadas, que van en partes en `payrollSnapshotWorkdays`, así una nómina de temporada alta (3.000 jornadas, ~1,8 MB) no choca con el límite de 1 MiB de un documento. Cada escritura va en un lote, con la cabecera, sus partes y el borrado de las que sobran (`services/payrollSnapshotStore.js`); un cambio que no toca las jornadas escribe solo la cabecera. El cálculo de las partes, en `utils/snapshotParts.js`, con tests. Lo que se descarga, lo que muestra el detalle y lo que publica el portal es el JSON armado: la cabecera con `workdays` y sin `workdayParts`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | mismo id de la `payroll` (1:1) |
| `payrollId` | ref→`payrolls` | |
| `version` | number | `1` |
| `generatedAt` | string (ISO) | |
| `payroll` | object | la cabecera: `name`, `format`, `classification`, `status` y los totales (`total`, `bankTotal`, `cashTotal`, `workerCount`, `bankCount`, `cashCount`, `advanceTotal`, `bonusTotal`, `payoutTotal`) |
| `cycles` | array | cada ciclo de la nómina: su `id`, etiqueta, faena, subfaena y período (como `cycleDetails`, sin `laborIds`), más `labors` (id, nombre, tipo y su configuración de precios) y `dayPrices`. Al generar, las labores son las del ciclo; Recalcular y agregar a una persona las ponen al día y suman las que falten. Una labor que el ciclo ya no tiene queda |
| `workers` | `PayrollItem[]` | mismo shape que `payrolls.items` |
| `workdayParts` | number | cuántas partes de jornadas tiene en `payrollSnapshotWorkdays` (`0` sin jornadas). Un JSON guardado antes del campo no lo trae y lleva sus jornadas en `workdays`; pasa a partes la primera vez que se escribe |
| `workdays` | array | solo en un JSON sin `workdayParts`: las jornadas que paga, con su labor, fecha, cantidad y monto. En el JSON armado están siempre |
| `advances` | array | los anticipos y bonos que aplica |
| `createdAt`, `createdBy`, `updatedAt`, `updatedBy` | ts, string | |

> Se baja como `.json` desde el detalle de la nómina (📥 Descargar → JSON).

### `payrollSnapshotWorkdays`
Las jornadas del JSON de una nómina (`payrollSnapshots`), en partes de hasta ~600 KB (`PART_BYTES`, unas 1.000 jornadas). Se escriben y se borran en el mismo lote que la cabecera; nunca se leen sin ella, que dice cuántas son.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | `{payrollId}__{index}` |
| `payrollId` | ref→`payrolls` | |
| `index` | number | el orden de la parte, desde `0` |
| `workdays` | array | las jornadas de esta parte, con la forma de `snapshotWorkdayOf` y en su orden |

### `portalPayslips`
Fichas de los trabajadores en el portal de trabajadores: **una por persona y por nómina publicada**, en `portalPayslips/{rut}/payslips/{payrollId}`. El documento `portalPayslips/{rut}` no existe: es solo el camino. Las escriben y borran solo los jobs `publishPortal` y `unpublishPortal` (`functions/portal.js`); sin sesión se leen las fichas de un RUT, y listarlas entre RUT queda para un admin (`firestore.rules`). La Consola las cuenta como grupo (`payslips`).

Con la forma de una sola nómina publicada (`portalMeta/current` sin `payrolls`), la ficha va suelta en `portalPayslips/{rut}`, con los mismos campos. El primer `publishPortal` o `unpublishPortal` las pasa a la subcolección y las borra.
| Campo | Tipo | Notas |
|---|---|---|
| `{rut}` | string | RUT normalizado: sin puntos, en mayúsculas, con guion (`12345678-9`) |
| `id` (docId) | string | el id de la nómina, igual que `payrollId` |
| `payrollId` | ref→`payrolls` | la nómina de la ficha. Si no está en la lista de `portalMeta/current`, el portal no la muestra |
| `version`, `generatedAt` | | del snapshot |
| `payroll` | `{ name, status }` | vivos de `payrolls` al publicar |
| `workers` | `[PayrollItem]` | **un solo** trabajador, solo con `rut`, `name`, `groupLeader`, `bankCode`, `accountType`, `accountNumber` (**últimos 4 dígitos**), `grossAmount`, `advance`, `bonus`, `amount`, `byCycle`, `anticipoApplications` y `bonoApplications` |
| `cycles` | snapshot | solo los ciclos donde trabajó, sin `dayPrices` |
| `workdays` | snapshot | solo sus jornadas, con `workerRut` igual al `rut` de la ficha |
| `advances` | snapshot | solo sus anticipos y bonos |
| `publishedAt` | string (ISO) | |

### `portalMeta`
Un solo documento, `current`: la lista de las nóminas publicadas en el portal. Lo escriben los jobs `publishPortal` y `unpublishPortal`; se lee sin sesión.
| Campo | Tipo | Notas |
|---|---|---|
| `version` | number | `2` |
| `payrolls` | `[{ payrollId, name, status, generatedAt, workerCount, publishedAt }]` | las publicadas, de la más nueva a la más vieja por `generatedAt` (y, si falta, `publishedAt`). `name` y `status` son los de la nómina al publicarla; `generatedAt`, el del snapshot; `workerCount`, sus fichas |
| `updatedAt` | string (ISO) | la última vez que se publicó o retiró una |
| `updatedBy` | string | uid del admin |

Con la forma de una sola nómina, el documento trae en cambio `payrollId`, `version: 1`, `generatedAt`, `payroll: { name, status }`, `workerCount`, `publishedAt` y `publishedBy`. La app lo lee igual (`publishedPayrollsOf`, `utils/portalPublished.js`), y el primer job lo pasa a la lista.

### `portalIndex`
Los RUT publicados de cada nómina, para retirarla o volver a publicarla sin recorrer el portal entero. Uno por nómina publicada (id = `payrollId`). Lo escriben y borran los jobs del portal; lo lee solo un admin.
| Campo | Tipo | Notas |
|---|---|---|
| `payrollId` | ref→`payrolls` | |
| `ruts` | string[] | los `{rut}` de sus fichas en `portalPayslips` |
| `publishedAt` | string (ISO) \| null | |

### `interestLinks`
Atajos a herramientas externas mostrados en `/links`. CRUD con reordenamiento drag-and-drop.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `text` | string | etiqueta visible |
| `url` | string | URL normalizada (`https://...`) |
| `order` | number? | índice ascendente; sin valor → ordena al final alfabéticamente |

### `advances`
Anticipos (descuento) y bonos (suma) sobre la próxima nómina. El signo lo da `type`, no el monto: `amount` siempre es positivo.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `type` | `"anticipo"` \| `"bono"` | `anticipo` descuenta (sign −1), `bono` suma (+1). El legacy `"adelanto"` se normaliza a `"anticipo"` **al leer** (`normalizeAdvanceType`) — los docs viejos conservan ese valor en Firestore, no hubo backfill |
| `workerRut` | string | rut al momento de crear el anticipo |
| `workerId` | ref→`worker` (por id, estable) | agregado en fase 2; fallback a `workerRut` en anticipos viejos |
| `workerName` | string | snapshot |
| `amount` | number | total comprometido |
| `amountPaid` | number | denormalizado = Σ `payments[].amount`; el saldo es `advanceRemaining() = amount − amountPaid` |
| `payments` | `[{ payrollId, amount, paidAt }]` | append-only. **No queda ordenado por fecha**: revertir una nómina filtra entradas del medio (`restoreAdvancesFromPayroll`), así que para "última cuota" hay que tomar el MÁXIMO `paidAt`, nunca el último elemento |
| `date` | string (YYYY-MM-DD) | |
| `applyFrom` | string (YYYY-MM-DD) \| null | fecha de inicio: "Descontar desde" en un anticipo, "Pagar desde" en un bono. Una nómina que se arma, se recalcula o se agranda antes de esa fecha no lo aplica sola; Recalcular lo ofrece sin marcar (`isDeferred`, `utils/advanceSchedule.js`). Sin el campo, se aplica en la próxima nómina |
| `note` | string? | |
| `status` | `"pending"` \| `"partial"` \| `"applied"` \| `"cancelled"` | `partial` = `amountPaid > 0` pero menor a `amount`; sigue siendo cobrable. Los docs legacy sin `status` se tratan como `pending` |
| `installments` | `{ count, amount, cadence }` \| null | plan de cuotas, **solo para `anticipo`**. Se fija al crear y no se edita después (para cambiarlo hay que borrar y recrear). `amount = Math.ceil(total/count)` — ceil a propósito: `count` cuotas siempre cubren el total y la última queda más chica sola, sin llevar la cuenta de en qué cuota va. `cadence` (`porPago` \| `quincenal` \| `mensual`) es una **etiqueta informativa, no un gate por fecha**: no hay cron en la app, el admin confirma a mano qué cuotas entran al generar cada nómina |
| `appliedPayrollId` | ref→`payrolls` \| null | última nómina que lo tocó (legacy — el detalle real vive en `payments[]`) |
| `appliedAt`, `appliedBy` | ts?, string? | |
| `payoutPayrollId` | ref→`payrolls` \| null | la nómina que **entrega** el anticipo (se lo paga a la persona). El anticipo sigue `pending` hasta que otra nómina lo descuente; quitar la entrega, sacar a la persona o eliminar esa nómina lo deja en `null` |
| `payoutCycleId` | ref→`cycles` \| null | el ciclo al que se asocia la entrega |
| `payoutAt` | string (ISO) \| null | cuándo se marcó la entrega |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`: el servicio y, a mano, las escrituras en lote de una nómina (descontar, soltar, fijar lo descontado, entregar y quitar la entrega). La copia que comparten Anticipos y Nómina se pone al día con él (`listAdvances`) |

> **Ojo con los filtros**: `pending` y `partial` van juntos en el bucket "Pendientes" (`Advances.jsx` → `STATUS_BUCKET`, y `listPendingForWorkers()`). Un parcial que quede fuera de ese bucket desaparece de la vista sin que su saldo deje de existir.

### `employers`
Empresas empleadoras de los contratos y los honorarios (Transporte HP, Frutos La Aguada…). Lista propia, aparte de las `companies` de Facturación. La app la lee como lista sincronizada (`listEmployers`), igual que los mandantes (`listPrincipals`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | |
| `rut` | string | normalizado `"76123456-7"` |
| `enabled` | bool | un empleador desactivado no se ofrece para períodos nuevos |

### `principals`
Empresas mandantes: aquellas para las que se presta el servicio. Cada período de contrato u honorarios puede llevar una, y con eso se filtran los contratos y se arman las listas de un solo mandante. Lista propia, con los campos de `employers` más la dirección y la comuna, que piden los contratos.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | |
| `rut` | string | normalizado `"76123456-7"` |
| `address`, `commune` | string? | dirección y comuna, como se escribieron |
| `enabled` | bool | un mandante desactivado no se ofrece para períodos nuevos |

### `employments`
Un período de contrato o de honorarios de un trabajador con un empleador. El historial de una persona es la lista de sus períodos; "sin nada" es no tener ninguno vigente.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `workerId` | ref→`worker` (por id, estable) | |
| `workerRut`, `workerName` | string | copia al crear, para mostrar sin cruzar con `worker` |
| `type` | `"contract"` \| `"fees"` | contrato u honorarios |
| `employerId` | ref→`employers` | |
| `principalId` | ref→`principals` \| `""` | el mandante. `""` o sin el campo: sin mandante. Se elige al contratar, en la ficha o en bloque desde Contratos (`setPrincipal`) |
| `startDate` | string (YYYY-MM-DD) | |
| `endDate` | string (YYYY-MM-DD) \| `""` | `""` = sin término. Con una fecha futura (plazo fijo) sigue vigente hasta ese día. **Vigente en `d`**: `startDate <= d` y (`endDate` vacío o `endDate >= d`) |
| `endReason` | `"jobEnd"` \| `"companyNeeds"` \| `"resignation"` \| `"mutualAgreement"` \| `"other"` \| null | término de faena, necesidad de la empresa, renuncia, mutuo acuerdo |
| `settlementStatus` | `"pending"` \| `"requested"` \| `"done"` \| null | el finiquito; solo en contratos terminados. Terminar un contrato lo deja en `pending` |
| `settlementRequestedAt`, `settlementDoneAt` | string (YYYY-MM-DD)? | cuándo se pidió al contador y cuándo quedó listo |
| `notes` | string | |
| `updatedAt`, `updatedBy` | timestamp, string | los ponen el servicio y las acciones en lote en cada escritura. La lista sincronizada de períodos (`listEmployments`, `services/employmentsService.js`) se pone al día con él |

> **Dos períodos de una persona no se cruzan** (`employmentError`, `utils/employment.js`): su estado en una fecha es uno solo. La app no consulta por campo: lee la colección como lista sincronizada y filtra la copia (`openFrom`, `settlementsSince`, `employmentsOf`).

### `feeLists`
Una lista de boletas de honorarios: las personas a honorarios con un empleador en un rango de fechas, con sus días y montos. Es un registro: guarda la tarifa, los datos de cada persona y los montos tal como estaban al generarla.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `employerId`, `employerName` | ref→`employers`, string | el nombre, copiado al generar |
| `principalId`, `principalName` | ref→`principals`, string | la lista de un solo mandante, con el nombre copiado al generar. `""`: todos los mandantes |
| `from`, `to` | string (YYYY-MM-DD) | el rango de las jornadas |
| `dailyNet` | number | líquido por día con que se generó |
| `withholdingRate` | number | retención de la boleta (0,1525 = 15,25%) |
| `items` | `[{ workerId, rut, name, faenaId, faenaName, days, dates, net, withholding, gross, address, commune, issued, folio, issuedAt }]` | una fila por persona y faena. `dates`: `[{ date, amount }]`, las fechas trabajadas con lo ganado cada día (todas sus jornadas del día; `[]` si se sumó a mano; las listas anteriores no lo tienen). Bruto por día = `round(dailyNet / (1 − withholdingRate))`; bruto = días × eso; retención = bruto − líquido (`feeAmounts`, `utils/employment.js`). `issued`, `folio` e `issuedAt`: la boleta emitida |
| `totals` | `{ people, days, gross, withholding, net, issued, count }` | denormalizado de `items` (`feeListTotals`), para la lista de la pestaña |

### `contributionLists`
Una lista de imposiciones para el contador: por empleador y mes, los días imponibles de cada persona con contrato, por faena (el centro de costo), con lo ganado esos días, el sueldo y el bono. Es un registro: guarda las filas como estaban al generarla.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `employerId`, `employerName` | ref→`employers`, string | el nombre, copiado al generar |
| `principalId`, `principalName` | ref→`principals`, string | la lista de un solo mandante, con el nombre copiado al generar. `""`: todos los mandantes |
| `month` | string (YYYY-MM) | |
| `dailyBase` | number | el mínimo por día con que se calculó el sueldo (el indicador `dia`, que se puede cambiar para la lista) |
| `items` | `[{ workerId, rut, name, faenaId, faenaName, days, dates, earned, baseSalary, bonus, request, endDate, endReason }]` | una fila por persona y faena; quien tuvo contrato y no trabajó va con `faenaId: ""` y 0 días. `dates`: `[{ date, amount }]`, las fechas trabajadas con lo ganado cada día; `earned`, su suma. `baseSalary` = días × `dailyBase` y `bonus` = lo ganado por sobre eso, 0 si ganó menos (`contributionPay`, `utils/employment.js`). Las listas anteriores no traen `dates`, `earned`, `baseSalary` ni `bonus`. `request`: `"payslip"` (liquidación) o `"payslipAndSettlement"` (liquidación y finiquito, si el contrato terminó ese mes, con `endDate` y `endReason`) |
| `totals` | `{ people, days, count, settlements, earned, baseSalary, bonus }` | denormalizado de `items` (`contributionTotals`) |
| `sentAt` | string (YYYY-MM-DD) \| `""` | cuándo se marcó enviada al contador |

### `employmentConfig`
Configuración de contratos y honorarios. Un solo documento, `main`.
| Campo | Tipo | Notas |
|---|---|---|
| `feeDailyNet` | number | líquido por día de una boleta de honorarios (por defecto 18.452) |
| `feeWithholdingRate` | number | retención de la boleta (por defecto 0,1525, la de 2026) |

### `carriers`
Transportistas (propios o contratados).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `alias`, `name` | string | |
| `type` | `"own"` \| `"contracted"` | |
| `defaultRate` | number | |
| `vehicles` | `[{alias, plate?, capacity?, notes?}]` | |
| `notes` | string? | |
| `bank` | `{ holderRut, holderName, bankCode, accountType, accountNumber, email }` \| null | a quién se le transfiere: RUT del titular sin puntos, banco y tipo de cuenta con los códigos de `utils/banks.js` (`accountType` number, como en `worker.bankDetails`), número (solo con sus dígitos y sin los ceros de la izquierda, `cleanAccountNumber`) y correo para el aviso. Sin titular, se transfiere a nombre del transportista. `null` = sin datos bancarios. Se edita en la ficha del transportista (`cleanCarrierBank`, `utils/carrierBank.js`) |
| `active` | bool | soft delete |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`, también desactivar y reactivar. La copia que comparten las pantallas se pone al día con él (`carriersService.listAll`) |

### `transports` (vueltas / viajes)
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `carrierId` | ref→`carriers` | |
| `vehicleAlias` | string | |
| `cycleId` | ref→`cycles` | |
| `faenaId`, `subfaenaId` | ref \| null | |
| ~~`laborId`~~ | — | **No llega a Firestore.** `TripEditModal` lo pide y lo manda en el payload, pero `normalizeTrip()` (transportsService.js) no lo copia al doc, así que nunca se escribe ni lo lee nadie. Hoy es una entrada de usuario que se descarta en silencio: o se saca del form, o se agrega a `normalizeTrip`. |
| `date` | string (YYYY-MM-DD) | |
| `kind` | `"regular"` \| `"approach"` | |
| `qty`, `rate`, `amount` | number | `amount = qty * rate` |
| `lugar`, `destino` | string? | |
| `personCount` | number? | |
| `notes` | string? | |
| `status` | `"pending"` \| `"paid"` | una vuelta `paid` queda congelada: `tripsService.update`/`remove` la rechazan |
| `paymentId` | ref→`transportPayments` \| null | null = "vuelta suelta", disponible para entrar a un resumen nuevo |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | toda escritura de `transportsService` los pone. La copia del navegador se pone al día con él (`listTrips`) |

### `transportPayments`
Resumen de pago a un transportista (lote de `transports`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `carrierId` | ref→`carriers` | |
| `periodFrom`, `periodTo` | string (YYYY-MM-DD) \| null | **snapshot del rango con que se creó el resumen**; no se recalcula al agregarle vueltas después, así que puede quedar más angosto que las fechas reales de `tripIds` |
| `groupBy` | `"day"` \| ... | |
| `tripIds` | ref→`transports`[] | |
| `total` | number | **denormalizado** = Σ `amount` de las vueltas vivas. Lo mantiene el servicio (`recalcPaymentTotal`), no las pantallas — ver "Totales denormalizados" abajo |
| `attachments` | `[{ id, name, path, contentType, size, uploadedAt, uploadedBy, uploadedByName, abonoId? }]`? | adjuntos del resumen, igual que en `commitments`: el archivo en Cloud Storage, en `path` (`transportPayments/{paymentId}/{id}-{name}`), y acá su ficha. `abonoId` = el abono que respalda; `null` o ausente = del resumen (quitar un abono deja sus archivos con `abonoId: null`). Se escribe también con el resumen pagado. Eliminar el resumen borra sus archivos |
| `abonos` | `[{ id, amount, date, notes, carrierPayrollId, createdAt, createdBy, updatedAt?, updatedBy? }]` | pagos parciales antes de marcar el resumen 100% pagado. `carrierPayrollId` es la nómina de transporte que lo escribió, o `null` si se cargó a mano; revertir esa nómina saca solo los suyos. El pendiente se calcula en cliente (`total − Σ abonos`); **no** descuenta de `total`. `updatedAt`/`updatedBy` aparecen cuando un abono se corrige (`updateAbono`), que conserva su `id` y su `createdAt` |
| `payrollId` | ref→`transportPayrolls` \| null | null = resumen "suelto", disponible para entrar a una quincena |
| `status` | `"pending"` \| `"paid"` | `paid` congela el doc: no se recalcula ni se edita, salvo sus `attachments` |
| `paidAt`, `paidBy` | ts?, string? | |
| `notes` | string? | |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | toda escritura de `transportsService` los pone. La copia del navegador se pone al día con él (`listTransportPayments`) |

### `transportPayrolls` (quincenas)
Agrupa N `transportPayments` de **varios** transportistas para pagar en bloque. Relación 1:N estricta: un resumen pertenece a una quincena o a ninguna.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | obligatorio (ej. "Primera Quincena Agosto") |
| `periodFrom`, `periodTo` | string (YYYY-MM-DD) \| null | referencial: el agrupamiento es lógico, no un filtro estricto por fecha |
| `paymentIds` | ref→`transportPayments`[] | |
| `total` | number | **denormalizado** = Σ `total` de sus resúmenes (`recalcFortnightTotal`) |
| `status` | `"pending"` \| `"paid"` | |
| `paidAt`, `paidBy` | ts?, string? | |
| `notes` | string? | |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | toda escritura de `transportsService` los pone. La copia del navegador se pone al día con él (`listFortnights`) |

> **Cascada de pago**: marcar la quincena pagada marca cada resumen y cada vuelta de cada resumen. Marcar un item suelto marca solo ese resumen y sus vueltas — la quincena sigue `pending` hasta que se marque explícitamente. Revertir hace la cascada inversa.

### `carrierPayrolls` (nóminas de transporte)
Un pago a varios transportistas: lo que se transfiere o se paga con cheque, y sobre qué resúmenes aterriza. La quincena agrupa lo que se debe de un período; la nómina, lo que se paga y cuándo.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | obligatorio; se guarda como título (`toTitleName`) |
| `periodFrom`, `periodTo` | string (YYYY-MM-DD) \| null | referencial, como en las quincenas |
| `format` | string | el formato del archivo del banco configurado al generarla (`payrollConfig/main.bankFormat`, el mismo de las nóminas de trabajadores). Es solo un registro: las descargas usan el formato configurado al descargar |
| `items` | `CarrierPayrollItem[]` | una fila por transportista |
| `total`, `bankTotal`, `chequeTotal` | number | **denormalizados** = Σ `items[].amount`, en total y por forma de pago. Los calcula el servicio desde las filas |
| `carrierCount` | number | cuántas filas |
| `fortnightIds` | ref→`transportPayrolls`[] | de qué quincenas salió; referencial, una nómina puede pagar resúmenes de varias o de ninguna |
| `status` | `"pending"` \| `"paid"` | `paid` cuando todas sus filas están pagadas |
| `bankPaidAt`, `bankPaidBy` | string (ISO)? / string? | salieron las transferencias y los cheques siguen sin entregarse, como en una nómina de trabajadores |
| `paidAt`, `paidBy` | string (ISO)? / string? | |
| `notes` | string? | (`unshout`) |
| `attachments` | `[{ id, name, path, contentType, size, uploadedAt, uploadedBy, uploadedByName }]`? | la cartola o el comprobante, igual que en `commitments`: el archivo en Cloud Storage, en `path` (`carrierPayrolls/{id}/{attachmentId}-{name}`), y acá su ficha |
| `createdAt`, `createdBy` | ts, string? | |
| `updatedAt`, `updatedBy` | ts, string? | toda escritura los pone. La copia del navegador se pone al día con él (`listCarrierPayrolls`) |
| `updatedByName` | string? | quién hizo la última escritura: su alias o, sin alias, su correo (`signerName`) |

`CarrierPayrollItem` (embebido):
- `carrierId` (ref→`carriers`), `carrierName`: el nombre al generar
- `method`: `"bank"` (transferencia, entra al archivo del banco) o `"cheque"` (no entra y se marca pagada por su cuenta, como el efectivo de una nómina de trabajadores)
- `bank`: solo en `method: "bank"`. `{ holderRut, holderName, bankCode, accountType, accountNumber, email }`, copia de `carriers.bank` al generar, porque el archivo del banco se arma con eso y la ficha puede cambiar después
- `cheque`: solo en `method: "cheque"`. `{ bankCode, chequeNumber, dueDate }`, que se anotan al marcar la fila pagada, que es cuando se escribe el cheque. Son solo registro: la nómina no escribe nada en `commitments`
- `paymentIds` (ref→`transportPayments`[]): los resúmenes que la fila paga, cuando al generarla se eligieron algunos. Vacío significa toda la deuda del transportista, que es lo habitual: el reparto recorre entonces sus resúmenes abiertos al momento de pagar
- `pending`: lo que suman los resúmenes que la fila paga, al generarla (toda su deuda, si los paga todos: `carrierDebtOf`, `utils/carrierPayment.js`)
- `amount`: lo que se le paga, mayor a 0 y nunca más que `pending`
- `paidAt`, `paidBy`: cuándo se pagó esa fila. Las de transferencia se sellan juntas al salir las transferencias; las de cheque, una a una
- `applications`: `[{ paymentId, amount, kind, abonoId }]`, dónde aterrizó la plata de la fila, con `kind` `"settle"` (cerró el resumen) o `"abono"` (lo dejó pendiente) y el id del abono que escribió en él. Se llena al pagar la fila y es lo que permite revertirla: deshacerla reabre los resúmenes que cerró y saca esos abonos, no los que se cargaron a mano. El reparto es de `utils/carrierPayment.js`: del resumen más antiguo al más nuevo, sobre los que nombra `paymentIds` o, si no nombra ninguno, sobre todos los que el transportista tiene abiertos

> **Pagar una fila escribe en los resúmenes del transportista**: un abono por cada uno de los que paga que alcanza, y la marca de pagado en los que cubre enteros, con la cascada a sus vueltas. El abono va antes que la marca, porque un resumen pagado está congelado. Una fila solo se paga si el transportista todavía debe lo que dice: si entre generar y pagar su deuda bajó, la fila no se paga y lo dice.

### `companies`
Empresas (emisoras/receptoras) del módulo de Facturación. Multi-empresa: el usuario elige cuál opera y se persiste en `localStorage`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `rut` | string | normalizado `"76123456-7"` (`normalizeRut`) |
| `razonSocial` | string | |
| `alias` | string | display; default = `razonSocial` |
| `enabled` | bool | |

La **app de asistencia** la lee (cualquier cuenta con perfil, también una de terreno): la razón social y el RUT van en el pie de la imagen de la planilla, y no se escriben en el código. Escribirlas sigue siendo cosa de Facturación.

### `dteDocuments`
Documento tributario electrónico (factura / boleta / NC / etc.) importado del **RCV del SII**. **DocId determinístico** (`buildDteDocId`) para que reimportar el mismo período sea idempotente:
- ventas: `{companyId}_V_{tipo}_{folio}`
- compras: `{companyId}_C_{rutProveedorNumérico}_{tipo}_{folio}`

| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | determinístico (ver arriba) |
| `companyId` | ref→`companies` | empresa dueña |
| `companyAlias` | string | snapshot |
| `kind` | `"venta"` \| `"compra"` | detectado del header del CSV |
| `tipo` | number | código DTE del SII (33, 34, 61, 112, …) |
| `tipoLabel` | string | label legible (`dteTypeLabel`) |
| `folio` | number | |
| `fechaEmision` | string (YYYY-MM-DD) | |
| `periodo` | string (YYYY-MM) | derivado de `fechaEmision`; clave de filtro/agrupación (incl. tab Resumen) |
| `rutEmisor`, `razonSocialEmisor` | string | en ventas el emisor somos nosotros |
| `rutReceptor`, `razonSocialReceptor` | string | en compras el receptor somos nosotros |
| `exento`, `neto`, `iva`, `otrosImpuestos`, `total` | number | montos. **NCs (61/112) restan con signo** en los totales de la UI |
| `otroImpuestoCodigo` | number? | "Código Otro Impuesto" del RCV (**28/35/271/272 = combustible**) |
| `otroImpuestoCategory` | string? | `combustible` \| `alcohol` \| `tabaco` \| `bebidas` \| `otros` |
| `source` | `"sii_import"` | |
| `sourceFile` | string | filename original del CSV |
| `paymentStatus` | `"unpaid"`\|`"paid"`\|`"net_only"`\|`"factored"`\|`"cancelled"` | default `unpaid` al importar; **preservado al reimportar**. Lo cambia Facturación: en el listado, en el detalle o en Pendientes, donde también se marcan varias de una vez (`setPaymentStatusMany`, `services/dtePaymentStatus.js`) |
| `paymentStatusSetAt`, `paymentStatusSetBy` | ts, string? | cuándo y quién cambió `paymentStatus` por última vez |
| `amountPaid` | number | denormalizado = `Σ payments[].amount` |
| `payments` | `Payment[]` | abonos (ver abajo) |
| `notes` | string? | notas editables / auditoría de anulación por NC |
| `importedAt`, `importedBy` | ts, string? | sello del import (writeBatch chunks de 450) |
| `updatedAt`, `updatedBy` | ts, string? | la última escritura: la importación y cada cambio desde Facturación (pago, abonos, notas, centro de costo, también el estado de varias de una vez). La copia que comparten Facturación y el Dashboard se pone al día con él (`listDteDocuments`) |

`Payment` (embebido en `dteDocuments.payments`):
- `id` (local), `date` (YYYY-MM-DD), `kind` (`abono` \| `neto` \| `iva` \| `total`), `amount: number`, `notes: string`
- **Invariante**: `Σ amount ≤ total` (validado al guardar).

### `costCenters`
Centros de costo **ficticios** del Libro de Facturación — catálogo global (compartido entre empresas) para etiquetar a mano documentos que no calzan con la agrupación por proveedor (ej. "Arriendo", "Mantención"). "Combustibles" no vive acá: se deriva 100% del código de otro impuesto del SII.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `label` | string | |
| `emoji` | string \| null | |

### `informalExpenses`
Gastos sin respaldo tributario (sin factura/boleta, o con boleta nunca ingresada al SII). **Puramente informativos**: no son `dteDocuments`, no se mezclan con la data fiscal y solo se muestran dentro de la vista de un centro de costo.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `costCenterId` | ref→`costCenters` | |
| `companyId` | ref→`companies` \| null | opcional: gasto sin empresa asignada |
| `date` | string (YYYY-MM-DD) | |
| `amount` | number | |
| `detail` | string | |

### `informalInvoices`
Una factura informal: lo que se le cobra a un cliente sin un documento del SII. **No son `dteDocuments`**: no entran en los libros de compra y venta, el IVA, el Resumen ni la Proyección. Se cobran en la pestaña ⏳ Pendientes de Facturación, en su propia sección. La copia que comparten Facturación y el resumen del ciclo es una lista sincronizada (`listInformalInvoices`, `services/informalInvoicesList.js`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `companyId` | ref→`companies` | la empresa que cobra, elegida a mano en el formulario |
| `jobId` | ref→`faenas` | obligatoria |
| `subjobId` | ref→`subfaenas` \| null | |
| `cycleId` | ref→`cycles` \| null | el ciclo del cobro; el resumen del ciclo en modo Cobrar lo trae y abre la del ciclo si ya tiene una (sin contar las anuladas) |
| `clientRut` | string | el RUT del cliente sin puntos (`"76123456-0"`), o vacío. El formulario lo sugiere desde la contraparte de la subfaena o de la faena |
| `clientName` | string | el nombre o la razón social del cliente, tal cual; sin contraparte, el formulario sugiere el dueño de la faena. Lleva al menos el nombre o el RUT |
| `date` | string (YYYY-MM-DD) | |
| `amount` | number | CLP, siempre **sin IVA** |
| `detail` | string | lo que se cobra (`unshout`) |
| `paymentStatus` | `"unpaid"` \| `"paid"` \| `"cancelled"` | como en una factura. Sigue a los abonos (`informalStatusAfter`, `utils/informalInvoices.js`): los que cubren el monto la dejan pagada, y una pagada por sus abonos vuelve a no pagada si dejan de cubrirlo |
| `paymentStatusSetAt`, `paymentStatusSetBy` | ts, string | al cambiar el estado |
| `payments` | `{ id, date, kind, amount, notes, recordedAt }[]` | los abonos; `kind` es `"abono"` o `"total"`. Su suma no supera `amount` |
| `amountPaid` | number | la suma de `payments`, guardada |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura pone `updatedAt` |

### `commitments`
Un vencimiento de la pantalla **Cheques y pagos**: un cheque emitido o recibido, un pago comprometido, una cuota de crédito o un mes de un pago recurrente. De acá sale el correo diario de avisos (`functions/commitments.js`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId; `chq_{banco}_{N°}` si vino de la planilla de cheques (reimportar no duplica); `{seriesId}_{dueDate}` si lo generó una serie |
| `kind` | `"chequeIssued"` | `"chequeReceived"` | `"payment"` | `"installment"` | `"personalDebt"` | `chequeReceived` es plata que entra; el resto, plata que sale. `personalDebt` (deuda personal) es un pago único o, en cuotas, una serie como la de un crédito |
| `dueDate` | string (YYYY-MM-DD) | fecha del cheque o del vencimiento; es la que dispara los avisos |
| `issueDate` | string | opcional, solo cheques |
| `amount` | number | CLP; el monto original del vencimiento |
| `vat` | `"included"` | `"none"`? | si el monto trae IVA ("IVA incluido") o no ("Sin IVA"), en todo lo que no es cheque; sin el campo vale `"included"`, y un cheque no lo lleva. El monto es siempre lo que se paga: con IVA incluido, el neto es `amount / 1,19` redondeado al peso y el IVA lo que falta (`splitVat`, `utils/commitments.js`) |
| `extra` | number? | lo que se pagó por sobre `amount` (interés por atraso u otro recargo), en cualquier tipo. Se anota al marcar pagado y vuelve a `0` al pasar a cualquier otro estado; solo cuenta con `status: "paid"` (`extraOf`). Lo pagado es `amount + extra` |
| `counterparty` | string | beneficiario, quien entrega el cheque o acreedor (`toTitleName`) |
| `concept`, `notes` | string | (`unshout`) |
| `bank` | string | código de `utils/banks.js`, o el texto de la planilla si no se reconoció; vacío fuera de cheques |
| `chequeNumber` | string | vacío fuera de cheques |
| `companyId` | ref→`companies` | null | cuenta / empresa |
| `companyLabel` | string | la empresa como venía en la planilla cuando no calzó con `companies` |
| `status` | `"pending"` | `"postponed"` | `"protested"` | `"paid"` | `"cancelled"` | **"vencido" no se guarda**: es `pending` con `dueDate` pasada. `postponed` (aplazado): ya venció, se sigue debiendo y no tiene fecha de pago. `protested`: cheque rechazado por el banco, se sigue debiendo (o cobrando). Lo aplazado va en el correo de avisos junto a los próximos vencimientos, pero por sí solo no lo genera; lo protestado no va. "Reprogramar" los devuelve a `pending` con un `dueDate` nuevo |
| `paidAt` | string (YYYY-MM-DD) | fecha en que se cobró o pagó; `""` si no |
| `partialPayments` | `[{ id, date, amount, notes, groupId?, groupTotal?, createdAt, createdBy }]`? | abonos (pagos parciales) de una deuda personal o un pago comprometido. Lo que falta pagar de algo abierto es `amount` menos su suma (`remainingOf`), y es lo que cuentan los totales, el informe y el correo. Un abono a toda la deuda se reparte entre sus cuotas abiertas, de la más antigua a la más nueva, y cada parte lleva el mismo `groupId` (y en `groupTotal` el abono completo); se quita entero |
| `closedByPartials` | bool? | `true` si quedó `paid` porque los abonos cubrieron el monto (con `paidAt` = fecha del último abono): quitar un abono lo devuelve a `pending`. Si se marcó pagado a mano es `false`, y sus abonos no se quitan sin volverlo antes a pendiente |
| `attachments` | `[{ id, name, path, contentType, size, uploadedAt, uploadedBy, uploadedByName }]`? | adjuntos: fotos, imágenes y PDF, de hasta 10 MB. El archivo está en Cloud Storage, en `path` (`commitments/{commitmentId}/{id}-{name}`); acá va solo su ficha, así que la lista no cuesta lecturas extra. `uploadedAt` es un ISO, `uploadedBy` el uid y `uploadedByName` el nombre con que firma (`signerName`). Una foto se guarda ya achicada (JPEG, 1.600 px el lado más largo). Eliminar el vencimiento borra sus archivos. Los respaldos en JSON no traen los archivos |
| `seriesId` | ref→`commitmentSeries`? | si lo generó un crédito o un pago recurrente |
| `installment` | `{ n, of }` | null | número de cuota; `null` en un pago recurrente |
| `source` | `"excel_import"`? | solo lo importado de la planilla |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`, también la función diaria al generar un vencimiento (`createdBy` y `updatedBy` en `null`). La copia que comparten Cheques y pagos y el Dashboard se pone al día con él (`listCommitments`); un vencimiento escrito sin él entra porque el conteo deja de calzar |

### `commitmentSeries`
Un crédito en cuotas (`kind: "installment"`), una deuda personal en cuotas (`kind: "personalDebt"`) o un pago recurrente mensual (`kind: "payment"`). Los vencimientos son docs propios de `commitments`, con el mismo `kind` de la serie; la serie solo los genera.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `kind`, `counterparty`, `concept`, `notes`, `amount`, `companyId`, `vat` | | se copian a cada vencimiento, también los que genera la función diaria en un recurrente. En un recurrente, `amount` es el de los vencimientos que se generen de ahí en adelante y cambia al ajustar el monto de la serie |
| `frequency` | `"monthly"` | |
| `firstDate` | string (YYYY-MM-DD) | primer vencimiento; los siguientes caen el mismo día de cada mes (recortado al largo del mes) |
| `dayOfMonth` | number? | solo recurrentes: el día de pago, si se cambió después de crear la serie ("Ajustar todos los vencimientos"). Sin el campo, vale el día de `firstDate` |
| `count` | number | null | cuotas de un crédito (se crean todas al principio); `null` = pago recurrente sin término |
| `active` | bool | `false` al detener un recurrente: se borran sus pendientes futuros y no se generan más |
| `generatedUntil` | string (YYYY-MM-DD)? | solo recurrentes: hasta dónde se generaron vencimientos. La función diaria lo extiende a hoy + 60 días; un vencimiento que alguien eliminó antes de esa fecha no se vuelve a crear. Al ajustar la serie se adelanta al último vencimiento, si quedó más allá, para no generar dos veces el mismo mes |

### `commitmentConfig`
Un único doc `main` con la configuración de los avisos por correo.
| Campo | Tipo | Notas |
|---|---|---|
| `recipients` | string[] | correos en minúscula |
| `offsets` | number[] | días de anticipación, de mayor a menor (default `[3, 1, 0]`) |
| `includeOverdue` | bool | repetir cada día los vencidos sin marcar |
| `sender` | string | cuenta Gmail que envía; su contraseña de aplicación es el secreto `SMTP_PASS` del backend |

### `commitmentNotifications`
Registro de los correos diarios. Lo escribe solo la función `commitmentsDaily`; la app lo lee (`firestore.rules`). El doc se crea **antes** de enviar y hace de candado: un reintento del mismo día no repite el correo. Si el envío falla, se borra para que el reintento pueda enviarlo.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string (YYYY-MM-DD) | día en Chile |
| `status` | `"sending"` | `"sent"` | |
| `recipients` | string[] | |
| `count`, `total` | number | vencimientos avisados y su suma, sin la sección de próximos |
| `sections` | `[{ key, ids[] }]` | qué se avisó en cada grupo (`overdue`, `d0`, `d1`, `d3`…) y `upcoming`: los próximos 7 días que se sumaron, con los aplazados primero |
| `subject`, `messageId` | string | |
| `createdAt`, `sentAt` | ts | |

### `groupLeader`
La lista de líderes de grupo: el único lugar donde nace un grupo, y una ficha solo lleva un líder que está en ella (ver "Líder de grupo" en `docs/screens/workers.md`). Lista sincronizada (`listGroupLeaders`, `services/groupLeadersService.js`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId o nombre; los que crea la app (`ensureGroupLeaders`), autoId |
| `name` | string | nombre del líder, en mayúsculas (defensivo: también acepta `nombre` o el docId) |
| `habilitado` | bool | `true` = aparece en el picker; `false` = grupo inactivo, no se sugiere |
| `createdAt`, `createdBy`, `updatedAt`, `updatedBy` | ts / string | los que crea o edita la app; los de antes no los traen y entran con la carga completa semanal |

### `catalogs`
Listas configurables. **DocId = nombre del catálogo** (`qualities`, `containers`, `tratoTypes`).
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | nombre |
| `entries` | `[{ value, label }]` | |

### `contactCards`
Libreta compartida de contactos (persona o empresa) con datos bancarios listos para copiar — pestaña "🏦 Información y cuentas" de Agenda y Cuentas. Modelo **independiente**: no se vincula a `worker` ni a `companies`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `type` | `"persona"` \| `"empresa"` | |
| `name` | string | |
| `rut` | string | normalizado |
| `includeRut` | bool | si el RUT se muestra/copia junto con los datos (siempre `true` en empresas) |
| `phone`, `email`, `address` | string | |
| `giro` | string | solo `empresa` |
| `note` | string | |
| `favorite` | bool | fija la ficha arriba |
| `accounts` | `Account[]` | N cuentas por ficha (ver abajo) |

`Account` (embebido en `contactCards.accounts`):
- `id` (local), `label`, `titular`, `rutTitular`
- `bankCode`, `accountType` (number, misma convención que `worker.bankDetails`), `accountNumber`, `email`

### `phoneContacts`
Agenda telefónica — pestaña "📞 Agenda telefónica" de Agenda y Cuentas. Se llena a mano o importando la planilla de las secretarias, CSV de Google o Outlook y archivos vCard (`utils/phoneBook.js`). **Un número es un contacto**: lo que comparte un teléfono se junta en un solo documento. Modelo **independiente** de `contactCards`, `worker` y `companies`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `name` | string | nombre principal |
| `otherNames` | string[] | los nombres de las copias que se juntaron, o el anterior cuando la planilla lo cambió |
| `company` | string | como se escribió (no se corrige) |
| `companyRut` | string | normalizado (`normalizeRut`) |
| `contactType` | `"client"` \| `"supplier"` \| `"bank"` \| `"carrier"` \| `"contractor"` \| `"advisor"` \| `"publicAgency"` \| `"other"` \| null | la etiqueta en español sale de `CONTACT_TYPES` |
| `department` | string | "Departamento / área"; texto libre, con la lista de la planilla como sugerencia |
| `role` | string | cargo |
| `phones` | `{ number, label }[]` | `number` normalizado (`normalizePhone`): `+56912345678`, un extranjero con su `+`, o solo dígitos si no se pudo; un anexo va como `;ext=N`. `label` en español ("Móvil", "Directo"…) |
| `emails` | string[] | en minúsculas |
| `notes` | string | |
| `sources` | (`"sheet"` \| `"google"` \| `"outlook"` \| `"vcard"` \| `"manual"`)[] | de dónde vino |
| `createdAt/By`, `updatedAt/By` | ts, string | toda escritura de TeRRa pone `updatedAt`, también la importación. La agenda del navegador se pone al día con él (`listPhoneContacts`) |

Una importación deja **un** log (`action: "import"`, `entity: "phoneContact"`, sin `entityId`) con `meta: { created, updated, unchanged, sources, files }`, en vez de uno por contacto.

### `indicators`
Valores del ticker del header (sueldo base, valor día, valor hora extra). **Un único doc `indicators/main`**, editado a mano desde el header.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | siempre `"main"` |
| `sueldoBase`, `dia`, `hora` | number | |

### `priceBookEntries`
Libro de precios: registro contable **independiente** de faenas/labores/ciclos (histórico, incluye faenas "dummy" que no existen en `faenas`). No alimenta ni depende de `cycles`/`workdays`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `faenaId` | ref→`faenas` \| null | null cuando la faena es dummy (solo texto) |
| `faenaLabel` | string | snapshot del nombre, real o dummy |
| `labor` | string | texto libre, no ref |
| `prices` | `PriceLine[]` | ver abajo |
| `transportIncluded` | bool | |
| `transportWhere` | string \| null | solo si el transporte **no** está incluido |
| `transportCost` | number \| null | ídem |
| `dateFrom` | string (YYYY-MM-DD) | |
| `dateTo` | string (YYYY-MM-DD) \| null | null = vigente |
| `periodNote`, `notes` | string \| null | |

`PriceLine` (embebido en `priceBookEntries.prices`):
- `unit` (texto libre; el catálogo de unidades se acumula en `priceBookConfig/main`), `label`
- `payPrice` (lo que se paga), `chargePrice` (lo que se cobra)
- `hasOvertime`, `overtimePayPrice`, `overtimeChargePrice` — solo para unidades de jornada

### `priceBookConfig`
Config chica y compartida del libro de precios. **Un único doc `priceBookConfig/main`**, mismo patrón que `indicators/main`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | siempre `"main"` |
| `units` | string[] | catálogo de unidades; crece solo al escribir una unidad nueva en una entrada |
| `hiddenFaenaIds` | string[] | faenas reales que se esconden del selector (nombre no legible) |

### `harvestWeights`
Pesajes de cosecha escaneados por QR, escritos por la **app externa de scan**. Colección plana tipo log de eventos (N por trabajador por día). Es fuente de verdad del dato de producción.

La app admin la lee para sincronizar hacia `workdays` y, desde **Cosecha QR → Pesajes**, permite además **agregar o editar un pesaje a mano** — vía de excepción para corregir una lectura mala o cargar una que no se alcanzó a escanear. Cuidado al escribir a mano: el doc guarda la numeración del **scan** (`weightProcess`/`weightType`), así que hay que invertir el remapeo del prefijo (`invertHarvestCodes` en `utils/cosechaCombos.js`, con verificación de ida y vuelta). Editar o agregar **siempre** recalcula la jornada del ciclo (`mirrorWeightToWorkdays`), creando el día, el combo o el trabajador en el ciclo si no estaban — un pesaje de un día nuevo es justo el caso que hay que reflejar, no uno que haya que excluir. El único freno es no tener destino: un prefijo sin `cycleId`/`laborId` no tiene jornada posible y se reporta en `noTarget`. Las jornadas ya tagueadas a una nómina quedan intactas y se reportan aparte, igual que los días sin tarifa configurada (la jornada se crea en $0).

Cargar a mano acepta **varios pesajes de una**: el trabajador, la fecha, el prefijo y el QR van una sola vez y cada envase es una fila, que es como se descarga en la pesa. Se escribe un documento por fila; dos filas del mismo combo colapsan a una sola jornada al espejarse, porque la jornada suma por (trabajador × día × combo).

**El día de cosecha y el momento de creación son dos campos distintos.** `dateKey` es el día de TRABAJO (`YYYY-MM-DD`, horario chileno) y es lo único que define a qué día pertenece la producción — por eso una carga a mano de ayer cae donde corresponde. `dateInsert` es cuándo se creó el registro, y sirve solo para **ordenar los pesajes dentro de un día**: la app de scan deriva de ahí el "N° de pesaje del día" al leer, en vez de guardarlo al escribir (un correlativo asignado al escribir necesitaría conocer los pesajes que otro teléfono creó offline y todavía no subió).

Los dos pueden no coincidir, y está bien: un pesaje cargado a mano el jueves para el martes tiene `dateKey` del martes y `dateInsert` del jueves. El docId es autoId aleatorio, así que **sin `dateInsert` no hay orden posible** — por eso la carga manual de TeRRa también lo escribe. `createdAt` lo pone el servicio base. `updatedAt` lo ponen el servicio base y el escáner: las copias de los días en cada teléfono se ponen al día con él (consulta por `prefix`, `dateKey` y `updatedAt`, con su índice compuesto).

Esta colección también la lee la consulta pública `harvestLookup` (`functions/harvestLookup.js`), que le contesta al visor externo **cosechasAgrofrutos** con `rut`, `dateKey`, `prefix`, `amount`, `weightProcess`, `weightType` y `paid` de cada pesaje: un cambio en uno de esos campos se lleva también a la función.

**Un pesaje eliminado en la app de escaneo queda anulado, no se borra**: lleva `voidedAt`, `voidedBy` y `voidedByName`, y la supervisora lo ve como "eliminado". La sincronización hacia `workdays`, el explorador de Pesajes QR (que solo cuenta cuántos hay) y `harvestLookup` lo saltan (`isVoidedWeight`, `utils/harvestSync.js`). Restaurarlo le quita los tres campos. Una corrección desde el escáner escribe solo lo que cambia (`amount`, `weightProcess`, `weightType`), con `previous`, `updatedBy`, `updatedByName` y `editId`, y conserva `supervisor` y `createdBy`.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId (lo pone la app de scan) |
| `prefix` | ref→`qrPrefixes` | prefijo del QR físico que originó el pesaje |
| `rut` | string | trabajador |
| `dateKey` | string (YYYY-MM-DD) | clave de agrupación y de filtro por rango |
| `amount` | number | kilos del pesaje |
| `weightProcess` | number | eje "calidad" en la convención numérica del scan; se mapea vía `qrPrefixes.qualityMap` |
| `weightType` | number | eje "envase"; se mapea vía `qrPrefixes.containerMap` |
| `idQr` | string? | el QR **físico** que originó el pesaje (`"XX-19"`). Es un rastro histórico, **no la identidad del trabajador**: los códigos son desechables y reutilizables — si alguien pierde el suyo se le da otro y el viejo vuelve al pozo, así que el mismo código puede haber sido de otra persona antes. Para saber de quién es el pesaje se usa `rut`, nunca esto. En una carga a mano queda vacío si el trabajador no tiene ningún código de ese prefijo asignado |

> **Nunca filtres pesajes por `idQr`.** Buscar un QR en **Cosecha QR → Pesajes** lo resuelve primero a su dueño y desde ahí filtra **por `rut`**: el código es una llave prestada, y filtrar por él escondería justo los pesajes de antes de un cambio de QR — los que se quieren revisar. Si el código ya está liberado no hay dueño, así que se resuelve al revés (por los pesajes que lo anotaron) y puede devolver más de una persona.
>
> Asignar un QR en **Gestión QRs** ofrece además anotar ese código en los pesajes de esa persona y ese prefijo que no tienen ninguno (manuales, o escaneados antes de que existiera el campo). Es cosmético: ningún pesaje cambia de dueño.
>
> **Un QR por cosecha por persona.** El prefijo *es* la cosecha, así que asignarle `XX-21` a quien tiene `XX-19` le suelta el 19 y lo devuelve al pozo — en el mismo `update`, no en dos pasos. Códigos de prefijos distintos conviven sin problema. Los pesajes que ya anotaron el código viejo **no se tocan**: siguen siendo de esa persona por `rut`, y buscar el código liberado los encuentra igual.
| `supervisor` | string? | quién cargó el pesaje: el alias (o correo) de la cuenta con la sesión, en el escáner y en una carga a mano. Los pesajes de un escáner de una versión anterior lo traen como **texto libre** tipeado en el teléfono. **No se sobrescribe al editar** — un pesaje escaneado conserva su supervisor real; quién editó está en `logs` |
| `createdBy` | string? | uid de la cuenta que lo cargó (escáner con sesión o carga a mano) |
| `updatedAt` | ts? | lo ponen el escáner y TeRRa en cada escritura. Lo que llega sin él (un escáner de una versión anterior) entra en la copia del día del teléfono por el conteo |
| `paid` | bool? | lo escribe el scan; la app admin no lo lee ni lo escribe |
| `dateInsert` | ts | cuándo se creó el registro. **No es el día de cosecha** (eso es `dateKey`). Única forma de ordenar los pesajes de un día entre sí |
| `deviceId` | string? | identifica el **teléfono**, no a la persona: se genera al primer uso y vive en AsyncStorage, así que una reinstalación lo cambia. Sirve para responder "¿todos estos pesajes salieron del mismo aparato?" |
| `voidedAt`, `voidedBy`, `voidedByName` | ts?, string?, string? | el pesaje se eliminó en la app de escaneo: cuándo, el uid y el alias (o correo) de la cuenta. Con `voidedAt` el pesaje no cuenta en ningún lado |
| `updatedBy`, `updatedByName` | string?, string? | uid y alias (o correo) de la cuenta que lo corrigió o eliminó en la app de escaneo |
| `previous` | map? | lo que tenían `amount`, `weightProcess` o `weightType` antes de la última corrección desde el escáner, solo con los campos que cambió |
| `editId` | string? | id de la última corrección desde el escáner: con él el teléfono sabe que llegó al servidor |

### `qrPrefixes`
Puente entre un prefijo de QR físico y el (faena, ciclo, labor) al que hay que sincronizar sus pesajes. **DocId = el prefijo** (ej. `"HP"`). El ciclo/labor vigente se reapunta a mano cada vez que se abre un ciclo nuevo — deliberadamente semi-manual.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | el prefijo, UPPERCASE |
| `label` | string | |
| `faenaId` | ref→`faenas` | |
| `cycleId` | ref→`cycles` \| null | ciclo vigente al que se sincroniza |
| `laborId` | string \| null | labor (de tipo cosecha) dentro de ese ciclo |
| `qualityMap`, `containerMap` | `{ [codigoScan]: valorCatalogo }`? | remapeo opcional; sin ellos el mapeo es identidad |
| `lastSync` | `{ at, days, written }`? | última corrida de "Sincronizar" para este prefijo. `days` son los días que **realmente tenían pesajes**, no el rango elegido en el formulario: un rango de todo el mes puede haber sincronizado tres días sueltos. Solo lo escribe esa acción — editar un pesaje suelto no lo mueve, porque no sincroniza un rango. |
| `active` | bool | |
| `padron` | `{ [código]: { rut, name, groupLeader } }` | quién tiene cada código del prefijo, para que la app de escaneo resuelva un QR sin señal (una lectura por prefijo). `rut` es el id de la ficha y `groupLeader`, su líder vigente. Es una copia de `worker.idQr`: la pone al día la función `syncHarvestWorker` con cada escritura de una ficha que cambia sus códigos, su nombre o su líder, y "Reconstruir padrones" (job `rebuildHarvestWorkers`) la rehace entera. Una entrada puede venir sin `groupLeader`: lo suma el próximo cambio de la ficha o la reconstrucción |
| `updatedAt` | ts | lo pone cada escritura de TeRRa y de la función del padrón. La copia que comparten las pantallas se pone al día con él (`listQrPrefixes`, `services/qrPrefixesList.js`); lo que un escáner de una versión anterior escribe en el padrón sin él entra con la carga completa, cada semana. El escáner guarda también su copia de los prefijos con su padrón y la pone al día con él |

### `harvestWorkers`
La ficha esencial de cada trabajador: lo que ve de él la app de escaneo, que no lee `worker` (las reglas no filtran campos, y la ficha trae la dirección, la AFP y la salud). **DocId = el de `worker`.** La escribe solo la función `syncHarvestWorker` (`functions/harvestWorkers.js`) con cada escritura de la ficha que cambia uno de estos campos; el job `rebuildHarvestWorkers` la rehace entera. Una ficha borrada o unida a otra (`mergedInto`) no tiene. Se lee con perfil. La consulta pública `harvestLookup` la lee para buscar a una persona por RUT o por QR y para armar el grupo de un líder, y devuelve solo el nombre, el RUT (parcial, salvo cuando se buscó por RUT) y los códigos.
| Campo | Tipo | Notas |
|---|---|---|
| `rut` | string | el RUT actual de la ficha, o su id si no lo tiene |
| `name` | string | |
| `idQr` | string[] | sus códigos QR, en mayúsculas |
| `groupLeader` | string[] | como en `worker`: `[0]` es el actual |
| `bankDetails` | `[paymentRut, accountNumber, accountType, bankCode]` | como en `worker`, en texto |
| `paymentName`, `email` | string | vacíos si la ficha no los tiene |
| `updatedAt` | ts | cuándo la escribió la función |

### `attendanceCycles`
El árbol de faenas y ciclos que ve la app de asistencia (`AsistenciasPWA_HP`) para elegir dónde pasar lista, **sin un solo monto**. Existe por lo mismo que `harvestWorkers`: las reglas no filtran campos, y un documento de `cycles` trae `dayPrices`, las tarifas de cada labor y `summaryTotals` (el margen). **DocId = el de `cycles`.** La escribe solo la función `syncAttendanceCycle` (`functions/attendanceCycles.js`), que no la reescribe cuando el cambio del ciclo fue de precios; `syncAttendanceFaena` y `syncAttendanceSubfaena` corrigen los nombres copiados cuando se renombra una faena o una subfaena, y el job `rebuildAttendanceCycles` la rehace entera. Se lee con perfil.
| Campo | Tipo | Notas |
|---|---|---|
| `faenaId`, `subfaenaId` | ref | como en `cycles`; `subfaenaId` vacío si no tiene |
| `faenaName`, `subfaenaName` | string | resueltos desde `faenas` y `subfaenas`, así la app lee una sola colección |
| `cycleLabel` | string | `cycles.label` |
| `status` | `"open"` \| `"closed"` | |
| `startDate` | string (YYYY-MM-DD) | |
| `days` | string[] | `cycles.days` |
| `labors` | `[{ id, name, type }]` | solo esos tres campos: `baseDayDefault`, `bonusManejo`, `bonusSupervision` y `overtimeRate` son montos |
| `workers` | `[{ rut, name, isTemp?, groupLeader? }]` | la nómina del ciclo, las personas de todas sus labores una sola vez, ordenadas por RUT. `monthly` no se copia: dice cómo se le paga a esa persona |
| `updatedAt` | ts | cuándo la escribió la función. La copia del teléfono se pone al día con él |

### `attendanceSheets`
La planilla de asistencia de un día, de la app de terreno. Es su propio registro y **no escribe `workdays`**: sirve para tener la constancia del día y para compararla después con lo que se pagó por cosecha o por trato. **DocId = `{date}__{faenaId}__{supervisorUid}`**: que termine en el uid es lo que impide que un supervisor pise la planilla de otro, y la regla lo revisa sin leer el documento. **Nadie la borra**, ni la oficina.
| Campo | Tipo | Notas |
|---|---|---|
| `date` | string (YYYY-MM-DD) | `localIsoDate()` en el teléfono |
| `faenaId`, `cycleId`, `laborId` | ref | `cycleId` vacío si no había ciclo abierto; `laborId` opcional |
| `faenaName`, `subfaenaName`, `cycleLabel` | string | copia para la imagen |
| `groupLeader` | string | "PERSONAL (grupo de)" de la planilla de papel |
| `transportName` | string | "TRANSPORTE": el nombre del conductor, texto libre |
| `laborText` | string | "OTROS": la labor del día escrita a mano ("máquinas de frambuesa"). Es la de todo el que no tiene otra en su asistencia. **No se normaliza**: no tiene nombre estandarizado y se entiende por quién manda la planilla y por lo que escribió. Nota libre (`unshout`), no nombre de registro |
| `startTime`, `endTime` | string "HH:MM" | horario de ingreso y de salida |
| `overtimeHours` | number? | horas extra de todo el grupo |
| `notes` | string? | las observaciones que en el papel se escriben en las filas que sobran |
| `supervisorUid`, `supervisorName` | string | quién pasó lista; el nombre sale de `signerName()` |
| `deviceId` | string? | identifica el teléfono, no a la persona |
| `status` | `"open"` \| `"closed"` | cerrada queda bloqueada para el supervisor; de `"closed"` no vuelve |
| `workerIds` | string[] | denormalizado: quiénes están en la planilla. Evita la consulta de grupo de colecciones (y su índice) al buscar a alguien repetido en otra planilla del mismo día |
| `counts` | `{ present, late, earlyLeave, absent }` | se escriben en el mismo lote que la asistencia |
| `createdAt/By`, `updatedAt/By`, `closedAt/By` | ts, string | |

`attendanceSheets/{sheetId}/entries/{workerId}` — la asistencia de cada persona, **una por documento**: `serverTimestamp()` no se resuelve dentro de un elemento de un array, y `serverAt` es la prueba de integridad de cada registro. El docId es el `workerId`, así nadie queda dos veces en la misma planilla.
| Campo | Tipo | Notas |
|---|---|---|
| `workerId` | ref→`worker` | == docId, el id estable de la ficha |
| `rut`, `name` | string | el RUT normalizado que tenía al pasar lista, y el nombre, como copia para la imagen |
| `idType` | `"rut"` \| `"foreign"` | |
| `idMethod` | `"idCard"` \| `"companyQr"` \| `"manual"` | cómo se identificó a la persona. Es lo que ocupa el lugar de la firma del papel |
| `qrCode` | string? | el código leído, solo como constancia |
| `workerRequestId` | ref→`workerRequests`? | si no tenía ficha |
| `state` | `"present"` \| `"late"` \| `"earlyLeave"` \| `"absent"` | `absent` solo cuando hay nómina del ciclo con la cual comparar |
| `laborText` | string? | la labor de esa persona, cuando el grupo se reparte en varias. Vacía o ausente = la del encabezado, así la labor de todos no se repite en cada asistencia. Se escribe con las mismas mayúsculas que la del encabezado (`unshout`) |
| `deviceAt` | ts | la hora del teléfono al registrar. Sin señal es la única real: un `serverTimestamp()` escrito sin conexión se resuelve al sincronizar, horas después |
| `serverAt` | ts | `request.time`, que la regla exige al crear |
| `overtimeHours` | number? | |
| `notes` | string? | |
| `voidedAt/By`, `voidReason` | ts, string | anulación. **No hay borrado físico de asistencias** |

### `workerRequests`
La solicitud de alta de alguien que pasó lista y no tiene ficha. En terreno el supervisor tiene delante un nombre y un RUT y nada más, así que no crea la ficha: la pide, y la oficina la valida y la liga a `worker`.
| Campo | Tipo | Notas |
|---|---|---|
| `rut` | string? | normalizado, si se pudo leer |
| `name` | string | |
| `idMethod` | `"idCard"` \| `"companyQr"` \| `"manual"` | |
| `note` | string? | |
| `sheetId` | ref→`attendanceSheets`? | en qué planilla apareció |
| `status` | `"pending"` \| `"linked"` \| `"rejected"` | nace en `pending`; la regla lo exige |
| `workerId` | ref→`worker`? | lo escribe la oficina al validarla |
| `requestedBy`, `requestedByName`, `createdAt` | string, ts | |
| `resolvedBy`, `resolvedAt` | string, ts | |

### `hirings`
Una contratación: un grupo que entra a trabajar con una de nuestras empresas para una contraparte. Guarda lo del contrato que es igual para todo el grupo; lo de cada persona llega por su ficha de ingreso (`onboardingForms`). Se lee y se escribe con perfil, como el resto de la app. La app la lee como lista sincronizada (`listHirings`, `services/hiringsService.js`); los links y las fichas de una contratación se leen al abrirla, con una consulta por `hiringId`, porque también los escribe la función. Una contratación sin fichas aplicadas se elimina con sus links, sus fichas y las fotos del carnet.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `employerId` | ref→`employers` | nuestra empresa, la que contrata |
| `principalId` | ref→`principals` | la contraparte; su nombre, RUT, dirección y comuna son los del contrato |
| `signDate` | string (YYYY-MM-DD) | fecha de firma (FECHAINICIO en el generador de contratos) |
| `startDate` | string (YYYY-MM-DD) | fecha de entrada (FECHAE); el período en `employments` parte ese día |
| `endDate` | string (YYYY-MM-DD) \| `""` | fecha de término (FECHAT); `""` = sin término |
| `jobTitle` | string | la labor del contrato (LABOR), texto libre ("Cosechero de cerezas") |
| `workType` | string | el tipo de trabajo (TIPODETRABAJO), texto libre |
| `expectedCount` | number | cuántas personas se esperan, más o menos |
| `status` | `"open"` \| `"closed"` | cerrada, sus links ya no reciben fichas |
| `notes` | string? | |
| `createdAt/By`, `updatedAt/By` | ts, string | |

### `onboardingLinks`
El link de una contratación que se le entrega a un supervisor para que su grupo llene la ficha de ingreso desde el teléfono, sin cuenta. **DocId = el token del link**, aleatorio, que va en la dirección: quien lo tiene puede enviar fichas a esa contratación y nada más. Se lee y se escribe con perfil; el formulario no lo lee: la función `onboardingForm` (`functions/onboarding.js`) le muestra solo la contratación.
| Campo | Tipo | Notas |
|---|---|---|
| `hiringId` | ref→`hirings` | |
| `supervisorName` | string | a quién se le entregó |
| `maxUses` | number | los cupos: las personas esperadas más un margen |
| `usedCount` | number | cuántas fichas tiene: lo suma `onboardingForm` en la misma transacción que crea la ficha, y lo resta TeRRa en el mismo lote que elimina una. Volver a enviar con el mismo RUT reemplaza la ficha pendiente y no gasta cupo. Un link con `usedCount` en 0 se puede eliminar |
| `expiresOn` | string (YYYY-MM-DD) | recibe fichas hasta el final de ese día, hora de Chile |
| `revoked` | bool | revocado, no recibe más fichas |
| `createdAt/By`, `updatedAt/By` | ts, string | |

### `onboardingForms`
La ficha de ingreso: lo que escribió una persona desde un link, tal cual. Es la constancia de lo que declaró y **no toca `worker` ni `employments`**: la oficina la revisa y la aplica a la ficha desde TeRRa. La escribe la función `onboardingForm` (`functions/onboarding.js`), que recibe el formulario público (el repo `fichaIngreso_HP`), sin sesión; se lee y se resuelve con perfil. TeRRa la elimina en cualquier estado, con sus fotos, y le devuelve el cupo a su link.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `linkId`, `hiringId` | ref→`onboardingLinks`, ref→`hirings` | |
| `rut` | string | normalizado. Con el mismo link y el mismo RUT, una ficha nueva reemplaza a la anterior |
| `name`, `sex`, `nationality`, `birthDate`, `maritalStatus`, `address`, `commune`, `email`, `phone`, `pensionFund`, `healthInsurance` | | con los mismos nombres y valores que en `worker` |
| `bankDetails`, `paymentName` | | como en `worker` |
| `idPhotos` | `{ front, back }` | las rutas de las fotos del carnet en Cloud Storage (`onboardingForms/{id}/front` y `…/back`). Las guarda la función después de la ficha; una corrección sin fotos conserva las anteriores. Desde el navegador las ve y las borra solo una cuenta con acceso (`storage.rules`) |
| `consentAt` | ts | cuándo aceptó el uso de sus datos, en el último envío |
| `editKeyHash` | string | el SHA-256 de la clave que devolvió el último envío. Con ella el teléfono corrige su ficha mientras está pendiente; cada envío la cambia |
| `status` | `"pending"` \| `"applied"` \| `"rejected"` | nace en `pending` |
| `workerId` | ref→`worker`? | la ficha a la que se aplicó |
| `employmentId` | ref→`employments` \| null | el período que se creó al aplicarla; `null` si se aplicó sin contrato (se cruzaba con otro período de la persona) |
| `submittedAt`, `updatedAt` | ts | cuándo la envió y la última corrección o resolución |
| `updatedBy` | string? | el uid de la última escritura de TeRRa (aplicarla, rechazarla o volver a revisarla); la función no lo escribe |
| `resolvedBy`, `resolvedByName`, `resolvedAt` | string, string, ts | quién la aplicó o la rechazó (el uid y el nombre con que firma, `signerName`) y cuándo. Volver a revisar una rechazada los deja en `null` |
| `rejectReason` | string? | el motivo del rechazo, opcional |
| `corrections` | map? | lo que corrigió la oficina al aplicarla, solo los campos que cambió: `{ campo: valor }` con los nombres y valores de `worker` (`name`, `email`, los datos personales) y la forma de pago como `bank: { bankDetails, paymentName }`. Los campos de arriba quedan como los escribió la persona; el trabajador recibe lo corregido. Sin correcciones no se escribe |

### `cycleSummaries`
Estado editable del "Resumen ciclo" en modo **Cobrar**: tarifas de cobro, overrides por fila, filas manuales, descuento/saldo, columnas ocultas y títulos personalizados. **DocId = cycleId.** Antes vivía en `localStorage` por navegador (`cobrar_${cycleId}` / `summary_titles_${cycleId}`); ahora es compartido entre usuarios, y localStorage quedó como espejo local y origen de la migración automática al abrir un ciclo que se configuró antes del cambio.

Colección aparte y no un campo en `cycles` porque los docs de `cycles` se traen enteros en los listados y este blob (overrides por labor × fecha) pesa varios KB por ciclo.

| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | ref→`cycles` | el cycleId |
| `cobrar` | object | `{ labors, carriers, counterpartyRut, withIva, discount, discountNote, pendingBalance, pendingBalanceNote, hiddenColumns, shownColumns }` — ver `labors[laborId].rowOverrides/extraRows` en `docs/screens/summaries.md`. `hiddenColumns` son las columnas que se ocultaron y `shownColumns`, las que empiezan ocultas (`personas`) y se mostraron. Un override o una fila manual puede traer `detail` (el detalle de ese día, que reemplaza al nombre de la labor; por sí solo no ajusta el cobro). En tratoHE, un override o una fila manual puede traer `workdayCount` y `workdayRate` (jornadas y valor de la jornada que se cobran), y `labors[laborId].chargeOvertime: false` deja de cobrar las horas extras de la labor. En una labor al día (pago al día, supervisión o adicional) es al revés: `chargeOvertime: true` le cobra horas extras, a `labors[laborId].overtimeRate` (el valor de la hora) por las `overtimeHours` de cada override o fila manual. `counterpartyRut` es la contraparte de la faena a la que se le cobra el ciclo, que el resumen muestra en su encabezado: el RUT sin puntos, `""` si se eligió no mostrarla y ausente si el ciclo todavía no eligió ninguna (ver `utils/cycleCounterparty.js`). `labors[laborId].mergeInto?: laborId` muestra esa labor dentro de la tabla de otra (solo presentación). `importedLabors?: [{ id, sourceCycleId, sourceCycleLabel, sourceLaborId, labor, rows, containers, redDates }]` son labores de otros ciclos copiadas al resumen: la definición de la labor (sin `workers` ni `bonusDefaults`, con `id` propio `imp_…`) y sus filas diarias; sus tarifas y ajustes van en `labors[id]` como los de cualquier labor. Una versión anterior importaba como filas en `labors[laborId].extraRows[]` con `sourceCycleId`/`sourceCycleLabel`: esas filas siguen leyéndose |
| `titles` | object | `{ main, subtitle, laborNames, carrierNames }` |
| `updatedAt` | timestamp | escrito con `serverTimestamp()` en cada guardado debounced |
| `updatedBy`, `updatedByEmail` | string \| null | quién lo tocó al final; se muestra en el header del modal |

> Sin `logs` de auditoría: el guardado es debounced mientras se tipea, así que registrar cada escritura llenaría el log de diffs anidados. La trazabilidad acá es `updatedBy`/`updatedAt`. Por eso el servicio (`src/services/cycleSummariesService.js`) está escrito a mano y no con `createService()`.

### `users`
Perfil de cada cuenta: acceso, rol y preferencias. **DocId = uid de Auth.** Se crea desde la consola de Firebase. **Sin este doc la cuenta no tiene acceso** (ver `firestore.rules` y `docs/screens/users.md`). Cada escritura del doc pone al día la marca `appAccess` de la cuenta en Authentication (la función `syncAccessClaim`), que revisan las reglas de Storage.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | uid |
| `role` | `"admin"` \| `"user"` \| `"harvest"` | se lee en minúsculas. `harvest` ("Cosecha QR") es el de las supervisoras de terreno: en TeRRa ve solo Cosecha QR y la ayuda, y las reglas le dejan solo lo de la cosecha. Cualquier otro valor cuenta como usuario. Un admin lo cambia desde Usuarios, nunca el propio |
| `disabled` | bool? | `true` = cuenta suspendida: sin acceso a los datos. Un perfil admin no puede quedar suspendido |
| `email` | string? | correo de la cuenta; lo escribe la app al abrirse y tiene que ser el del token |
| `lastSeenAt` | ts? | última vez que se vio la cuenta en la app: al abrirla y, con la app abierta, al volver a ella o usarla, como mucho una vez cada 30 minutos. Las reglas exigen que sea la hora del servidor |
| `alias` | string? | cómo se firma esta persona en los registros que carga a mano (ej. `harvestWeights.supervisor`). Lo edita el propio usuario desde **Mi perfil** en el header — es una preferencia, no un permiso. Sin alias se usa el correo |
| `birthday` | string? | cumpleaños, `"MM-DD"` sin año; vacío = sin cumpleaños. Lo carga solo un admin, desde Usuarios, y las reglas solo aceptan ese formato. Ese día la pantalla de carga de esa cuenta usa la animación de cumpleaños |
| `greetings` | `{ [slot]: string }`? | saludos personalizados por ranura (`GREETING_SLOTS` en `utils/greetings.js`); los edita un admin desde Usuarios. Texto vacío = sin saludo |
| `faenaLayout` | `{ groups, faenaGroup, faenaColor }` | layout de la pantalla Faenas |
| `faenaLayoutUpdatedAt` | ts | |
| `browsers` | `{ [browserId]: { browser, browserVersion, os, kind, model, installed, appVersion, name?, firstSeenAt, lastSeenAt } }`? | los navegadores desde donde la cuenta abrió TeRRa (`services/browserVisit.js`). `browserId` es un identificador al azar guardado en el navegador (`terra.browserId` en `localStorage`), así que dos cuentas que entran desde el mismo navegador lo comparten. `kind`: `"phone"`, `"tablet"` o `"computer"`; `model`, el del teléfono cuando el navegador lo entrega (Chrome en Android) o `""`; `installed`, si la app corre instalada. Los escribe la propia cuenta en la misma escritura que `lastSeenAt`, y al abrir la app borra los que llevan más de 60 días sin usarse y deja como mucho 15. `name` ("PC Oficina") lo pone un admin desde Usuarios, en todas las cuentas que tienen ese navegador (`services/browserNames.js`), y la visita no lo pisa: escribe el navegador con `merge`. Usuarios los muestra en la tarjeta de la cuenta |
| `devices` | `{ [deviceId]: { model, appVersion, signedInAt, lastSeenAt } }`? | los teléfonos donde la cuenta usó la app de escaneo, con el mismo `deviceId` que anota cada pesaje. Los escribe la propia cuenta desde la app: `signedInAt` al iniciar sesión y `lastSeenAt` al abrirla y, con la app abierta, al volver a ella, como mucho una vez cada 30 minutos. Usuarios los muestra en la tarjeta de la cuenta |
| `activeDevice` | string \| null? | el `deviceId` del único teléfono donde se pesa con la cuenta: el último donde inició sesión. Un teléfono que ve otro, o `null`, sube lo que le queda por subir y cierra la sesión. `null` lo pone un admin desde Usuarios ("Cerrar sesiones"); sin el campo, el primer teléfono que abre la app lo toma |
| `createdAt`, `createdBy` | ts?, string? | los escribe el job `createUser` al crear el perfil desde Usuarios; un perfil creado en la consola no los tiene |

### `functionJobs`
Cola de trabajos del backend. La app crea el job y el trigger `runFunctionJob` (`functions/index.js`) lo ejecuta y escribe el resultado en el mismo doc. Solo un admin crea jobs, y nadie los edita ni los borra desde el cliente.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `type` | string | handler que se ejecuta (`ping`, `createUser`, `setPassword`, `sendCommitmentDigest`, `publishPortal`, `unpublishPortal`, `backup`, `backupDownloadUrl`, `rebuildHarvestWorkers`) |
| `params` | object? | datos del job. `createUser`: `{ email, role, alias?, useExisting?, password? }`; `setPassword`: `{ uid, password }`; `publishPortal` y `unpublishPortal`: `{ payrollId }`; `backupDownloadUrl`: `{ backupId }`. `password` no queda guardado: la función lo quita del documento al tomar el job, antes de usarlo |
| `status` | `"pending"` \| `"running"` \| `"done"` \| `"error"` | nace `pending`; la función lo pasa a `running` en una transacción antes de ejecutarlo |
| `requestedBy` | string | uid de quien lo pidió; las reglas exigen que sea el de la sesión |
| `requestedByEmail` | string? | |
| `requestedAt` | ts | |
| `startedAt`, `finishedAt` | ts? | los escribe la función |
| `progress` | object? | avance de un job largo, mientras corre. `backup`: `{ step, total, collection, docs }`, al terminar cada colección |
| `result` | any? | lo que devuelve el handler, si terminó bien. `createUser`: `{ uid, email, role, existingAccount, passwordAssigned }`; `setPassword`: `{ uid, email }`; `backup`: `{ id, path, collectionCount, totalDocs, bytes, pruned }`; `backupDownloadUrl`: `{ url, expiresAt }` |
| `error` | string? | mensaje, si falló |
| `errorCode` | string? | código que la app reconoce. `createUser`: `account-exists`, `profile-exists`, `not-admin`, `invalid-email`, `invalid-role`, `invalid-password`, `admin-account`. `setPassword`: `not-admin`, `invalid-params`, `invalid-password`, `own-account`, `no-profile`, `admin-account`, `no-account`. `backup`: `not-admin`, `no-bucket`, `storage-denied`. `backupDownloadUrl`: `not-admin`, `invalid-params`, `not-found`, `cannot-sign` |

### `backups`
Ficha de cada respaldo en JSON de la base (`functions/backup.js`). El archivo está en Cloud Storage; la ficha la escribe la función al terminarlo y se borra junto con el archivo cuando deja de estar entre los últimos 12. La Consola admin la lee y no la escribe.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | el instante en que empezó, en UTC (`2026-11-01T06-00-00-000Z`); es también el nombre del archivo |
| `path`, `bucket` | string | el archivo en Cloud Storage: `backups/{id}.json`, guardado con gzip (se baja descomprimido) |
| `createdAt`, `finishedAt` | string (ISO) | |
| `trigger` | `"scheduled"` \| `"manual"` | el semanal (`weeklyBackup`) o el botón de la Consola admin |
| `requestedBy`, `requestedByEmail` | string? | quién lo pidió; `null` en el semanal |
| `collections` | `{ [colección]: number }` | documentos respaldados de cada colección (todas menos `logs`) |
| `subcollections` | `{ [grupo]: number }` | documentos de cada subcolección, por su nombre de grupo (`entry`, de `weights/{fecha}/entry`) |
| `collectionCount`, `totalDocs` | number | |
| `bytes` | number | tamaño del archivo comprimido |

El archivo es `{ format: "terra-backup", version: 1, createdAt, database, excluded, collections: { <colección>: [{ id, data }] }, subcollections: { <grupo>: [{ path, data }] }, counts }`. Los valores que JSON no tiene van como `{ __type, … }`: `timestamp` (`seconds`, `nanoseconds`, `iso`), `reference` (`path`), `geopoint`, `bytes` (`base64`) y `number` (`NaN`, `Infinity`).

### `helpQuestions`
Lo que alguien buscó en la ayuda (`/ayuda`) sin encontrarlo, guardado con **Avisar que falta**: dice qué guías o secciones faltan. Se escribe solo al tocar el botón, una vez por pregunta; buscar no escribe. La app no la muestra: se lee desde la consola de Firebase.
| Campo | Tipo | Notas |
|---|---|---|
| `question` | string | lo que se escribió en "¿Qué quieres hacer?" |
| `guideId` | string? | la guía abierta al buscar, si había una |
| `fromPath` | string? | la pantalla desde donde se abrió la ayuda con el botón **?** (`/cycles/C1`) |
| `createdAt/By`, `updatedAt/By` | ts, string | |

### `readLogs`
El registro de lecturas (`services/readMeter.js`): un documento por persona, día, app y entorno mientras el registro está encendido. **DocId = `{fecha}_{uid}_{env}`** (`2026-11-03_abc123_prod`) para TeRRa, y **`{fecha}_{uid}_{app}-{env}`** (`2026-12-10_abc123_asistencia-prod`) para la app de asistencia, que lleva su propio documento: la misma cuenta de terreno usa las dos y el informe las suma por el campo `date`, así que cada una cuenta aparte sin pisar a la otra. El registro lo suma con `setDoc` + `merge` e `increment`, cada 5 minutos y al ocultar la pestaña, sin leerlo. Solo lo lee el informe de la Consola admin (**📊 Informe de lecturas**), por rango de `date`.
| Campo | Tipo | Notas |
|---|---|---|
| `date` | string (YYYY-MM-DD) | |
| `userId` | string | uid |
| `env` | `"prod"` \| `"local"` | `local`: la app corriendo en un computador contra la base real |
| `app` | string? | qué app escribió el documento (`"asistencia"`). Los de TeRRa no lo traen |
| `appVersion` | string | la del encabezado |
| `opens` | number | veces que se abrió la app |
| `flushes` | number | envíos (cada uno es una escritura y la lectura de las reglas) |
| `reads` | map | `{hora: {pantalla: {consulta: {requests, docs, cacheHits, cacheDocs}}}}`. `docs` son las lecturas cobradas; `cacheHits`/`cacheDocs`, las que ahorró una caché |
| `visits` | map | `{hora: {pantalla: n}}`; abrir un modal marcado cuenta como visita de su sección |
| `time` | map | `{hora: {pantalla: segundos}}` con la pestaña visible |
| `writes` | map | `{hora: {pantalla: {colección: n}}}`, peticiones de escritura (un lote cuenta una) |
| `updatedAt` | timestamp | |
| `expiresAt` | timestamp | la fecha + 60 días, para una política TTL de Firestore |

- La **hora** va con dos dígitos (`"09"`). La **pantalla** es la ruta como patrón con los modales marcados abiertos encima (`/payroll › Detalle de nómina`), y la **consulta** es la colección con los campos y operadores de sus filtros, sin valores (`workdays · cycleId ==`). En las claves, `.` y `/` van como `%2E` y `%2F` (se leen con `decodeURIComponent`).

### `readLogConfig`
El interruptor del registro de lecturas: un solo documento, `main`. Se cambia desde la Consola admin; la app lo lee una vez por sesión, antes del primer envío.
| Campo | Tipo | Notas |
|---|---|---|
| `enabled` | bool | sin documento, no registra |
| `until` | string (YYYY-MM-DD) | último día que registra |
| `createdAt/By`, `updatedAt/By` | | |

### `logs`
Auditoría — una fila por mutación.
| Campo | Tipo | Notas |
|---|---|---|
| `id` (docId) | string | autoId |
| `uid`, `email` | string? | quién |
| `userName` | string? | quién, con el nombre con que firma: su alias o, sin alias, su correo (`signerName`). Los registros anteriores no lo traen |
| `action` | `"create"` \| `"update"` \| `"delete"` \| `"import"` \| `"bulkStart"` \| `"bulkEnd"` \| `"settlement"` \| `"setPrincipal"` \| `"harvestImport"` \| `"laborClear"` \| `"workerMerge"` \| `"cascadeDelete"` \| `"workdaysMove"` \| `"floorApplyAll"` \| `"floorRemove"` \| `"harvestSync"` \| `"paymentStatusBatch"` | `"import"` solo lo escribe la importación de la agenda telefónica; `"harvestImport"` y `"laborClear"`, importar la cosecha y limpiar una labor en la grilla del ciclo (`entity: "cycle"`); `"workerMerge"`, unir una ficha duplicada a otra (`entity: "worker"`, el id de la que queda); `"cascadeDelete"`, `"workdaysMove"`, `"floorApplyAll"`, `"floorRemove"` y `"harvestSync"`, las jornadas que esas acciones escriben o borran en lote, en un solo registro (`services/workdayBatches.js`; ver su `meta` abajo); `"paymentStatusBatch"`, marcar de una vez el estado de pago de varias facturas en Pendientes de Facturación (`entity: "dteDocument"`, sin `entityId`); los otros cuatro, las acciones masivas de contratos (`entity: "employment"`) |
| `entity`, `entityId` | string | qué |
| `before` | objeto? | solo en `delete` (snapshot completo). Borrar un documento que no existe no deja log |
| `after` | objeto? | solo en `create` (snapshot completo) |
| `changes` | `{ [campo]: { from, to } }`? | solo en `update` — **es el diff, no el doc entero**. En `payroll` y `payrollSnapshot` las listas grandes van resumidas, no enteras (`summarizeChanges`, `utils/logSummaries.js`): las personas (`items` de la nómina, `workers` del JSON) como `{ summary: "items", count: { from, to }, added, removed, changed }`, con cada persona como `{ key, rut, name, gross, advance, bonus, amount, days }` y las cambiadas (también si cambió solo el grupo) con sus cifras y su grupo (`leader`) en `from` y `to`; las listas de ids o de elementos con `id` (`workdayIds`, `advanceIds`, y `workdays`, `advances` y `cycles` del JSON) como `{ summary: "list", from, to, added, removed }`, las cantidades. Los registros anteriores traen la lista entera, antes y después |
| `truncated`, `changedFields` | bool?, string[]? | un registro que no cabía en el límite de Firestore (más de 900 KB, `fitLog`) queda sin `changes`, `before` ni `after`, con `truncated: true` y los nombres de los campos que cambiaron |
| `meta` | objeto? | referencias cruzadas denormalizadas + contexto extra (ver abajo) |
| `timestamp` | ts | |

`meta` es lo que hace buscable un log de `update`: como esos logs guardan solo el diff, sin denormalizar el "dueño" no hay forma de preguntar "qué le pasó a las cosas de este trabajador/transportista".
| Clave | La escribe | Para |
|---|---|---|
| `workerRut`, `cycleId` | `firestoreBase.js` → `extractRefMeta` (automático en cualquier colección que tenga esos campos) | ligar `workdays` y demás a su trabajador/ciclo |
| `carrierId` | `transportsService.js` → `carrierMeta()` (a mano: ese servicio no usa `createService`) | ligar `transport` y `transportPayment` a su transportista |
| `auto: "recalcTotal"` | `recalcPaymentTotal` / `recalcFortnightTotal` | distinguir un recálculo automático de total de una edición hecha por una persona |
| `auto: "emptySummary"`, `auto: "emptyPayroll"` | `recalcPaymentTotal` / `recalcFortnightTotal` | borrado automático de un resumen que se quedó sin vueltas, o de una quincena que se quedó sin resúmenes |
| `auto: "extendRecurring"`, `dates` | `commitmentsDaily` (`functions/commitments.js`) | vencimientos que la función diaria le generó a un pago recurrente (`entity: "commitmentSeries"`, sin `uid`) |
| `addedAbono`, `editedAbonoId`, `removedAbonoId` | `paymentsService` | detalle del abono tocado |
| `jobId`, `op`, `payrollId`, `workerCount`, `removed` | `publishPortal` y `unpublishPortal` (`functions/portal.js`) | qué nómina se publicó (`op: "publishPortal"`), se actualizó (`"updatePortal"`) o se retiró (`"unpublishPortal"`) del portal, cuántas fichas quedaron y cuántas se borraron (`entity: "portalMeta"`; `changes.publishedPayrollIds`, las publicadas antes y después) |
| `created`, `updated`, `unchanged`, `sources`, `files` | `importPhoneContacts` (`services/phoneContactsService.js`) | una importación de la agenda telefónica (`action: "import"`, `entity: "phoneContact"`) |
| `laborId`, `file`, `written`, `deleted`, `blocked`, `floors`, `created`, `aliases`, `daysAdded`, `workersAdded`, `floorDays` | `importHarvest` (`services/harvestImportService.js`) | una importación de cosecha (`action: "harvestImport"`): `created`, los RUT de las fichas nuevas; `aliases`, `[{ workerId, added }]` con los pares RUT y nombre que se guardaron en cada ficha |
| `laborId`, `laborName`, `deleted`, `kept`, `workersRemoved`, `daysRemoved`, `tripDays`, `pendingTrips` | `clearLabor` (`services/laborClearService.js`) | limpiar una labor (`action: "laborClear"`): cuántas jornadas borró y cuántas quedaron por estar en una nómina, cuántas personas sacó, qué días quitó, cuáles quedaron por tener vueltas y cuántas vueltas sin pagar había esos días |
| `cloneId`, `cloneRut`, `moved`, `conflicts`, `paidLeft`, `cycles` | `mergeWorkers` (`services/workerMergeService.js`) | unir una ficha duplicada (`action: "workerMerge"`): cuántas jornadas pasaron sin choque, cada choque con lo que se eligió (`[{ id, choice }]`, `kept`/`clone`/`sum`), cuántas quedaron en el clon por estar en una nómina y los ciclos cuyas labores cambiaron |
| `count`, `workers` | `assignGroupLeaders` (`services/workersService.js`) | asignar el grupo a varias fichas desde la revisión de la nómina (`action: "groupLeaderAssign"`, `entity: "worker"`, sin `entityId`): cuántas fichas y, de cada una, `{ id, leader, before }` |
| `count`, `bankCode`, `workers` | `moveSharedAccount` (`services/workersService.js`) | al cambiar la cuenta propia de una ficha, pasar a la cuenta nueva las fichas que cobraban en la anterior (`action: "sharedAccountMove"`, `entity: "worker"`, a nombre de la ficha dueña): cuántas, el banco nuevo y, de cada una, `{ id, before }` con su `bankDetails` anterior |
| `workdays`, `byCycle` | `deleteCascade` (`services/workdayBatches.js`) | eliminar una faena o un ciclo en cascada (`action: "cascadeDelete"`, `entity: "faena"`, `"subfaena"` o `"cycle"`): cuántas jornadas borró y cuántas de cada ciclo. Los ciclos y las subfaenas dejan su propio `delete` |
| `fromCycleId`, `moved`, `skippedPaid` | `moveWorkdaysToCycle` (`services/workdayBatches.js`) | mover jornadas al crear un ciclo desde otro (`action: "workdaysMove"`, a nombre del ciclo nuevo): cuántas pasaron y cuántas quedaron en el origen por estar en una nómina |
| `laborId`, `date`, `floorKey`, `amount`, `workers` / `deleted` | `addFloorBonuses`, `removeFloorBonuses` (`services/workdayBatches.js`) | asignar un piso del día a todos (`action: "floorApplyAll"`) o quitarlo con sus bonos (`action: "floorRemove"`), en el ciclo: el piso (`_piso` o `_piso_<envase>`), el monto y cuántos bonos escribió o borró |
| `status`, `count`, `docs` | `setPaymentStatusMany` (`services/dtePaymentStatus.js`) | marcar varias facturas de una vez (`action: "paymentStatusBatch"`): el estado nuevo, cuántas, y de cada una su `id`, su `folio` y el estado que tenía (`before`) |
| `cycleId`, `laborId`, `from`, `to`, `written`, `blocked`, `daysAdded`, `workersAdded` | `syncPrefixRange` (`services/harvestSyncService.js`) | sincronizar un prefijo de Pesajes QR (`action: "harvestSync"`, `entity: "qrPrefix"`): el rango, cuántas jornadas escribió, cuántas no tocó por estar en una nómina, y los días y las personas que agregó al ciclo |
| `ids`, `count`, `type`, `employerId`, `startDate` / `endDate`, `endReason` / `status`, `date` | `startEmployments`, `endEmployments`, `setSettlementStatus` (`services/employmentsService.js`) | una acción masiva sobre contratos y honorarios (`entity: "employment"`, sin `entityId`): los períodos que creó o tocó |
| `op: "applyAdvances"`, `count`, `total`, `advanceIds`, `sobrantes?` | `applyAdvancesToPayroll` | un log por nómina (`entity: "payroll"`) con los anticipos que descontó. `sobrantes: [{ advanceId, pedido, aplicado }]` son las aplicaciones recortadas |
| `op: "restoreAdvances"`, `count`, `advanceIds` | `restoreAdvancesFromPayroll` | los anticipos que soltó la nómina |
| `op: "setPayrollAdvances"`, `cambios` | `setPayrollAdvanceAmounts` | `cambios: [{ advanceId, antes, despues }]`: cuánto descontaba y cuánto descuenta la nómina de cada anticipo |
| `jobId`, `existingAccount?` | job `createUser` (`functions/index.js`) | el job que creó la cuenta (`entity: "user"`); `existingAccount` cuando se le dio acceso a una cuenta que ya existía |

> Consumidor: `Audit.jsx` → `fetchSatelliteLogs`. Al elegir un registro en "Buscar por registro" suma los logs satélite (trabajador → sus jornadas; transportista → sus vueltas y resúmenes). Un log de transporte sin `meta.carrierId` no aparece ahí.

---

## Nombres en español pendientes de migración

Campos y valores guardados en Firestore con nombre en español. El código los lee y escribe con ese nombre hasta que se migren. Cada uno se migra reescribiendo los documentos existentes y cambiando a la vez todo el código que lo usa, y los que lee otra app (la de escaneo o el portal) se coordinan con ella. El nombre propuesto sigue el Glosario de AGENTS.md.

| Colección | Campo o valor | Propuesto | Notas |
|---|---|---|---|
| `faenas`, `subfaenas` | las colecciones | `jobs`, `subjobs` | |
| `subfaenas`, `cycles`, `transports`, `qrPrefixes`, `priceBookEntries` | `faenaId`, `subfaenaId` | `jobId`, `subjobId` | `qrPrefixes` lo lee también la app de escaneo |
| `priceBookEntries` | `faenaLabel` | `jobLabel` | |
| `priceBookConfig` | `hiddenFaenaIds` | `hiddenJobIds` | |
| `users` | `faenaLayout` (con `faenaGroup`, `faenaColor`), `faenaLayoutUpdatedAt` | `jobLayout` (`jobGroup`, `jobColor`), `jobLayoutUpdatedAt` | |
| `payrolls`, `payrollSnapshots` | `cycleDetails[].faenaName`, `subfaenaName` | `jobName`, `subjobName` | el JSON de la nómina es contrato externo con el portal |
| `logs` | `entity: "faena"`, `"subfaena"` | `"job"`, `"subjob"` | los logs no se reescriben: la Auditoría tendría que leer los dos valores |
| `transportPayrolls` | la colección | `transportFortnights` | |
| `transportPayments` | `payrollId` | `fortnightId` | |
| `transportPayments` | `abonos` | `partialPayments` | mismo nombre que en `commitments` |
| `transports` | `lugar`, `destino` | `place`, `destination` | |
| `dteDocuments` | `kind`: `"venta"`, `"compra"` | `"sale"`, `"purchase"` | también va en el id del documento (`_V_`, `_C_`) |
| `dteDocuments` | `tipo`, `tipoLabel` | `dteType`, `dteTypeLabel` | |
| `dteDocuments` | `fechaEmision`, `periodo` | `issueDate`, `period` | |
| `dteDocuments` | `rutEmisor`, `razonSocialEmisor` | `issuerRut`, `issuerName` | |
| `dteDocuments` | `rutReceptor`, `razonSocialReceptor` | `receiverRut`, `receiverName` | |
| `dteDocuments` | `exento`, `neto`, `iva`, `otrosImpuestos` | `exempt`, `net`, `vat`, `otherTaxes` | |
| `dteDocuments` | `otroImpuestoCodigo`, `otroImpuestoCategory` (valor `"combustible"`) | `otherTaxCode`, `otherTaxCategory` (`"fuel"`) | |
| `dteDocuments` | `ivaRetenido`, `ivaRetenidoTipo`, `ivaNoRetenido`, `retencionTasa` | `withheldVat`, `withheldVatType`, `nonWithheldVat`, `withholdingRate` | los escribe el import del RCV y no están en la tabla de la colección |
| `dteDocuments` | `payments[].kind`: `"abono"`, `"neto"`, `"iva"` | `"partial"`, `"net"`, `"vat"` | `"total"` ya está en inglés |
| `companies` | `razonSocial` | `legalName` | |
| `contactCards` | `giro` | `businessActivity` | |
| `contactCards` | `type`: `"persona"`, `"empresa"` | `"person"`, `"company"` | |
| `contactCards` | `accounts[].titular`, `accounts[].rutTitular` | `holder`, `holderRut` | |
| `groupLeader` | `habilitado` | `enabled` | |
| `indicators` | `sueldoBase`, `dia`, `hora` | `baseSalary`, `dayValue`, `overtimeHourValue` | |
| `advances` | `type`: `"anticipo"`, `"bono"` (y el antiguo `"adelanto"`) | `"advance"`, `"bonus"` | |
| `advances` | `installments.cadence`: `"porPago"`, `"quincenal"`, `"mensual"` | `"perPayment"`, `"fortnightly"`, `"monthly"` | |
| `cycles` | `labors[].type`: `"cosecha"`, `"trato"`, `"tratoEtapas"`, `"tratoHE"` | `"harvest"`, `"piecework"`, `"pieceworkStages"`, `"overtimeDay"` | los otros tipos ya están en inglés |
| `cycles` | `labors[].tratoType` | `pieceworkType` | |
| `cycles` | `labors[].bonusManejo` | `drivingBonus` | el bono "M" (manejo: conducir) de las jornadas con horas extras |
| `cycles` | `dayPrices[laborId][date].piso` | `floor` | |
| `cycles` | `summaryTotals.pagar`, `summaryTotals.cobrar` | `pay`, `charge` | |
| `cycleSummaries` | `cobrar` | `charge` | |
| `workdays` | `hasManejo` | `hasDriving` | va con `labors[].bonusManejo` |
| `workdays` | `pisoOnly`, `comboKey: "_piso"` | `floorOnly`, `"_floor"` | el `comboKey` también va en el id del documento |
| `catalogs` | el doc `tratoTypes` | `pieceworkTypes` | el id del doc es el nombre del catálogo |
| `qrPrefixes` | `padron` | `roster` | lo lee también la app de escaneo |
| `logs` | `entity: "transportPayroll"`, `meta.auto: "emptyPayroll"` | `"transportFortnight"`, `"emptyFortnight"` | los logs no se reescriben: la Auditoría tendría que leer los dos valores |

## Diagrama (Mermaid)

```mermaid
erDiagram
    FAENAS ||--o{ SUBFAENAS : "tiene"
    SUBFAENAS ||--o{ CYCLES : "tiene"
    CYCLES ||--o{ WORKDAYS : "produce"
    WORKER ||--o{ WORKDAYS : "trabaja"
    WORKER ||--o{ ADVANCES : "recibe"
    WORKER ||--o{ EMPLOYMENTS : "tiene (workerId)"
    EMPLOYERS ||--o{ EMPLOYMENTS : "contrata (employerId)"
    PRINCIPALS |o--o{ EMPLOYMENTS : "mandante (principalId)"
    PAYROLLS ||--o{ WORKDAYS : "tag (payrollId)"
    PAYROLLS ||--o{ ADVANCES : "aplica (appliedPayrollId)"
    CYCLES ||--o| CYCLE_SUMMARIES : "configura cobro"
    CYCLES ||--o{ TRANSPORTS : "registra"
    CARRIERS ||--o{ TRANSPORTS : "ejecuta"
    CARRIERS ||--o{ TRANSPORT_PAYMENTS : "cobra"
    TRANSPORT_PAYMENTS ||--o{ TRANSPORTS : "agrupa (paymentId)"
    TRANSPORT_PAYROLLS ||--o{ TRANSPORT_PAYMENTS : "agrupa (payrollId)"
    CARRIERS ||--o{ CARRIER_PAYROLLS : "cobra"
    CARRIER_PAYROLLS ||--o{ TRANSPORT_PAYMENTS : "paga (items[].applications)"
    COMPANIES ||--o{ DTE_DOCUMENTS : "tiene (companyId)"
    COST_CENTERS ||--o{ INFORMAL_EXPENSES : "agrupa (costCenterId)"
    COMPANIES ||--o{ INFORMAL_INVOICES : "cobra (companyId)"
    FAENAS ||--o{ INFORMAL_INVOICES : "se cobra (jobId)"
    CYCLES ||--o{ INFORMAL_INVOICES : "se cobra (cycleId)"
    COMMITMENT_SERIES ||--o{ COMMITMENTS : "genera (seriesId)"
    COMPANIES ||--o{ COMMITMENTS : "cuenta (companyId)"
    QR_PREFIXES ||--o{ HARVEST_WEIGHTS : "origina (prefix)"
    HARVEST_WEIGHTS }o--|| WORKDAYS : "sincroniza hacia"
    USERS ||--o| FAENAS : "layout pref"
    USERS ||--o{ FUNCTION_JOBS : "encola (requestedBy)"
    LOGS }o--|| WORKER : "audita"
    LOGS }o--|| CYCLES : "audita"

    FAENAS {
        string id PK
        string name
    }
    SUBFAENAS {
        string id PK
        string faenaId FK
        string name
    }
    CYCLES {
        string id PK
        string faenaId FK
        string subfaenaId FK
        string label
        string status
        array  days
        array  labors
        map    dayPrices
    }
    CYCLE_SUMMARIES {
        string id PK "= cycleId"
        map    cobrar
        map    titles
        string updatedBy
    }
    WORKER {
        string id PK "RUT"
        string name
        array  bankDetails
        array  groupLeader
        array  idQr
    }
    WORKDAYS {
        string id PK
        string cycleId FK
        string laborId
        string workerRut FK
        string date
        number qty
        number amount
        string payrollId FK
    }
    PAYROLLS {
        string id PK
        string status
        array  cycleIds
        array  items
        array  advanceIds
        number total
    }
    ADVANCES {
        string id PK
        string type "anticipo|bono"
        string workerRut FK
        number amount
        number amountPaid
        array  payments
        map    installments
        string status "pending|partial|applied|cancelled"
        string appliedPayrollId FK
    }
    CARRIERS {
        string id PK
        string alias
        string type
        array  vehicles
        bool   active
    }
    TRANSPORTS {
        string id PK
        string carrierId FK
        string cycleId FK
        string date
        string kind
        number amount
        string status
        string paymentId FK
    }
    TRANSPORT_PAYMENTS {
        string id PK
        string carrierId FK
        string payrollId FK
        array  tripIds
        array  abonos
        number total "denormalizado"
        string status
    }
    TRANSPORT_PAYROLLS {
        string id PK
        string name
        array  paymentIds
        number total "denormalizado"
        string status
    }
    CARRIER_PAYROLLS {
        string id PK
        string name
        array  items "una fila por transportista"
        array  fortnightIds FK
        number total "denormalizado"
        string status
    }
    COST_CENTERS {
        string id PK
        string label
        string emoji
    }
    INFORMAL_EXPENSES {
        string id PK
        string costCenterId FK
        string companyId FK
        string date
        number amount
        string detail
    }
    INFORMAL_INVOICES {
        string id PK
        string companyId FK
        string jobId FK
        string subjobId FK
        string cycleId FK
        string clientRut
        string clientName
        string date
        number amount
        string paymentStatus
        number amountPaid
    }
    QR_PREFIXES {
        string id PK "el prefijo"
        string faenaId FK
        string cycleId FK
        string laborId
        bool   active
    }
    HARVEST_WEIGHTS {
        string id PK
        string prefix FK
        string rut FK
        string dateKey
        number amount
    }
    COMPANIES {
        string id PK
        string rut
        string razonSocial
        string alias
        bool   enabled
    }
    DTE_DOCUMENTS {
        string id PK "determinístico"
        string companyId FK
        string kind
        number tipo
        number folio
        string periodo
        number neto
        number iva
        number total
        string paymentStatus
        array  payments
    }
    USERS {
        string id PK "uid"
        string role "admin|user|harvest"
        bool   disabled
        string email
        string birthday
        map    greetings
        map    faenaLayout
    }
    FUNCTION_JOBS {
        string id PK
        string type
        map    params
        string status "pending|running|done|error"
        string requestedBy FK
    }
    LOGS {
        string id PK
        string action
        string entity
        string entityId
    }
```

> El diagrama se renderiza en VSCode (con extensión "Markdown Preview Mermaid") y en GitHub.

---

## Relaciones clave (texto)

- **faena → subfaena → cycle**: jerarquía estricta. Un ciclo siempre tiene `subfaenaId`.
- **cycle.labors[].workers[]**: array de RUTs (no es FK formal, pero apunta a `worker.id`).
- **workday.payrollId**: tag inverso. Una nómina "reclama" sus workdays vía `items[].workdayIds` y a la vez cada workday queda apuntando a la nómina.
- **advance.status / appliedPayrollId**: paralelo al de workdays — se "aplican" a una nómina y se "restauran" a `pending` si la nómina se borra.
- **transport.paymentId ↔ transportPayment.tripIds**: misma idea de tag bidireccional para transportistas. Lo mismo un nivel más arriba con **transportPayment.payrollId ↔ transportPayroll.paymentIds**.
- **Totales denormalizados (transporte)**: `transportPayments.total` y `transportPayrolls.total` son sumas guardadas, no calculadas al leer. El detalle imprimible suma las vueltas **en vivo**, mientras que el Balance de quincenas y la tarjeta de la quincena leen el campo — si divergen, es que algo escribió una vuelta sin propagar hacia arriba. La propagación vive en `transportsService.js` (`recalcPaymentTotal` → `recalcFortnightTotal`), disparada desde `tripsService.create/update/remove`, **no en las pantallas**. Los docs con `status: "paid"` quedan congelados y no se recalculan.
- **advance.amountPaid ↔ advance.payments[]**: `amountPaid` es la suma de `payments[]` y el `status` se deriva de comparar contra `amount`. Revertir una nómina filtra de `payments[]` las entradas de esa nómina y recalcula ambos — por eso el array no queda ordenado por fecha.
- **qrPrefix → harvestWeights → workdays**: los pesajes los escribe una app externa contra un prefijo de QR; el prefijo dice a qué (ciclo, labor) sincronizarlos. La sincronización agrupa por (trabajador, día, combo), sin los pesajes anulados, y escribe/actualiza `workdays`; borra las jornadas que escribió en el rango y quedaron sin pesajes, salvo las ya liquidadas — flujo de una sola dirección. La app admin escribe `harvestWeights` solo por la vía manual de Cosecha QR → Pesajes, que no dispara la sincronización: queda a cargo del operador.
- **costCenter → informalExpenses**: gastos sin respaldo tributario, deliberadamente separados de `dteDocuments` para no contaminar la data fiscal.
- **company + faena → informalInvoices**: cobros sin documento del SII, separados de `dteDocuments` por lo mismo. Cuelgan de una empresa y de una faena, y opcionalmente de una subfaena y un ciclo.
- **company → dteDocuments** (`companyId`): los DTE cuelgan de una empresa. El docId es **determinístico** (no autoId) → reimportar el mismo período es idempotente; el "replace por período" borra huérfanos y preserva `paymentStatus`/`payments` existentes.
- **commitmentSeries → commitments** (`seriesId`): un crédito crea todas sus cuotas de una; un recurrente se extiende día a día desde `generatedUntil`. Cada vencimiento se marca pagado o anulado por separado.
- **employments + workdays → feeLists / contributionLists**: una lista de honorarios o de imposiciones se arma con los días trabajados (jornadas del rango, por faena) de quienes estaban a honorarios con el empleador, y queda como copia: cambiar después las jornadas o la ficha no la toca.
- **worker → employments → employer**: cada período cuelga de una persona (`workerId`) y de un empleador (`employerId`). Las acciones masivas (contratar o terminar a varios) escriben en lotes con un solo log.
- **hiring → onboardingLinks → onboardingForms → worker + employments**: una contratación reparte un link por supervisor, cada persona envía su ficha de ingreso por el suyo, y la oficina la aplica: crea o pone al día la ficha (`workerId`) y crea el período (`employmentId`). Hasta entonces la ficha de ingreso no toca nada más.
- **catalogs / users**: docIds estables (nombre / uid), no autoId.
