# Generar y pagar una nómina

Una nómina junta lo que se le debe a cada persona por los días anotados en uno o más ciclos, y lo separa en lo que va por transferencia y lo que se paga en efectivo. Esta guía arma una nómina, revisa sus alertas, descarga el archivo del banco, imprime los comprobantes y la marca pagada.
<!-- preguntas: cómo hago la nómina; cómo le pago a los trabajadores; pagar la semana; generar nómina -->

## Antes de empezar
<!-- preguntas: qué necesito para hacer la nómina; trabajador sin cuenta; cómo marco que alguien cobra en efectivo; formato del archivo del banco -->

- Los días de cada persona tienen que estar anotados en la grilla de sus ciclos.
- Cada persona necesita su cuenta en la ficha (en **Trabajadores**). Quien cobra en efectivo lleva **Efectivo** como banco; su efectivo se reparte en un sobre por **líder de grupo**.
- Los anticipos y bonos pendientes se descuentan solos al armar la nómina, salvo los que tienen una fecha de inicio que todavía no llega (ver la guía [Anticipos y bonos](/ayuda/anticipos-y-bonos)).
- El formato del archivo del banco se elige en **⚙ Configuración**, arriba en Nómina.

## Elegir los ciclos
<!-- preguntas: cómo hago la nómina; armar la nómina de la semana; generar una nómina nueva; cómo elijo los ciclos a pagar; qué ciclos entran en la nómina; pagar solo una labor -->

En la pestaña **Generar** están los ciclos abiertos, por faena, con lo que tienen pendiente de pago. Marca los que entran en esta nómina.

![Los ciclos con su pendiente](help/nomina/01-elegir-ciclos.webp)

- Si un ciclo tiene varias labores, debajo aparece **Labores a pagar**: desmarca las que no se pagan ahora. Quedan pendientes para la próxima.
- Los ciclos sin nada pendiente están ocultos (**Sin pendientes**).
- **+ Agregar persona** suma días puntuales de alguien, de cualquier ciclo abierto: sirve para pagarle a una persona sin pagar el ciclo entero.

Abajo se ve cuánto suma lo elegido. Toca **Continuar →**.

![Lo elegido y el botón para seguir](help/nomina/02-continuar.webp)

## Revisar la vista previa
<!-- preguntas: cómo reviso la nómina antes de guardar; cambiar a efectivo; cambiar a efectivo solo en esta nómina; pagar en efectivo solo esta vez; cambiar a transferencia; sacar a alguien de la nómina; cambiar el monto a pagar; datos faltantes; cuenta sospechosa; qué es una diferencia; la nómina es muy grande; qué es el peso de la nómina; no me deja guardar la nómina -->

La vista previa muestra a cada persona con lo que se le paga.

![La vista previa de la nómina](help/nomina/03-vista-previa.webp)

- **Nombre**: TeRRa propone uno con el año, el mes y la semana; se puede cambiar. **Tipo**: **Nómina**, o **Diferencia** para una nómina chica de ajuste, que se lista aparte.
- **Bruto** es lo producido; **Anticipo** y **Bono** lo que se descuenta o se suma; **A pagar** es el resultado, y se puede corregir a mano.
- **Pago**: toca **Banco** o **Efec.** para cambiar cómo cobra esa persona en esta nómina.
- La casilla de la izquierda deja a alguien fuera de esta nómina; sus días quedan pendientes.
- El filtro de arriba muestra solo banco, solo efectivo, los **⚠ Datos faltantes**, las **⚠ Cuenta sospechosa** o un grupo. Los botones de la derecha (**✓ Incluir**, **✗ Excluir**, **→ Efectivo**, **→ Banco**) se aplican a todos los que se ven.
- **Efectivo agrupado por líder**: un sobre por líder, con quiénes van en él.
- **🔎**, al lado del filtro, cuenta las alertas que faltan revisar (ver [Revisar las alertas](/ayuda/nomina#revisar-las-alertas)). Quien tiene una alerta 🔴 o 🟠 lleva un punto junto a su nombre.
- **⚖**, en la tarjeta **Total**, dice cuánto pesa la nómina. En amarillo se acerca al máximo que se puede guardar; en rojo no cabe y **Guardar nómina** queda apagado: arma dos nóminas, con menos ciclos o labores cada una.

**← Volver** regresa a los ciclos.

## Revisar las alertas
<!-- preguntas: qué son los puntos de colores; alertas de la nómina; revisar la nómina antes de pagar; jornada repetida; dos labores el mismo día; nombre parecido; la cuenta cambió; sin contrato; primera vez; marcar revisada; copiar las alertas; asignar el grupo; persona sin grupo; persona sin cuenta; alertas sin revisar -->

Mientras armas la nómina, TeRRa busca lo que conviene mirar antes de pagar: la misma jornada dos veces, más de una labor el mismo día, una cuenta que cambió desde la última nómina, alguien sin grupo o sin cuenta, un nombre parecido al de otra persona, días sin contrato, una cantidad muy sobre lo normal… El botón **🔎** cuenta las que faltan revisar, por color:

- 🔴 puede ser plata mal pagada.
- 🟠 conviene revisarla.
- ⚪ solo informa, como la primera vez de alguien en una nómina.

Toca **🔎** para abrir la revisión. Cada sección explica lo que encontró y, por persona, el día, la labor y los montos:

![Una sección de la revisión, abierta](help/nomina/04-revision.webp)

1. Corrige lo que esté mal: los días, en la grilla del ciclo; la cuenta o el grupo, en la ficha de la persona.
2. Marca **Revisada** lo que está bien, o la sección entera con **✓ Marcar todas revisadas**. Deja de contar y baja al final, con quién la marcó y cuándo.

- **Ver en la tabla** deja en la vista previa solo a las personas de esa sección. Tocar el punto junto a un nombre abre la revisión de esa persona.
- **📋 Copiar** (o **📋 Copiar todo**, arriba) copia lo que falta revisar como texto, para avisarle a quien corresponda.
- **Sin grupo** y **Sin cuenta** se arreglan ahí mismo: elige el grupo, que viene sugerido, o la forma de pago, y toca **Asignar grupo** o **Asignar forma de pago**. Queda guardado también en la ficha.
- Si una revisada cambia después (otro día, otro monto), vuelve a contar.
- La revisión no impide guardar. Si quedan alertas 🔴 sin revisar, **Guardar nómina** las muestra antes: **Revisar** abre la revisión y **Generar igual** sigue.

Lo revisado se guarda con la nómina. En su detalle, el mismo **🔎** abre la revisión, y se puede seguir marcando.

## Guardar la nómina
<!-- preguntas: cómo guardo la nómina; qué pasa al guardar la nómina; los días ya pagados no vuelven a salir -->

Toca **Guardar nómina**. Si hay anticipos en cuotas o cuentas con problemas, TeRRa pide confirmarlos.

**Qué pasa al guardarla:** los días quedan dentro de esta nómina y ya no aparecen como pendientes, así no se pagan dos veces. Los anticipos y bonos quedan aplicados. La nómina aparece en **Historial Nómina**, pendiente de pago.

## El historial de nóminas
<!-- preguntas: dónde están las nóminas; ver nóminas anteriores; renombrar una nómina; eliminar una nómina; buscar una nómina -->

![Una nómina pendiente en el historial](help/nomina/05-historial.webp)

Cada fila muestra el estado, cuántas personas, lo de banco, lo de efectivo y el total. Arriba se filtra por estado, por mes o por nombre, y las **Diferencias** van en su propia pestaña. Toca la fila para abrir el detalle.

**⋯** tiene las demás acciones:

![Las demás acciones de una nómina](help/nomina/06-mas-acciones.webp)

- **Solo transferencias**: ver "Pagar en dos tiempos".
- **Mover a Diferencias** (o a Nóminas) y **Renombrar**.
- **Eliminar**: borra la nómina y sus adjuntos, libera sus días (vuelven a quedar pendientes) y devuelve los anticipos. Si no se puede, dice qué hacer antes.

## El detalle de una nómina
<!-- preguntas: ver el detalle de la nómina; cuánto efectivo tengo que sacar; billetes y monedas; resumen por subfaena; copiar el resumen de la nómina; total bruto de la nómina; cuánto se produjo antes de anticipos; quién editó la nómina; cuándo se modificó la nómina; buscar en el resumen; ver la nómina por grupo; ver los grupos con su transferencia y su efectivo; imprimir un grupo -->

![El detalle de una nómina](help/nomina/07-detalle.webp)

- **Resumen**: lo de transferencias, lo de efectivo y el total. Si la nómina aplicó anticipos o bonos, también el **Bruto** (lo producido, antes de descontarlos y sumarlos) y **📋 Ver anticipos y bonos**, que los lista uno por uno (ver la guía [Anticipos y bonos](/ayuda/anticipos-y-bonos#despues-de-la-nomina)).
- **Estimar efectivo**: cuántos billetes y monedas sacar para armar los sobres, y cuánto lleva cada persona.
- La tabla del resumen, por subfaena (**Sin labores**) o por subfaena y labor (**Con labores**), con **Copiar**, **Descargar** e **Imprimir**. El buscador que está sobre el resumen la filtra por faena, subfaena, ciclo o labor.
- Más abajo, los ciclos de la nómina y las personas, con su propio buscador y sus filtros.
- Arriba, bajo el nombre, cuándo se editó por última vez y quién.
- Arriba, **Editar contenido** y **Recalcular** sirven para corregirla (ver la guía [Corregir una nómina](/ayuda/corregir-nomina)), y **📎 Adjuntos** guarda los comprobantes del pago (ver [Adjuntar los comprobantes del pago](/ayuda/nomina#adjuntar-los-comprobantes-del-pago)).

Las personas se ven de dos formas, que se eligen junto a sus filtros:

- **Por pago**: primero todos los de banco y después todos los de efectivo, cada uno separado por líder.
- **👥 Por grupo**: una tarjeta por líder, con su total y, adentro, primero los que cobran por transferencia y después los de efectivo, cada uno con su subtotal. **🖨 Imprimir**, en la tarjeta, imprime el detalle de ese grupo entero.

![Un grupo con su transferencia y su efectivo](help/nomina/08-por-grupo.webp)

TeRRa recuerda la forma que elegiste la próxima vez que abras un detalle.

## Descargar el archivo del banco
<!-- preguntas: cómo descargo el archivo del banco; subir la nómina al banco; descargar el excel de la nómina; archivo para transferencias; descargar el pdf de la nómina; guardar el detalle de pago en pdf; comprobantes en pdf -->

Al pie del detalle, toca **Descargar**:

![Las descargas de la nómina](help/nomina/09-descargar.webp)

- **Sólo Nómina**: la hoja que se sube al banco para hacer las transferencias.
- **XLSX completo**: la hoja del banco, el resumen, las transferencias y el efectivo.
- **Detalle de pago (PDF)** y **Comprobantes efectivo (PDF)**: lo mismo que se imprime (ver "Imprimir los comprobantes"), como archivo PDF, sin pasar por la ventana de impresión.
- **JSON**: toda la información de la nómina, como respaldo.

## Imprimir los comprobantes
<!-- preguntas: imprimir comprobantes de efectivo; hoja para firmar; detalle de pago para el trabajador; imprimir la nómina; los de transferencia en el comprobante; qué va en el sobre; detalle de producción del grupo -->

Al pie del detalle, toca **Imprimir**:

![Lo que se imprime](help/nomina/10-imprimir.webp)

- **Comprobantes efectivo**: por líder, dos hojas para firmar (**ORIGINAL — Líder** y **COPIA — Empresa**), con lo de cada persona que cobra en efectivo y la firma del líder. Bajo la firma, **Pagado por transferencia · no va en el sobre**: quienes del grupo cobran por transferencia, con su monto. Después va el detalle de producción del grupo entero, también de los de transferencia.
- **Detalle de pago**: el resumen y lo que produjo cada persona, por grupo. En cada grupo van primero los de transferencia y después los de efectivo, con el subtotal de cada uno.

![El comprobante de efectivo de un grupo, con los de transferencia bajo la firma](help/nomina/11-comprobante.webp)

Para guardarlos como archivo, usa **Descargar** (ver "Descargar el archivo del banco").

## Marcar la nómina pagada
<!-- preguntas: cómo marco la nómina pagada; ya pagué la nómina; cerrar la nómina; terminar la nómina -->

1. En el historial, toca **✓ Marcar pagada**.
2. Escribe **Pagado** para confirmar y toca **Confirmar**.

![Confirmar el pago](help/nomina/12-marcar-pagada.webp)

Los días quedan sellados con la fecha de pago. Si algún ciclo quedó pagado entero, TeRRa ofrece cerrarlo (ver "Cerrar un ciclo" en la guía [Faenas, subfaenas y ciclos](/ayuda/faenas-y-ciclos#cerrar-un-ciclo)):

![La oferta de cerrar los ciclos pagados](help/nomina/13-cerrar-ciclos.webp)

Para volver atrás, **⋯ → Marcar como no pagada**.

## Pagar en dos tiempos: primero las transferencias
<!-- preguntas: pagar las transferencias y el efectivo después; quedó debiendo el efectivo; solo transferencias; pagar el efectivo después; alguien ya cobró su efectivo -->

Cuando salen las transferencias pero el efectivo se entrega después:

1. **⋯ → Solo transferencias**, y escribe **Transferencias** para confirmar. La nómina sigue pendiente y su efectivo queda como deuda (**💵 Debiendo**).
2. Si alguien cobra antes que el resto, márcalo en el detalle: deja de contar como deuda.
3. Cuando se entrega el efectivo, toca **💵 Pagar efectivo** en el historial.

Mientras se debe, el efectivo aparece en **Generar** (**💵 Efectivo pendiente de antes**) y se puede sumar en **Estimar efectivo**, para llevar todo junto. Con las transferencias selladas la nómina no se puede editar ni eliminar; **⋯ → Revertir transferencias** lo deshace.

## Adjuntar los comprobantes del pago
<!-- preguntas: adjuntar el comprobante de la nómina; subir el comprobante del banco; adjuntar la cartola; adjuntar los comprobantes firmados; dónde guardo el archivo de la nómina pagada; ver los comprobantes de una nómina -->

Una nómina guarda los archivos que respaldan su pago: el comprobante de las transferencias que entrega el banco, la cartola o la foto de los comprobantes de efectivo firmados.

1. Abre el detalle de la nómina y toca **📎 Adjuntos**, a la derecha de la fila de botones de arriba.
2. Toca **📎 Elegir archivos**, arrastra los archivos al recuadro o pega una imagen con **Ctrl+V**. En el teléfono, **📷 Sacar foto** abre la cámara.

Cada archivo se sube apenas lo eliges, también con la nómina ya pagada. Se adjuntan fotos, imágenes y PDF, de hasta 10 MB.

![Los comprobantes de una nómina pagada](help/nomina/14-adjuntos.webp)

- En el historial, la nómina muestra **📎** con la cantidad de adjuntos.
- Al tocar un adjunto se abre el visor, y **✕** lo quita. El visor y los archivos que se aceptan funcionan igual que en Cheques y pagos (ver [Adjuntar la foto de un cheque, un comprobante o una factura](/ayuda/cheques-y-pagos#adjuntar-la-foto-de-un-cheque-un-comprobante-o-una-factura)).
- **🕘 Historial**, arriba en el detalle, anota lo que se adjuntó y lo que se quitó. Eliminar la nómina borra también sus adjuntos.

## La nómina en el portal de trabajadores
<!-- preguntas: portal de trabajadores; publicar la nómina en el portal; los trabajadores ven su pago; cuál nómina está en el portal; qué es el ícono del portal -->

En el portal de trabajadores, cada persona escribe su RUT y ve el detalle de su pago. El portal muestra las nóminas publicadas, que llevan **🌐 Portal** en el historial: a cada persona, la más reciente donde aparece, y le avisa si tiene más de una.

Publicar una nómina o retirarla del portal lo hace un administrador. Si se corrige una nómina ya publicada, pídele que la vuelva a publicar: el portal sigue mostrando la versión de antes. Una nómina publicada no se puede eliminar hasta que se retira del portal.

## Si algo no funciona
<!-- preguntas: no aparece un trabajador en la nómina; falta alguien en la nómina; no puedo eliminar la nómina; no aparece el ciclo en nómina; datos faltantes en la nómina -->

- **No aparece un ciclo en Generar**: está cerrado o no tiene nada pendiente (**Sin pendientes**).
- **No aparece una persona en la vista previa**: sus días ya están en otra nómina o todavía no tiene RUT (es temporal).
- **⚠ Datos faltantes**: a la persona le falta la cuenta o el banco. Complétalo en su ficha, en **Trabajadores**, y vuelve a armar la nómina, o pásala a efectivo.
- **No se puede eliminar ni editar la nómina**: tiene las transferencias selladas o está pagada. Revierte eso primero desde **⋯**.
