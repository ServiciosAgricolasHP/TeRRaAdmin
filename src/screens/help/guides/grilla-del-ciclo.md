# Anotar jornadas en la grilla del ciclo

La grilla del ciclo es donde se anota lo que trabajó cada persona cada día. Esta guía usa una labor al día (Principal, Supervisión o Adicional); en cosecha, trato y horas extras las celdas se anotan igual, pero con sus propias columnas.
<!-- preguntas: cómo anoto lo que trabajó la gente; dónde se anotan las jornadas; cómo uso la grilla -->

## Abrir un ciclo
<!-- preguntas: dónde están los ciclos; cómo entro a un ciclo; cómo abro la grilla; dónde anoto los días trabajados -->

1. En **Faenas**, toca la tarjeta de la faena.
2. Debajo aparecen sus subfaenas con sus ciclos. En la fila del ciclo, toca **Abrir**.

![Una faena abierta, con su subfaena y su ciclo](help/grilla-del-ciclo/01-abrir-ciclo.webp)

## Lo que hay en la pantalla del ciclo
<!-- preguntas: qué es cada parte de la grilla; dónde veo el total del ciclo; para qué sirven las pestañas -->

![La pantalla del ciclo](help/grilla-del-ciclo/02-pantalla.webp)

1. **Las labores del ciclo**, una pestaña por labor. **+ Labor** agrega otra.
2. **Precios por día**: el monto sugerido de cada día.
3. **La grilla**: una fila por persona y una columna por día, con el total de cada persona a la derecha.

Arriba, las **métricas** muestran cuánto suma cada labor y el ciclo entero. **▼** pliega las métricas y los precios para darle más espacio a la grilla.

En la barra del ciclo, **🚐 Transportes** anota las vueltas de los buses (ver [Anotar las vueltas del ciclo](/ayuda/transportes#anotar-las-vueltas-del-ciclo)) y **📊 Resumen ciclo** abre el resumen para pagar y para cobrar (ver [El resumen del ciclo](/ayuda/resumen-del-ciclo)).

## Anotar el monto de un día
<!-- preguntas: cómo anoto el monto de un día; cómo pongo lo que ganó una persona; cómo escribo en una celda; cómo cambio un monto; cómo uso fórmulas -->

Una celda vacía muestra en gris el precio del día (por ejemplo, **+ $30.000**). **Un clic** lo anota tal cual.

![El precio sugerido en una celda vacía](help/grilla-del-ciclo/03-precio-sugerido.webp)

Para escribir otro monto, o cambiar uno que ya está:

1. **Doble clic** en la celda, o elígela con las flechas y aprieta **Enter**.
2. Escribe el monto y aprieta **Enter**. Se guarda solo y el cursor baja a la persona siguiente.

En una celda también se puede escribir una cuenta que empiece con `=`, por ejemplo `=350*54`, y queda el resultado.

## Cambiar el precio de un día
<!-- preguntas: cómo cambio el precio del día; el valor del día está mal; precio sugerido; cuánto se paga el día -->

En **Precios por día**, escribe el monto en la tarjeta del día. Es el que aparece sugerido en las celdas vacías de ese día. Cada tarjeta dice además cuántas personas trabajaron ese día.

![Los precios por día](help/grilla-del-ciclo/04-precios-del-dia.webp)

## Anotar o borrar varias celdas de una vez
<!-- preguntas: cómo pego desde Excel; cómo copio una columna; cómo selecciono varias celdas; cómo borro varias celdas; atajos de teclado -->

- **Elegir varias celdas** de un mismo día: haz clic en la primera y **Shift+clic** en la última (o Shift+↑/↓).
- **Ctrl+C** copia las elegidas, listas para pegar en Excel.
- **Ctrl+V** pega:
  - un solo valor llena todas las elegidas;
  - una columna copiada de Excel baja una línea por persona, desde la primera elegida.
- **Supr** deja las elegidas en cero.

![Varias celdas elegidas con Shift](help/grilla-del-ciclo/05-varias-celdas.webp)

Los atajos están siempre a mano: pasa el mouse sobre **⌨ Atajos**, arriba a la derecha.

## Deshacer un cambio
<!-- preguntas: me equivoqué; cómo deshago; cómo vuelvo atrás; borré algo sin querer; recuperar un monto -->

**Ctrl+Z** deshace la última edición. Un pegado o un borrado de varias celdas se deshace entero de una vez. Lo que cambiaste en otra labor se deshace desde esa labor.

## Agregar a una persona a la labor
<!-- preguntas: cómo agrego un trabajador al ciclo; sumar una persona a la grilla; falta alguien en la grilla; la persona no aparece; trabajador sin rut; trabajador nuevo; aviso de nombre parecido -->

1. Toca **+ Trabajador**.
2. Escribe al menos 3 letras del nombre, el apellido o el RUT, y toca a la persona.

![Buscar a la persona para agregarla](help/grilla-del-ciclo/06-agregar-persona.webp)

- **Si no existe**, toca **+ Crear nuevo trabajador** para darla de alta ahí mismo. La ficha parte con lo que buscaste: el RUT, si escribiste números, o el nombre.
- **⚠ Nombre parecido** aparece bajo un resultado, o bajo el nombre de una ficha nueva, cuando ya hay otra ficha con un nombre parecido. Revisa el RUT antes de elegir: los días que anotes en la ficha equivocada quedan a nombre de otra persona.

![Una ficha nueva con el aviso de nombre parecido](help/grilla-del-ciclo/06-crear-trabajador.webp)

- **Si todavía no tienes su RUT**, toca **+ Crear trabajador temporal**: queda en la grilla con una **T** y con **Asignar RUT** para completarla cuando llegue el dato, sin perder sus días.

## Agregar un día al ciclo
<!-- preguntas: cómo agrego un día; falta un día en la grilla; cómo quito un día; agregar fecha al ciclo -->

Toca **+ Día** y elige la fecha en el calendario.

![El botón para agregar un día](help/grilla-del-ciclo/07-agregar-dia.webp)

Para quitar un día, toca la **✕** de su fecha, sobre la grilla. Solo se puede si ninguna labor tiene producción ese día ni hay vueltas de transporte.

![Las fechas del ciclo, cada una con su ✕](help/grilla-del-ciclo/07-quitar-dia.webp)

## Anotar algo de un día
<!-- preguntas: cómo anoto que llovió; nota del día; observación de un día; comentario en una fecha -->

Toca la fecha en el encabezado de la grilla (la que tiene **📝**), escribe la nota y toca **Guardar**. La nota es de la labor en que estás: las otras labores del mismo día no la ven. Se lee al pasar el mouse sobre la fecha, y el 📝 se marca en color cuando el día tiene una. **◀** y **▶**, junto al título, pasan al día anterior o al siguiente que tenga algo en esa labor.

![Una nota del día, con la hoja de asistencia](help/grilla-del-ciclo/08-nota-del-dia.webp)

Dejar el texto vacío y guardar borra la nota. Con el ciclo cerrado, la nota y sus archivos se ven, pero no se cambian.

## Guardar la hoja de asistencia de un día
<!-- preguntas: subir la hoja de asistencia; adjuntar la planilla del día; foto de la asistencia; adjuntar una foto a un día; dónde guardo la hoja firmada; ver las fotos de un día -->

En la anotación del día, abajo, se suben fotos y PDF: la hoja de asistencia u otro respaldo de ese día.

1. Toca la fecha en el encabezado de la grilla.
2. Toca **📎 Elegir archivos**, arrastra los archivos al recuadro o pega una imagen con **Ctrl+V**. En el teléfono, **📷 Sacar foto** abre la cámara.
3. Con **✨ Limpiar las fotos** marcado, cada foto pasa antes por el escáner (ver "Limpiar la foto de una hoja").

Cada archivo se guarda apenas se sube, sin esperar a **Guardar**, y es de la labor en que estás. La fecha muestra **📎** cuando el día tiene archivos, y el resumen del ciclo los junta todos (ver [Las fotos y documentos del ciclo](/ayuda/resumen-del-ciclo#las-fotos-y-documentos-del-ciclo)). El visor, los archivos que se aceptan y la **✕** para quitar uno funcionan igual que en [Cheques y pagos](/ayuda/cheques-y-pagos#adjuntar-la-foto-de-un-cheque-un-comprobante-o-una-factura).

## Limpiar la foto de una hoja
<!-- preguntas: limpiar la foto; escanear la hoja; la foto salió chueca; enderezar la foto; dejar la hoja en blanco; la foto tiene sombra; foto torcida de la asistencia; subir la foto sin limpiar -->

**✨ Limpiar las fotos** deja la foto de una hoja como si se hubiera escaneado: recortada, derecha y con el papel en blanco. En la anotación del día viene marcado; al subir archivos en Cheques y pagos, Nómina o Transportes, se marca a mano. La foto se limpia en el navegador, sin enviarla a otro lado. Cada foto pasa por dos pasos, una a la vez:

1. **Las esquinas.** TeRRa busca la hoja y marca sus cuatro esquinas. Si no calzan, arrástralas hasta las esquinas de la hoja; **⤢ Toda la foto** las lleva a los bordes de la foto. Toca **Siguiente ▶**.

![Las esquinas de la hoja](help/grilla-del-ciclo/08-limpiar-esquinas.webp)

2. **La hoja lista.** Elige el filtro: **✨ Limpia** (el fondo blanco parejo, aunque la foto tenga sombras), **Blanco y negro** o **Sin filtro**. **📐 Enderezar las líneas** deja derechas las filas y las columnas de una tabla, aunque la foto se haya sacado en ángulo o la hoja esté curvada. Toca **Usar esta**.

![La hoja limpia, lista para subir](help/grilla-del-ciclo/08-limpiar-lista.webp)

- **Mantener original** sube la foto como venía, en cualquiera de los dos pasos, y **◀ Esquinas** vuelve al primero.
- La **✕** no sube esa foto y sigue con la siguiente.
- Los PDF se suben sin pasar por el escáner.

## Sueldo mensual: solo asistencia
<!-- preguntas: sueldo mensual; cómo marco la asistencia; trabajador mensual; no le pago por día; para qué sirve la M; contratado con sueldo -->

A quien tiene sueldo mensual no se le anotan montos, solo los días que vino:

1. Toca la **M** de su fila, a la derecha. La M queda verde.
2. Sus celdas pasan a ser casillas de asistencia: un clic marca ✓ y otro lo quita.

![Una persona con sueldo mensual](help/grilla-del-ciclo/09-mensual.webp)

Sus días entran a la nómina en $0: quedan pagados con ella y, si tiene un bono pendiente, lo cobra ahí. Si ya tenía días con monto, TeRRa pregunta si pasarlos a asistencia en $0; los que ya están en una nómina no se tocan.

## Ver la grilla por grupo
<!-- preguntas: ver por grupo; ver por líder; ocultar a los que no trabajaron; filtrar la grilla; ver solo los que tienen producción -->

- **Por grupo** junta a las personas según su líder de grupo, con un salto a cada grupo.
- **Por contrato** las junta en con contrato, a honorarios y sin nada: ver [Ver en la grilla quién tiene contrato](/ayuda/contratos#ver-en-la-grilla-quien-tiene-contrato).
- **Con producción** oculta a quien no tiene nada anotado en esta labor.

![Las vistas de la grilla](help/grilla-del-ciclo/10-por-grupo.webp)

## En el teléfono
<!-- preguntas: cómo anoto desde el celular; la grilla en el teléfono; usar la grilla en el teléfono -->

En el teléfono, la grilla pasa a ser una lista de personas con su total del ciclo, con un buscador arriba. Toca a una para abrir su ficha del ciclo, con una tarjeta por día; cada campo se guarda al salir de él. **🗂 Ver grilla completa** muestra la grilla de escritorio, y **📋 Ver por trabajador** vuelve a la lista. **📝 Anotación de un día…** abre la nota y los archivos de un día, con 📝 o 📎 en los que ya tienen algo.

![La lista de personas en el teléfono](help/grilla-del-ciclo/11-telefono.webp)

## Importar la cosecha de la empresa
<!-- preguntas: importar la cosecha; cargar el archivo de la empresa; importar el json de cosecha; la empresa manda lo cosechado; cosecha de otro contratista; extranjero con otro rut en la cosecha; la empresa cambió el rut; la persona viene con otro nombre; no aparece la ficha al importar -->

Cuando la empresa entrega lo que cosechó cada persona, se importa en una labor de **Cosecha** en vez de anotarlo a mano. El archivo es el JSON de cosecha de la empresa (hoy, el que genera el script de las planillas de Laguada). Los montos salen de los precios del ciclo: ponlos en **Precios** antes o después de importar, y se recalculan solos.

1. En la labor de cosecha, toca **📥 Importar cosecha** y elige el archivo.
2. Marca los contratistas que importas. Viene marcado el que trae más personas; si también le pagas a gente de otro, márcalo.
3. Revisa con qué calidad y envase del catálogo calza cada combo del archivo, y si se paga **por unidad del envase** o **por kilo**. Lo que elijas se recuerda para la próxima vez. Toca **Siguiente**.

![El archivo, los contratistas y los combos](help/grilla-del-ciclo/12-importar-archivo.webp)

4. Quien tiene el RUT y el nombre de una ficha calza solo. En **Por revisar** está el resto:
   - **Hay una ficha con el mismo nombre y otro RUT**: elige esa ficha.
   - **Su RUT es de una ficha con otro nombre**: la empresa pudo reasignar el RUT. Elige la ficha que corresponde o déjala fuera.
   - **Si la ficha no está en la lista** (por ejemplo, le dicen Patricio y la empresa lo trae como José), toca **🔍 Buscar otra ficha** y búscala por nombre o RUT.

   Cuando eliges a mano una ficha que no calzaba, el RUT y el nombre del archivo quedan guardados en ella, y la próxima vez calza sola. En **Nuevas** está quien no tiene ficha: se le crea una con el RUT del archivo. Con un RUT bajo 22 millones queda en el grupo **CHILENOS**; sobre 30 millones, en **EXTRANJEROS** y con pago en efectivo. Entre medio queda sin grupo ni forma de pago: complétala después en **Trabajadores**. Toca **Siguiente**.

![Las personas por revisar](help/grilla-del-ciclo/13-importar-personas.webp)

5. Revisa lo que se importa, día por día y comparado con lo que dice el archivo, y toca **Importar**. Las cantidades van por envase, y los kilos aparte. Mientras importa, la barra muestra en qué va.

![La revisión antes de importar](help/grilla-del-ciclo/14-importar-revisar.webp)

- Los pisos van con el mismo monto de la planilla. Si la empresa cuenta el piso por envase, cada envase lleva el suyo (ver [Piso](/ayuda/precios-del-dia#piso-un-bono-del-dia)).
- Volver a importar la misma semana reemplaza lo importado antes. Lo que ya está en una nómina no se toca.
- Los pisos escritos a mano en la planilla, sin fecha, no se importan: hay que anotarlos en la grilla.
- Si TeRRa dice que el archivo no es de un formato que conoce, o que su versión es otra, vuelve a generarlo con el script de las planillas y elígelo de nuevo.
- Para empezar de nuevo, por ejemplo después de una importación de prueba, usa **🧹 Limpiar labor** (ver "Limpiar una labor").

## Limpiar una labor
<!-- preguntas: limpiar la labor; borrar todas las jornadas de una labor; deshacer una importación; empezar la labor de nuevo; borrar la cosecha importada; vaciar el ciclo -->

**🧹 Limpiar labor**, en la barra de cualquier labor, borra todas sus jornadas (producción, pisos y asistencia), saca a sus personas y quita del ciclo los días que quedan vacíos. Sirve para volver a cargar una labor, por ejemplo una cosecha importada de prueba.

1. Abre la labor y toca **🧹 Limpiar labor**.
2. Lee lo que se borra y lo que queda, escribe **limpiar** y toca **Limpiar**.

![Limpiar una labor](help/grilla-del-ciclo/15-limpiar-labor.webp)

- Las jornadas que ya están en una nómina no se tocan, y su persona y su día quedan.
- Un día que usa otra labor, o que tiene vueltas de transporte, queda. Las vueltas no se borran: si hay vueltas sin pagar en los días de la labor, el diálogo lo avisa, para revisarlas en **🚐 Transportes**.
- Los precios y la labor quedan.
- No se puede con el ciclo cerrado ni en una labor sincronizada por QR.

## Si algo no se deja editar
<!-- preguntas: no puedo editar; no me deja escribir en la celda; celda bloqueada; por qué no puedo cambiar un monto; ciclo cerrado -->

- **El ciclo está cerrado.** Un ciclo cerrado queda congelado: para corregir algo hay que reabrirlo con **Reabrir ciclo**, arriba en la pantalla del ciclo o en su fila de Faenas.
- **La persona tiene sueldo mensual.** Sus celdas son de asistencia, no reciben montos (ver "Sueldo mensual").
- **La labor está sincronizada por QR.** La cantidad la escriben los pesajes; se corrige en **Cosecha QR**. Por lo mismo, en esa labor no se puede usar **📥 Importar cosecha**.
