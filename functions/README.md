# Cloud Functions — TeRRaAdmin

Backend de `arandanos-hp`. **La app no lo invoca por HTTP**: se le escribe un
documento en la colección `functionJobs` y un trigger de Firestore lo levanta, lo
ejecuta y escribe el resultado en el mismo documento. La UI mira ese documento
con un listener. Las únicas funciones HTTP son públicas: `harvestLookup`, la
consulta de los visores de la cosecha, y `onboardingForm`, la que recibe las
fichas de ingreso (abajo).

Hay nueve tipos de job:

- `ping` verifica el plomo de punta a punta (Consola admin → Ping al backend).
- `createUser` crea una cuenta en Authentication y su perfil en `users/{uid}`,
  con la contraseña que asigna el admin o una al azar (Usuarios → + Nueva
  cuenta).
- `setPassword` le asigna una contraseña a una cuenta con perfil que no es
  admin y cierra sus sesiones (Usuarios → Contraseña). La contraseña viaja en
  `params.password` y la función la quita del job al tomarlo
  (`SECRET_PARAMS`).
- `sendCommitmentDigest` envía ahora el correo de avisos de Cheques y pagos,
  marcado como prueba (Cheques y pagos → ⚙ Avisos → 📧 Enviar prueba).
- `publishPortal` publica una nómina en el portal de trabajadores, o la
  actualiza si ya estaba: una ficha por RUT y por nómina en
  `portalPayslips/{rut}/payslips/{payrollId}`, sus RUT en `portalIndex` y la
  lista de publicadas en `portalMeta/current` (`portal.js`; Nómina → detalle →
  🌐 Publicar en portal). Lee el JSON de la nómina armado con sus partes de
  jornadas (`payrollSnapshotWorkdays`), o entero si se guardó en un documento.
- `unpublishPortal` retira una nómina del portal, con sus fichas; las demás
  publicadas siguen (Nómina → detalle → 🚫 Retirar del portal).
- `backup` genera ahora un respaldo en JSON de la base, sin la auditoría
  (`backup.js`; Consola admin → 💾 Respaldos en JSON).
- `backupDownloadUrl` devuelve un enlace para bajar un respaldo, que vence en
  15 minutos (el botón ⬇ Bajar de esa misma tarjeta).
- `rebuildHarvestWorkers` rehace desde `worker` las fichas esenciales y los
  padrones de los prefijos QR, y cuenta en qué diferían
  (`harvestWorkers.js`; Pesajes QR → IDs QR → Reconstruir padrones, solo un
  admin).

Y dos funciones programadas, que dispara Cloud Scheduler con una cuenta de
servicio, así que tampoco necesitan invoker público:

- `commitmentsDaily` (`commitments.js`): todos los días a las 8:00 de Chile
  envía un correo con los cheques, cuotas y pagos que vencen en los días
  configurados, y extiende los pagos recurrentes. Los vencimientos que genera
  llevan `updatedAt`, con el que la app pone al día su copia.
- `weeklyBackup` (`backup.js`): los domingos a las 3:00 de Chile genera el
  respaldo en JSON.

Y dos triggers:

- `syncAccessClaim` (`access.js`): con cada escritura de `users/{uid}` le pone a
  la cuenta de Authentication la marca `appAccess` (una *custom claim*), `true`
  con perfil, sin `disabled` y sin el rol de cosecha (`harvest`), que revisan
  las reglas de Storage. La calcula
  desde el perfil vivo y la escribe solo si cambió, conservando las demás
  marcas. Un perfil sin cuenta en Authentication no hace nada.
- `syncHarvestWorker` (`harvestWorkers.js`): con cada escritura de
  `worker/{workerId}` que cambia lo que ve la app de escaneo (nombre, RUT, QR,
  líder, datos de pago) pone al día la ficha esencial (`harvestWorkers`) y la
  entrada de sus códigos en el padrón de cada prefijo. Parte de la ficha viva,
  así que una entrega repetida o fuera de orden deja lo mismo, y saca un código
  del padrón solo si sigue a nombre de esa ficha: un QR que pasó a otra persona
  queda con ella. No crea el documento de un prefijo que no existe. Va de a una
  (`maxInstances: 1`), porque liberar QR en bloque escribe muchas fichas del
  mismo prefijo, y reintenta si falla.

Y dos funciones HTTP públicas:

- `harvestLookup` (`harvestLookup.js`): la consulta de los visores de la
  cosecha que no inician sesión (cosechasAgrofrutos). Contesta una persona por
  RUT o por QR con sus pesajes, los líderes de grupo habilitados y el grupo de
  uno, con solo lo que muestra el visor: nunca datos de pago, correo, quién pesó
  ni el padrón, y el RUT parcial (`12.345.***-K`) salvo cuando se buscó por RUT.
  Lee `harvestWorkers`, `harvestWeights` (con el índice compuesto
  `rut + dateKey`), `qrPrefixes`, `catalogs` y `groupLeader`. Como la puede
  llamar cualquiera, se cuida sola: un tope de consultas por IP y otro por
  instancia (como mucho dos), cada respuesta un minuto en memoria y un máximo de
  pesajes por consulta; las cifras están al principio de `harvestLookup.js`.
  Cómo queda abierta, en "Las funciones públicas".
- `onboardingForm` (`onboarding.js`): recibe las fichas de ingreso del
  formulario público (el repo `fichaIngreso_HP`), que llena cada trabajador
  desde el link de una contratación, sin cuenta. Con un GET muestra de un link
  solo su contratación (la empresa, la contraparte, la labor, el día de
  entrada y si quedan cupos); con un POST guarda la ficha en `onboardingForms`
  y las fotos del carnet, si las trae (son opcionales), en Cloud Storage
  (`onboardingForms/{id}/front` y `…/back`), que desde el navegador solo ve
  una cuenta con acceso (`storage.rules`). Valida cada campo con las reglas de la ficha de TeRRa.
  Una ficha nueva gasta un cupo del link; el mismo RUT por el mismo link
  reemplaza la pendiente sin gastarlo, y la clave que devuelve cada envío
  (guardada solo en hash) deja corregirla aunque cambie el RUT. No toca
  `worker` ni `employments`: eso lo hace la oficina desde TeRRa. Se cuida
  igual que `harvestLookup`, con topes más holgados por IP (un grupo en la
  red móvil del campo puede salir por la misma IP), el tamaño y el tipo de
  cada foto, y un link que vence, se revoca o se llena; las cifras están al
  principio de `onboarding.js`.

Los siguientes están como TODO al final de `index.js`: restaurar una colección
desde un respaldo y más jobs para Usuarios.

## Respaldos en JSON

`backup.js` escribe en Cloud Storage `backups/{id}.json` con todas las
colecciones menos `logs` y las subcolecciones de `SUBCOLLECTION_GROUPS`, y una
ficha en la colección `backups`. Se guardan los últimos 12: al terminar uno se
borran los más antiguos, archivo y ficha. La forma del archivo está al
principio de `backup.js` y en `docs/data-model.md`.

Complementa el respaldo nativo diario de Firestore, que guarda 7 días y se
restaura a una base nueva (`firebase firestore:backups:schedules:list --database hpdatabase`).

Para que funcione en producción hay que hacer esto una vez, con la cuenta dueña
del proyecto:

1. **Activar Storage** en la consola de Firebase (Storage → Comenzar), en
   `us-central1`, junto a la base y las funciones. Las funciones usan el bucket
   por defecto; sin él, el respaldo termina con `no-bucket`.
2. **Publicar `storage.rules`** (en la raíz del repo) en Storage → Reglas, igual
   que `firestore.rules`: nadie lee ni escribe los respaldos desde el
   navegador, y los adjuntos de Cheques y pagos, Nómina y Transportes solo una
   sesión con la marca `appAccess`, que pone `syncAccessClaim`. Las funciones
   usan el admin SDK, que no pasa por reglas.
3. **Dejar que las funciones firmen el enlace de descarga.** Lo firma su cuenta
   de servicio, `NUMERO_DEL_PROYECTO-compute@developer.gserviceaccount.com`, que
   tiene que poder firmar en su propio nombre:
   - en IAM → Cuentas de servicio → esa cuenta → Permisos, darle a ella misma el
     rol **Creador de tokens de cuenta de servicio**
     (`roles/iam.serviceAccountTokenCreator`);
   - habilitar la **IAM Service Account Credentials API**.

   Sin eso el respaldo se genera igual, pero ⬇ Bajar responde `cannot-sign`, y
   el archivo se baja desde la consola de Google Cloud (Cloud Storage → el
   bucket → `backups/`). Con `gcloud`:

   ```bash
   SA=NUMERO_DEL_PROYECTO-compute@developer.gserviceaccount.com
   gcloud iam service-accounts add-iam-policy-binding $SA --member=serviceAccount:$SA \
     --role=roles/iam.serviceAccountTokenCreator --project arandanos-hp
   gcloud services enable iamcredentials.googleapis.com --project arandanos-hp
   ```
4. Si el respaldo termina con `storage-denied`, esa misma cuenta no puede
   escribir en el bucket: darle **Administrador de objetos de Storage** sobre él.

El respaldo lee la base entera, así que `runFunctionJob` tiene 1 GiB y 9 minutos
(los demás jobs terminan en segundos), igual que `weeklyBackup`.

## Por qué un trigger y no un callable

Las tres variantes de callable están cerradas en este proyecto, y conviene
saberlo antes de volver a intentarlas:

| Intento | Qué pasa |
|---|---|
| **Callable v2** | Corre sobre Cloud Run y necesita un binding IAM `allUsers` para que el navegador la invoque. La org policy del proyecto GCP prohíbe acceso público → **403 con cuerpo HTML** antes de llegar al código. El SDK recibe HTML donde espera JSON y reporta un error engañoso. Verificado con `curl` contra el endpoint desplegado. |
| **Callable v1** | Cloud Functions **1ª gen no existe en `southamerica-west1`**: Santiago no está entre sus 23 regiones. Encima esa región tampoco soporta App Engine, que gen1 necesita para el bucket de staging. El deploy falla con un 403 sobre `locations/southamerica-west1` que termina en *"or it may not exist"* — hay que leerlo por esa segunda mitad, no por la primera. |
| **Trigger de Firestore v1** | Solo dispara sobre la base `(default)`, y este proyecto tiene una sola base y se llama `hpdatabase`. |

Lo que sí funciona: **trigger de Firestore en v2**. Eventarc lo invoca con una
service account, así que no necesita el invoker público que la org policy
bloquea. Es el único camino que no pelea contra una restricción de plataforma.

De yapa, el patrón da cosas que un callable no: el progreso de un job largo es un
campo más del documento que la UI ya está mirando, y el job queda registrado.

## Las funciones públicas

La org policy bloquea el binding `allUsers`, no el acceso público en sí: Cloud
Run puede apagar la revisión de invoker de un servicio, y así lo deja abierto sin
ese binding. Es lo que usan `harvestLookup` y `onboardingForm`:

1. En el código va con `invoker: "private"`, así el deploy no intenta el binding
   `allUsers`, que fallaría.
2. Después de su **primer** deploy, la cuenta dueña apaga la revisión una vez
   desde Cloud Shell (https://shell.cloud.google.com/?project=arandanos-hp), que
   ya trae `gcloud`. El servicio de Cloud Run se llama como la función, en
   minúsculas:

   ```bash
   gcloud run services update harvestlookup --no-invoker-iam-check --region us-central1 --project arandanos-hp
   gcloud run services update onboardingform --no-invoker-iam-check --region us-central1 --project arandanos-hp
   ```

3. Los deploys siguientes la mantienen abierta: no se repite.

Con la revisión encendida responde 403 con una página HTML; abierta, un JSON:

```bash
curl "https://us-central1-arandanos-hp.cloudfunctions.net/harvestLookup?leaders=1"
```

CORS solo frena a los navegadores, así que una función pública no confía en él:
contesta lo mínimo y pone sus propios topes. Las demás funciones siguen sin
invoker público.

## Región y base — no tocar sin leer esto

- **Base**: `hpdatabase`. **No** es `(default)`; de hecho `(default)` no existe en
  este proyecto. El trigger lo declara con `database: "hpdatabase"`. Si eso no
  coincide, la función queda suscrita a una base inexistente y **nunca dispara,
  sin dar error**. Es el peor modo de falla que tiene este diseño.
- **Región**: `us-central1`. No es una preferencia: `hpdatabase` está en
  **`nam5`**, el multi-región de Estados Unidos, y un trigger de Firestore tiene
  que vivir en la ubicación de la base (`nam5` = us-central1 + us-central2).

  Vale la pena decirlo claro porque el código anterior apuntaba a Santiago: **los
  datos nunca estuvieron en Chile**. Poner la función en `southamerica-west1` no
  habría acercado nada — habría alejado la función de la base. Acá queda pegada a
  los datos, que es lo que importa cuando lee decenas de miles de documentos.

## La autorización se mudó a las reglas

Con un callable el portero era `context.auth` **dentro** de la función. Acá el
portero es la regla de Firestore que decide quién puede crear un documento en
`functionJobs` — o sea el mismo lugar donde ya vive la autorización del resto de
la app. La función confía en que si el documento existe, alguien con permiso lo
creó.

La regla está en [`firestore.rules`](../firestore.rules), en la raíz del repo, con
sus tests en `tests/rules/` (`npm run test:rules`). Se publica a mano, pegando el
archivo entero en la consola de Firebase (ver AGENTS.md → Tests). Si no está
publicada, el botón de la Consola falla con `permission-denied`.

Lo que exige para crear un job, y por qué:

- **Que lo pida un admin**: encolar trabajo del backend es una acción de admin.
- **`status == "pending"`** evita que un cliente cree un job ya marcado como
  `done` y así se saltee la ejecución, o lo cree en `running` para que la función
  lo descarte por el reclamo transaccional.
- **`requestedBy == request.auth.uid`** hace que nadie pueda encolar un job a
  nombre de otro. El campo es lo que queda en el registro de quién lo pidió.
- **Nadie edita ni borra un job desde el cliente.** La función escribe con el
  admin SDK, que no pasa por reglas.

Como la función da por hecho que el job lo creó alguien con permiso, **un job
delicado (un respaldo, por ejemplo) solo se suma si esa regla está publicada**.

## Convenciones

- **Runtime**: Node 24. Node 20 queda dado de baja en Google Cloud el
  2026-10-30: desde esa fecha no se puede crear ni actualizar una función con
  ese runtime, y las que lo sigan usando pueden quedar deshabilitadas. Node 24
  tiene soporte hasta octubre de 2028. Al cambiar de versión, mirar el
  calendario en https://cloud.google.com/run/docs/runtime-support.
- **Versión de Functions**: **v2** (`firebase-functions/v2`).
- **Un job nuevo** es una entrada más en el objeto `handlers` de `index.js`: una
  función `async` que recibe el job y `{ functionJobId }`, y devuelve lo que va al campo
  `result`. Si lanza, el job queda en `error` con el mensaje; si el error viene
  de `functionJobError(code, message)`, queda además `errorCode`, que la app puede
  reconocer. No hay que tocar el trigger.
- **Entrega al menos una vez**: Eventarc puede entregar el mismo evento dos
  veces. El job se reclama con una transacción antes de ejecutarse — eso es lo
  que separa "un backup" de "dos backups". No sacar ese bloque.
- **`retry: false`** a propósito: un job que falló se vuelve a pedir a mano.
  Reintentar solo es seguro cuando la operación es idempotente, y eso se decide
  por handler.
- **Secrets**: `defineSecret` de v2 (`firebase functions:secrets:set SERVICIO_API_KEY`).
  Ahora que estamos en v2 esto es el camino normal y no hay que usar
  `functions.config()`, que está deprecado. NUNCA secrets en `.env` ni en código.

## Prerequisitos para deployar

1. **Plan Blaze (pay-as-you-go)** activo. Cloud Functions no funciona en Spark.
2. **Firebase CLI** instalado y logueado: `npm i -g firebase-tools` + `firebase login`.
3. **APIs habilitadas** en GCP (las activa el primer deploy): Cloud Functions,
   Cloud Build, Artifact Registry, Cloud Run, **Eventarc** y **Pub/Sub** — las dos
   últimas son nuevas respecto de v1 y son las que hacen andar el trigger.
4. **Una cuenta dueña del proyecto** para el primer deploy de un trigger v2 (y
   para el de una región nueva). Ese deploy les da roles a cuentas de servicio
   del proyecto: `iam.serviceAccountTokenCreator` a la de Pub/Sub, y `run.invoker`
   y `eventarc.eventReceiver` a la de Compute. Sin permiso para tocar IAM se
   corta con *"We failed to modify the IAM policy for the project"*. La cuenta se
   elige con `--account` (`firebase login:list` muestra las disponibles).

## Setup local

```bash
cd functions
npm install
```

## Verificación local (antes de deployar)

```bash
npm run functions:verify     # desde la raíz del repo
```

Levanta los emuladores de **functions, firestore, auth y storage** con el
project id `demo-terra-test` y corre `functions/verify.mjs`, que encola jobs y
espera el resultado igual que lo hace la Consola, y les pide a las dos
funciones públicas por HTTP. Sale con código ≠ 0 si algo falla.

La primera vez, el emulador de Storage baja su runtime mientras las funciones
cargan, y la carga puede pasar de 10 s: el emulador avisa *"Failed to load
function definition"* y todos los jobs quedan en `pending`. Se vuelve a correr y
anda.

Existe porque iterar deployando es caro: cada corrida pasa por Cloud Build, tarda
minutos y factura. El prefijo `demo-` es la misma barrera que usan los tests e2e
— el SDK nunca contacta servidores de Google, así que no hay forma de tocar
`arandanos-hp` desde acá.

**Un job nuevo no se deploya sin sumarle sus chequeos a `verify.mjs`.** Tampoco
un cambio de una función pública. El emulador abre CORS a cualquier sitio, así
que la lista de sitios de esas funciones se prueba aparte.

> **Lo que la verificación local NO puede probar**: que el trigger esté suscrito a
> la base correcta. El emulador de Firestore todavía no soporta bases múltiples
> —lo avisa al arrancar— así que sirve una sola y el nombre le da igual. Eso
> solo se prueba en producción, y es exactamente lo que hace el botón de ping.

## Deploy

> Correr **`npm run functions:verify` primero**. Si falla, no deployar.

Deploy manual, fuera del pipeline de GitHub Actions (el CI/CD del repo solo cubre
el frontend). Automatizarlo requeriría guardar credenciales de Firebase como
secret en GitHub.

Desde la raíz del repo:

```powershell
# PowerShell — es la consola por defecto en esta máquina
$env:FUNCTIONS_DISCOVERY_TIMEOUT = "60"
firebase deploy --only functions
```

```bash
# Git Bash / WSL
FUNCTIONS_DISCOVERY_TIMEOUT=60 firebase deploy --only functions
```

PowerShell **no** entiende el prefijo `VAR=valor comando`: lo lee como el nombre
de un ejecutable y falla con `CommandNotFoundException`. El límite de discovery
solo hace falta para `deploy` — el emulador descubre las funciones sin él.

**Un trigger con `retry: true` exige `--force`.** Los que se reintentan
(`syncHarvestWorker`, `syncAttendanceCycle`, `syncAttendanceFaena`,
`syncAttendanceSubfaena`) tienen lo que Firebase llama una *failure policy*, y
el deploy se corta con *"Pass the --force option to deploy functions with a
failure policy"* la primera vez que se crea uno. Es una confirmación de que la
función es idempotente, y lo son: calculan desde el documento vivo, no desde el
evento, así que repetir la entrega deja el mismo valor. Un reintento se factura
como cualquier ejecución y puede durar hasta 7 días.

Para deployar solo lo que cambió, en vez de todo:

```bash
firebase deploy --only functions:syncAttendanceCycle,functions:runFunctionJob
```

### Correo de avisos (Cheques y pagos)

Los avisos salen de una cuenta Gmail con **contraseña de aplicación** (la cuenta
necesita verificación en dos pasos; la contraseña se crea en
*Cuenta de Google → Seguridad → Contraseñas de aplicaciones*). Antes del primer
deploy que incluya `commitmentsDaily`:

```bash
firebase functions:secrets:set SMTP_PASS   # pega la contraseña de aplicación
```

La contraseña queda en Secret Manager y no pasa por el repo. La dirección de esa
cuenta se carga en la app (⚙ Avisos → "Cuenta que envía"), junto con los
destinatarios. **`runFunctionJob` también usa el secreto**, así que sin él
tampoco se puede volver a deployar.

El primer deploy de `commitmentsDaily` habilita Cloud Scheduler y crea el
trabajo programado. Después, el botón 📧 Enviar prueba confirma que el correo
llega. Gmail permite unos 500 correos al día; acá sale uno.

En el emulador el correo no sale: `createMailer` usa un transporte JSON.

### Después del primer deploy

1. Que `firestore.rules` esté publicado en la consola (arriba). Sin eso el botón
   falla con `permission-denied`.
2. Ir a **Consola admin → 🧪 Ping al backend** y apretar el botón. Ese es el
   chequeo que la verificación local no puede hacer: prueba que el trigger esté
   realmente suscrito a `hpdatabase`.

El primer deploy puede tardar varios minutos: además de compilar, habilita
Eventarc y Pub/Sub y crea el trigger.

### Problemas conocidos

**"Permission denied while using the Eventarc Service Agent" en el primer
deploy.** Los permisos del agente de Eventarc tardan unos minutos en propagarse.
Se reintenta el mismo deploy a los ~5 minutos.

**`functions:verify` falla en la primera corrida del día con los jobs en
`pending`.** El emulador a veces no alcanza a registrar el trigger antes de que
arranque el script. Se vuelve a correr.

**"Failed to parse build specification" / timeout en el análisis.** La CLI le da
10 s al paso de discovery y en esta máquina no alcanza. Ver el
`FUNCTIONS_DISCOVERY_TIMEOUT` de arriba.

**Quedan funciones viejas dando vueltas.** `firebase functions:list` muestra qué
hay desplegado. Para borrar una:

```bash
firebase functions:delete <nombre> --region <región> --force
```

Ojo: cuando el proyecto queda **sin ninguna función**, `firebase-tools` tira
`Error: An unexpected error has occurred` — es un bug de la CLI armando un
backend vacío, no una falla del borrado. Confirmar con `functions:list` antes de
salir a buscar el problema.

**El ping expira a los 45 s.** O la función no está desplegada, o su trigger
quedó apuntado a otra base. `firebase functions:log` dice si llegó a correr: si
no hay ni una línea, el evento nunca le llegó.

## Logs

```bash
firebase functions:log
firebase functions:log --only runFunctionJob
```

## Agregar un job nuevo

Una entrada más en `handlers`. No se toca el trigger, ni la región, ni la UI que
espera el resultado.

```js
const handlers = {
  async ping(job) { /* ... */ },

  async miJob(job) {
    // `job` es el documento tal como lo creó el cliente. Validar `job.params`
    // acá antes de usarlo: lo escribió el navegador, no la función.
    const apiKey = process.env.SERVICIO_API_KEY;
    const res = await fetch("https://servicio-externo/...", {
      headers: { "X-API-Key": apiKey },
    });
    if (!res.ok) throw new Error("Upstream respondió " + res.status);
    return await res.json();   // esto es lo que va al campo `result`
  },
};
```

Del lado del cliente, `src/services/functionJobsService.js` crea el job
(`enqueueFunctionJob(type, params, user)`) y espera el resultado (`waitForFunctionJob(ref)`, que
resuelve con `done`, `error` o `timeout`). `NewAccountModal` en
`src/screens/Users.jsx` es el ejemplo completo, incluido un `errorCode` que pide
confirmación antes de reintentar.
