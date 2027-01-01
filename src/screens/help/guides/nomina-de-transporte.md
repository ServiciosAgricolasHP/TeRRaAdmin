# Nómina de transporte

Una **nómina de transporte** es un pago a varios transportistas de una vez: de ella sale la hoja que se sube al banco y, al pagarse, la plata de cada uno se reparte sobre sus resúmenes. La quincena junta lo que se debe de un período; la nómina, lo que se paga y cuándo, así que un pago puede cubrir resúmenes de dos quincenas, de media o de ninguna. Para armar los resúmenes y las quincenas, ver [Pagar a los transportistas](/ayuda/pagar-transportes).
<!-- preguntas: cómo armo la nómina de los transportistas; nómina de transporte; pagarles a todos los transportistas de una vez; transferirle a los transportistas; hoja del banco de los transportistas -->

## Armar la nómina
<!-- preguntas: crear una nómina de transporte; nueva nómina de transporte; a quién le pago; elegir de dónde salen los transportistas; pagar una quincena completa -->

1. En Transportes, abre la pestaña **Nóminas**. Arriba dice cuántos resúmenes quedan sin pagar.
2. Toca **+ Nueva nómina**.
3. Elige de dónde salen los transportistas. Viene elegido **Uno por uno**, que parte vacía:
   - **Uno por uno**: sobre las filas, **➕ Agregar transportista** lista a los que deben algo —dice cuántos quedan **con deuda sin agregar**—, cada uno con cuántos resúmenes debe y cuánto, y un **⚠ sin cuenta** al que no tiene para transferirle. Toca al que entra y queda en la nómina con el chip *a mano*; su **✕** lo saca. Cuando son muchos, el panel suma un buscador, por alias, nombre, vehículo o patente. Sirve con cualquier origen, así que a lo que ya trajiste se le puede sumar alguien que quedó fuera.
   - **Por quincena**: toca las quincenas que entran. Salen las que todavía tienen algo pendiente.
   - **Por fechas**: los resúmenes cuyo período toca el rango.
   - **Todo lo pendiente**: entra todo. Debajo aparece un botón por quincena y uno de **Resúmenes sueltos**: toca el que no quieres pagar y queda tachado y fuera.
4. Escríbele un **Nombre**. El **Período que cubre** lo calcula TeRRa con los resúmenes que paga.
5. Revisa las filas (ver [Elegir qué resúmenes paga cada uno](/ayuda/nomina-de-transporte#elegir-que-resumenes-paga-cada-uno)) y los avisos (ver [Revisar los avisos](/ayuda/nomina-de-transporte#revisar-los-avisos)).
6. Toca **Guardar nómina**.

![Elegir el origen de la nómina](help/nomina-de-transporte/02-origen.webp)

Con **Uno por uno** el panel queda siempre a mano, abierto sobre las filas.

![Agregar transportistas de a uno](help/nomina-de-transporte/09-uno-por-uno.webp)

Cada fila es un transportista, con lo que **Debe**, la **Forma de pago** y lo que **Se le paga**. El monto que propone es toda su deuda, aunque venga de resúmenes de otra quincena: la plata se reparte del resumen más antiguo al más nuevo, así que no puede aterrizar en uno que la fila no nombre.

- **🏦 Transferencia** o **🧾 Cheque**: la forma de pago nace en transferencia y, sin cuenta en su ficha, en cheque. Una fila sin cuenta muestra **⚠ Sin cuenta para transferirle · 🏦 Completar**, que abre los campos bancarios sin salir de la nómina y los guarda **en la ficha del transportista**; al guardar, la fila pasa sola a transferencia. Los datos del cheque se anotan al entregarlo, no acá.
- **✕** lo saca de la nómina. Abajo, **↩ Volver a traer** devuelve los que sacaste.
- Quien no debe nada no aparece: son los resúmenes en $0 de los transportistas propios.

Guardada, la nómina queda en la lista con su estado, su período, cuántos transportistas lleva y su total. **🏦** baja la hoja del banco y **✕** la elimina, mientras no haya pagado nada.

![La pestaña Nóminas](help/nomina-de-transporte/01-nominas.webp)

## Elegir qué resúmenes paga cada uno
<!-- preguntas: pagarle solo un resumen al transportista; abonar en la nómina de transporte; pagar menos de lo que debe; sacar un resumen de la nómina; elegir los resúmenes que paga la fila; pagar una parte en la nómina de transporte -->

Toca el **▸** del nombre para ver de qué resúmenes sale esa deuda, en el orden en que se van a cubrir: del más antiguo al más nuevo. Cada uno viene tildado (**☑**) y dice de qué quincena es, o que está suelto.

![El desglose de una fila](help/nomina-de-transporte/03-desglose.webp)

- **Destilda (☐) el que no va**: el monto de la fila baja a lo que suman los que quedan, y arriba dice "1 de 2 resúmenes".
- **↩ Volver a tildarlos todos** deja la fila como vino.
- **Para abonar, baja el monto a mano**: la plata se reparte entre los tildados, y cada uno dice cuánto le toca ("le abona $50.000") o que no le alcanza. Un monto mayor que lo que suman los resúmenes queda en rojo y no deja guardar.
- Un resumen que está **ya abonado entero** no recibe plata: lo que le falta es la marca de pagado, que se pone desde el resumen (ver [Liquidar un resumen](/ayuda/pagar-transportes#liquidar-un-resumen)).

![Una fila que paga solo uno de sus resúmenes](help/nomina-de-transporte/04-elegir.webp)

## Revisar los avisos
<!-- preguntas: qué significan los avisos de la nómina de transporte; no me deja guardar la nómina de transporte; el botón guardar está apagado; aviso naranja en la nómina de transporte; deja un resumen más antiguo sin pagar -->

Antes de guardar, TeRRa revisa las filas. Lo **rojo** no deja guardar, porque la fila no se puede pagar así:

- **Sin cuenta para transferirle**: va por transferencia y no tiene cuenta. Complétala ahí mismo con **🏦 Completar** o pásalo a cheque.
- **Sin resúmenes elegidos**: le destildaste todos, así que no pagaría nada.
- **Paga más de lo que se debe**: el monto es mayor que lo que suman los resúmenes que paga.

Lo **naranja** avisa y deja seguir; se despliega con **🔎 Ver N avisos**:

- **Deja un resumen más antiguo sin pagar**: elegiste uno más nuevo y dejaste fuera uno anterior. Se puede, pero conviene verlo.
- **La cuenta cambió** desde la última nómina que le transfirió.
- **Dos transportistas en la misma cuenta**.
- **Vueltas sin precio** en lo que se le paga: el total le queda corto (ver [Poner el precio a las vueltas que no lo tienen](/ayuda/transportes#poner-el-precio-a-las-vueltas-que-no-lo-tienen)).

## Bajar la hoja del banco
<!-- preguntas: archivo del banco de los transportistas; subir la nómina de transporte al banco; hoja del banco de transporte; excel para transferir a los transportistas -->

Toca **🏦** en la fila de la nómina, o **🏦 Hoja del banco** en su detalle. Baja un Excel con las filas de transferencia, en el mismo formato configurado para la nómina de trabajadores, que se sube al portal del banco igual que esa (ver [Descargar el archivo del banco](/ayuda/nomina#descargar-el-archivo-del-banco)).

Las filas de cheque no entran en la hoja. Una nómina sin transferencias no tiene hoja que bajar.

## Pagar las transferencias
<!-- preguntas: marcar pagada la nómina de transporte; ya transferí a los transportistas; pagar la nómina de transporte; cómo se reparte el pago entre los resúmenes -->

Transfiere primero en el banco y después márcalo en TeRRa:

1. En **Nóminas**, toca la nómina.
2. Toca **Pagar las transferencias**. La confirmación dice cuánto se reparte y entre cuántos.
3. Toca **Pagar**.

El detalle abre con **Pagado $X de $Y** y su barra: cuánto de la nómina ya salió. Debajo van el período que cubre, cuántos transportistas lleva y lo que falta por banco y por cheque, y una fila por transportista con su cuenta o su cheque, su estado y lo que se le paga.

![El detalle de la nómina](help/nomina-de-transporte/05-detalle.webp)

Cada fila deja un abono en los resúmenes que alcanza y marca pagados los que cubre enteros, con sus vueltas. Debajo del nombre queda dónde aterrizó cada peso: "cerró" el resumen que alcanzó a cubrir entero o "abonó" el que no, cada uno con su período.

![Confirmar el pago de las transferencias](help/nomina-de-transporte/06-pagar.webp)

La nómina queda **Pagada** recién cuando no falta ninguna fila; con algunas pagadas dice **A medias** y ya no se elimina.

## Entregar un cheque
<!-- preguntas: pagar con cheque a un transportista; entregar el cheque de la nómina; anotar el número del cheque; el cheque de la nómina de transporte va a cheques y pagos -->

Cada cheque se marca por su cuenta, cuando se lo entregas:

1. En el detalle de la nómina, toca **Entregado** en su fila.
2. Anota el **Banco**, el **N° de cheque** y la **Fecha del cheque**. Los tres se pueden dejar en blanco.
3. Toca **Marcar entregado**.

![Entregar un cheque](help/nomina-de-transporte/07-cheque.webp)

La plata se reparte sobre sus resúmenes igual que una transferencia. **El cheque en sí no se anota solo en Cheques y pagos**: si lo quieres ahí, anótalo aparte (ver [Anotar un cheque o un pago](/ayuda/cheques-y-pagos#anotar-un-cheque-o-un-pago)).

## Deshacer el pago de una fila
<!-- preguntas: me equivoqué al pagar la nómina de transporte; revertir el pago de un transportista; deshacer una transferencia de la nómina; sacar el abono que puso la nómina -->

Toca **↩** en la fila pagada y confirma con **Deshacer**. Se sacan los abonos que esa nómina escribió y vuelven a quedar pendientes los resúmenes que cerró; los abonos cargados a mano quedan donde están.

![Una nómina con filas pagadas](help/nomina-de-transporte/08-pagada.webp)

Se deshace una fila a la vez, así que una nómina mal armada se arregla fila por fila. Deshechas todas, la nómina vuelve a **Pendiente** y se puede eliminar con **✕** en su fila de la lista.

## Adjuntar, copiar e imprimir
<!-- preguntas: adjuntar la cartola del banco; comprobante de la nómina de transporte; imprimir la nómina de transporte; excel de la nómina de transporte; copiar la imagen de la nómina de transporte -->

En el detalle de la nómina:

- **📎 Adjuntos** guarda la cartola del banco y los comprobantes. Funciona igual que en el resto de la app, y se adjunta también con la nómina pagada, que es cuando llegan (ver [Adjuntar los comprobantes](/ayuda/pagar-transportes#adjuntar-los-comprobantes)).
- **📋 Copiar imagen**, **📥 PNG**, **📊 Excel** e **🖨 Imprimir** sacan la tabla que muestra el detalle: una fila por transportista con su titular, su cuenta o su cheque, su estado y lo que se le paga.

## Si algo no funciona
<!-- preguntas: no aparece un transportista en la nómina de transporte; no puedo eliminar la nómina de transporte; no me deja pagar una fila; la fila dice que sobra plata; no aparece la hoja del banco -->

- **Falta un transportista**: no debe nada en lo que elegiste, o no tiene ningún resumen pendiente. Las vueltas sueltas no son deuda hasta que entran en un resumen (ver [Armar los resúmenes de una faena](/ayuda/pagar-transportes#armar-los-resumenes-de-una-faena)).
- **No se puede eliminar la nómina**: ya pagó alguna fila. Deshace esos pagos con **↩** y después elimínala.
- **Una fila no se paga y avisa que sobra plata**: entre que se armó la nómina y ahora, al transportista se le abonó o se le pagó algo por fuera, así que ya no debe lo que la fila dice. Deshaz la nómina, o sácale esa fila y arma otra con lo que debe hoy.
- **No aparece 🏦**: todas sus filas van con cheque, así que no hay hoja del banco.
- **Un resumen quedó en $0 pero sigue Pendiente**: los abonos no lo cierran solos. Márcalo pagado desde el resumen (ver [Liquidar un resumen](/ayuda/pagar-transportes#liquidar-un-resumen)).
