# Transportes

En **Transportes** están los transportistas que llevan a la gente a las faenas, con sus vehículos y su tarifa, y las vueltas que hace cada uno. Las vueltas se anotan desde el ciclo y se le pagan al transportista con los resúmenes y las quincenas: ver [Pagar a los transportistas](/ayuda/pagar-transportes) y [Nómina de transporte](/ayuda/nomina-de-transporte).
<!-- preguntas: transportistas; quién lleva a la gente; vueltas de los buses; transporte de los trabajadores -->

## Los transportistas
<!-- preguntas: ver los transportistas; transportista propio o contratado; desactivar un transportista -->

La pestaña **Transportistas** muestra una tarjeta por cada uno. Lo primero que dice es **cuánto se le debe**, y debajo de dónde sale: sus resúmenes pendientes y sus vueltas sueltas. Al que no se le debe nada dice **✓ Al día**. Arriba, tres tarjetas juntan lo de todos: lo adeudado y a cuántos, los resúmenes pendientes y las vueltas sueltas.

![Los transportistas](help/transportes/01-transportistas.webp)

- **Búscalo** en el campo de arriba: por su alias, su nombre, el alias o la patente de un vehículo, o el titular o el RUT de su cuenta. No importan las tildes, las mayúsculas ni el orden de las palabras, y los puntos y el guion de una patente o un RUT dan lo mismo. Al lado dice cuántos de cuántos quedaron, y **Escape** lo limpia.
- **🏠 Propios** son los vehículos de la empresa: sus vueltas van en $0. **🚚 Contratados** cobran por vuelta.
- Toca una tarjeta para ver el resumen del transportista (ver más abajo).
- Al pie, **🚚 Vueltas** abre sus vueltas y **📋 Datos** copia su cuenta para pegarla en la transferencia. En el menú **⋯** están **🏦 la cuenta** (ver más abajo), **✏️ Editar** —su nombre, su tipo, su tarifa y sus vehículos— y **🚫 Desactivar**, que lo saca de las listas sin borrar lo que ya hizo. **Mostrar inactivos** los vuelve a mostrar, con **↺ Restaurar** en el mismo menú.

## Agregar un transportista
<!-- preguntas: cómo agrego un transportista; nuevo transportista; agregar un bus; agregar un vehículo; tarifa por vuelta -->

1. Toca **+ Transportista**.
2. Escribe el **Alias** (como se le dice) y el **Nombre**, y elige el **Tipo**: propio o contratado.
3. La **Tarifa por defecto** es lo que cobra por vuelta; se propone al anotar una vuelta.
4. En **Vehículos**, toca **+ Vehículo** por cada uno y escribe su alias en el aviso que aparece. Después completa la patente y la capacidad.
5. Toca **Guardar**.

![Un transportista nuevo](help/transportes/02-transportista.webp)

También se puede crear al anotar una vuelta, con **+ Nuevo transportista** en la lista de transportistas.

## La cuenta para transferirle
<!-- preguntas: dónde pongo la cuenta de un transportista; datos bancarios del transportista; copiar la cuenta del transportista; cambiar la cuenta de un transportista; cuenta rut de un transportista; a qué cuenta le transfiero; el transportista cambió de cuenta -->

La cuenta se ve en su tarjeta, sin entrar a ninguna ficha: el **titular** con su RUT, el **banco** con el tipo de cuenta y el **número**. Es la que usa la nómina de transporte para transferirle.

- **📋 Datos**, al pie de la tarjeta, la copia entera para pegarla en el portal del banco.
- Para cargarla o corregirla, **⋯** → **🏦 Agregar la cuenta** o **🏦 Cambiar la cuenta**. Un contratado que no la tiene muestra además **🏦 Agregar datos bancarios** en su tarjeta.
- Son los mismos campos de su ficha, y se guardan en ella: **RUT** y **nombre del titular**, **Banco**, **Tipo de cuenta**, **N° de cuenta** y el **Correo** al que llega el comprobante. **Cuenta RUT** llena la del Banco Estado desde el RUT del titular.
- El número se guarda solo con sus dígitos: escríbelo o pégalo como te lo muestre el banco —con puntos, guiones o ceros adelante—, que TeRRa los saca.
- Para transferirle hacen falta el **RUT del titular**, el **Banco** y el **N° de cuenta**. Sin los tres, la nómina de transporte lo manda a cheque (ver [Revisar los avisos](/ayuda/nomina-de-transporte#revisar-los-avisos)).

![La cuenta de un transportista](help/transportes/10-cuenta.webp)

## Anotar las vueltas del ciclo
<!-- preguntas: cómo anoto una vuelta; registrar el viaje del bus; anotar transporte en el ciclo; agregar una vuelta -->

1. En la grilla del ciclo, toca **🚐 Transportes**. Arriba se ven las vueltas del ciclo, su **Total** y lo que queda **Por pagar**.
2. Elige el día a la izquierda —en el teléfono, en la fila de arriba—: cada uno dice cuántas vueltas lleva y cuánto suman, y a la derecha se ven las del día elegido.
3. Toca **+ Agregar vuelta**.

![Las vueltas de un día del ciclo](help/transportes/03-vueltas-del-ciclo.webp)

4. En **Transportista y vehículo**, búscalo por su alias, su nombre o su vehículo: arriba salen los **RECIENTES** de este ciclo. Elige el **Vehículo**.
5. En **Cuándo y dónde** van la **Fecha**, el **Tipo** (vuelta o acercamiento), el **N° personas**, el **Lugar (origen)** y el **Destino**, y la **Labor** si el ciclo tiene varias y la vuelta es de una sola.
6. En **Cuánto se le paga**, la **Cantidad de vueltas** y la **Tarifa por vuelta**. Abajo queda el **Monto**, que es vueltas × tarifa.
7. Toca **Agregar vuelta**.

![Una vuelta nueva](help/transportes/04-agregar-vuelta.webp)

El recorrido y la tarifa llegan propuestos, para no escribirlos cada vez (ver más abajo).

## El recorrido y la tarifa que se proponen
<!-- preguntas: por qué viene lleno el origen y el destino; de dónde sale la tarifa de la vuelta; cambiar el recorrido propuesto; quitar lo que se propone; se llenó solo el destino; la vuelta llega con datos puestos -->

Una vuelta nueva llega con el **Lugar (origen)**, el **Destino** y la **Tarifa por vuelta** ya puestos, porque en una faena casi siempre son los mismos. Es una propuesta: escribe encima lo que corresponda.

- El recorrido es el de la vuelta más reciente del ciclo. La tarifa es lo último que se le pagó a ese transportista y, si nunca se le pagó, su **Tarifa por defecto**.
- Debajo de cada campo dice de dónde salió —*Sugerido de la vuelta del 07-oct*, *Lo que se le pagó el 07-oct*— y **Limpiar** lo deja en blanco. El aviso se va apenas escribes en el campo.
- Si en el ciclo se usó más de un recorrido, los otros quedan como botones bajo el **Destino**: toca uno para cambiarlo de una.
- A un transportista **🏠 Propio** no se le propone tarifa: sus vueltas van en $0.
- Al corregir una vuelta ya anotada no se propone nada: quedan los datos que tiene.

## Ver y corregir las vueltas
<!-- preguntas: ver todas las vueltas; corregir una vuelta; eliminar una vuelta; vueltas de un transportista; buscar una vuelta -->

La pestaña **Vueltas** lista las de todos los ciclos, por transportista, con el **Total filtrado**. **Expandir todos** abre las vueltas de cada uno.

![La lista de vueltas](help/transportes/05-vueltas.webp)

- Se filtra por **Transportista**, **Estado**, **Faena** y **Ciclo**. Por defecto muestra los últimos 90 días: cambia la fecha de **Mostrar**, o marca **ver histórico completo**.
- Cada vuelta se corrige con **Editar** y se elimina con **✕**, mientras no esté pagada.

## Poner el precio a las vueltas que no lo tienen
<!-- preguntas: vueltas sin precio; vuelta en cero; falta la tarifa de una vuelta; corregir la tarifa de varias vueltas -->

Cuando hay vueltas de transportistas contratados sin tarifa, en **Transportistas** aparece **⚠ Vueltas sin precio (N)**.

1. Tócalo: salen agrupadas por transportista, con su fecha, vehículo, vueltas y destino.
2. Escribe la tarifa de cada una, o toca **Usar $X en todas** para ponerles la tarifa por defecto del transportista.
3. Toca **Guardar**: se recalculan el monto de cada vuelta y el total de su resumen y su quincena.

![Las vueltas sin precio](help/transportes/06-sin-precio.webp)

Las vueltas de un transportista propio no aparecen: van en $0 a propósito.

## El resumen de un transportista
<!-- preguntas: cuánto se le debe a un transportista; resumen del transportista; deuda con el transportista; mandarle el detalle al transportista; abrir la quincena desde el transportista; pagar la quincena desde el resumen del transportista -->

Al tocar la tarjeta de un transportista se abre su resumen: una fila por quincena, los resúmenes sueltos (**Sin quincena**) y las **Vueltas sin resumen**, con lo pagado y lo pendiente de cada uno. Debajo, el detalle de las vueltas, con los abonos de cada resumen y, en uno pagado, su liquidación.

![El resumen de un transportista](help/transportes/07-resumen-transportista.webp)

- Arriba va **🏦 Cuenta para transferirle**, con **📋 Copiar** y **✏️ Cambiar**; al que no tiene, dice **⚠ Sin cuenta para transferirle** y ofrece cargarla ahí mismo. No entra en lo que se copia, se descarga ni se imprime: eso es para el transportista, que su cuenta ya la sabe.
- **Incluir pagados** suma lo ya pagado en un rango de fechas; **🚚 Detalle de quincenas** muestra también las vueltas de cada quincena.
- Toca el nombre de una quincena (**↗**) para abrirla encima. Es el mismo detalle de la pestaña **Quincenas**, con las filas de este transportista destacadas, y desde ahí se paga, se revierte y se agregan o sacan resúmenes igual que allá (ver [Pagar la quincena](/ayuda/pagar-transportes#pagar-la-quincena)). Al cerrarla, el resumen se pone al día con lo que cambió.

![Una quincena abierta desde el resumen del transportista](help/transportes/09-quincena-del-transportista.webp)

- **📋 Copiar imagen**, **📥 Descargar PNG** e **🖨 Imprimir** lo comparten tal como se ve.
- **📎 Archivos** junta las facturas y los comprobantes de todos sus resúmenes y abonos (ver [Adjuntar los comprobantes](/ayuda/pagar-transportes#adjuntar-los-comprobantes)).

## Si algo no funciona
<!-- preguntas: no aparece el transportista; no puedo editar una vuelta; no aparece el vehículo -->

- **No encuentro a un transportista**: revísalo en el buscador —filtra por alias, nombre, vehículo, patente, titular o RUT— y deja el filtro de tipo en **Todos**.
- **No aparece el transportista al anotar una vuelta**: está desactivado. Actívalo con **Mostrar inactivos** → **⋯** → **↺ Restaurar**.
- **No aparece el vehículo**: agrégalo en **⋯** → **✏️ Editar** → **+ Vehículo**.
- **No se puede editar ni eliminar una vuelta**: ya está pagada. Para cambiarla hay que revertir el pago de su quincena.
- **Una vuelta no aparece en la lista**: es de hace más de 90 días; marca **ver histórico completo**.
