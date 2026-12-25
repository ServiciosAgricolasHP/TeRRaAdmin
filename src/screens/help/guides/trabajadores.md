# Trabajadores

En **Trabajadores** está la ficha de cada persona: su RUT, su líder de grupo, cómo cobra y sus datos personales. La nómina, el archivo del banco y las boletas de honorarios sacan de aquí lo que necesitan. Esta guía busca a alguien, revisa su ficha y agrega a una persona nueva. Los contratos, los honorarios y las imposiciones tienen su propia guía: [Contratos, honorarios e imposiciones](/ayuda/contratos), y también la entrada de un grupo con sus fichas de ingreso: [Fichas de ingreso](/ayuda/fichas-de-ingreso).
<!-- preguntas: dónde están los trabajadores; ficha de un trabajador; datos de un trabajador; lista de trabajadores -->

## Buscar a alguien
<!-- preguntas: cómo busco a un trabajador; buscar por rut; encontrar a una persona; ver los trabajadores de un grupo; quiénes cobran en efectivo -->

La lista aparece al buscar o al elegir un filtro. Escribe parte del nombre, en cualquier orden ("perez ana" encuentra a Ana Pérez), o parte del RUT, con o sin puntos.

![La lista de trabajadores](help/trabajadores/01-lista.webp)

- Los filtros se combinan con la búsqueda: **👥 Líder**, **💵 Efectivo** o **🏦 Transferencia** y **📄 Contrato** (con contrato, a honorarios o sin nada, el empleador y el mandante). **✕ Limpiar filtros** los quita todos.
- Cuando hay alguien en esa situación aparecen además **⚠ Sin cuenta** (cobra por banco y le falta el banco o el número), **🔎 RUT 23–30M** (un RUT del tramo en que la importación de cosecha no sabe si es chileno o extranjero) y **⚠ Sin titular** (ver "Cobrar en la cuenta de otra persona").
- Toca un RUT para copiarlo sin puntos y con guion, listo para pegar.
- Cada fila dice si la persona cobra por **🏦 Transferencia** o en **💵 Efectivo**, y tiene **📊** (su resumen), **Editar** (su ficha) y **✕** (eliminarla).

## Agregar un trabajador
<!-- preguntas: cómo agrego un trabajador nuevo; crear un trabajador; inscribir a una persona; registrar a alguien nuevo; no encuentro al trabajador y quiero crearlo -->

1. Búscalo primero, por si ya existe. Si no aparece, toca **+ Nuevo trabajador**: lo que buscaste viene escrito en el **RUT** (si buscaste un número) o en el **Nombre**.
2. Completa el **RUT** y el **Nombre**. Si ya hay alguien con un nombre muy parecido, TeRRa lo muestra en **Posibles duplicados**: revisa que no sea la misma persona. Si de verdad es otra, marca la casilla para confirmarlo.
3. Elige su **Líder de grupo**. **+ Crear nuevo líder...** es solo para un grupo que todavía no existe.
4. Completa cómo cobra (ver la sección siguiente) y toca **Guardar**.

![Un trabajador nuevo con un posible duplicado](help/trabajadores/02-nuevo.webp)

También se puede agregar a alguien desde la grilla, al sumarlo a una labor: ver [Agregar a una persona a la labor](/ayuda/grilla-del-ciclo#agregar-a-una-persona-a-la-labor).

## Cómo cobra: banco o efectivo
<!-- preguntas: cambiar la cuenta de un trabajador; cuenta rut; pagar en efectivo; cambiar el banco; datos bancarios -->

En la ficha, **Forma de pago** dice cómo le llega la plata:

![La forma de pago en la ficha](help/trabajadores/03-forma-de-pago.webp)

- **🏦 Banco**: el **RUT de pago**, el **Tipo de cuenta**, el **Número de cuenta** y el **Banco**. Con Cuenta RUT, TeRRa pone el Banco Estado y el número (el RUT sin el dígito verificador).
- **🆔 Asignar Cuenta RUT** deja la Cuenta RUT del propio trabajador en un toque.
- **💵 Efectivo**: no va en el archivo del banco; la nómina lo junta en el efectivo. Si después vuelve a **🏦 Banco**, recupera la cuenta que tenía.
- Para cambiarlo en una sola nómina, sin tocar la ficha, se usa su vista previa: ver [Revisar la vista previa](/ayuda/nomina#revisar-la-vista-previa).
- El número de cuenta se guarda solo con sus dígitos: si lo pegas como lo muestra el banco, con guiones o puntos, la ficha los quita.

## Cobrar en la cuenta de otra persona
<!-- preguntas: el trabajador cobra en la cuenta de otro; cuenta de un familiar; titular de la cuenta; falta el titular; pagar a otra persona -->

Si el **RUT de pago** no es el del trabajador, la ficha pide el **Nombre del titular** (o **Nombre de quien cobra**, en efectivo). Va en el archivo del banco, así queda claro a quién se le pagó.

- En la lista, la columna **Titular** muestra ese nombre; en el teléfono, **Cuenta de**.
- Si falta, la lista dice **⚠ Falta el titular**, y el filtro **⚠ Sin titular** junta a todos a los que les falta. Escribe el nombre en la ficha y toca **Guardar**.

## Cobrar en la cuenta del líder
<!-- preguntas: cobra en la cuenta del líder; pagarle al líder del grupo; cuenta del líder; quién es el líder del grupo; el líder cobra por su grupo; lidera el grupo -->

Muchos cobran en la cuenta de su líder de grupo, que también tiene su ficha. Para que TeRRa la conozca:

1. En la ficha del líder, elige su grupo en **👥 Lidera el grupo** y toca **Guardar**. Un grupo lo lidera una sola ficha.

![El grupo que lidera la ficha](help/trabajadores/04-lidera-el-grupo.webp)

2. En la ficha de alguien del grupo, toca **👥 Cuenta del líder**, en **Forma de pago**: copia la cuenta del líder y su nombre como titular. Toca **Guardar**.

![Una persona que cobra en la cuenta de su líder](help/trabajadores/05-cuenta-del-lider.webp)

- Con la cuenta ya puesta, la forma de pago dice **👥 Cuenta de …, su líder**.
- El botón no aparece en la ficha del propio líder ni si el líder cobra en efectivo.
- No todos los del grupo tienen que cobrar en la cuenta del líder: se elige persona por persona.

## Varias fichas en la misma cuenta
<!-- preguntas: el líder cambió de cuenta; cuenta compartida; varios cobran en la misma cuenta; pasar a todo el grupo a la cuenta nueva del líder -->

Cuando una cuenta la usan varias fichas, como la del líder y su grupo, y su dueño pasa a otra cuenta, al tocar **Guardar** en su ficha TeRRa muestra las demás fichas que cobraban en la anterior, todas marcadas:

![Las fichas que cobran en la cuenta que cambia](help/trabajadores/06-cuenta-compartida.webp)

- **Guardar y cambiar N fichas** les pone la cuenta nueva a las marcadas. Desmarca a quien debe quedarse con la anterior.
- **Guardar solo esta** cambia solo esta ficha.
- Si la ficha pasa a efectivo, solo avisa que las otras siguen cobrando en esa cuenta.
- Una nómina ya generada guarda la cuenta de ese momento: toma la nueva al recalcularla.

## Datos personales
<!-- preguntas: dirección del trabajador; afp del trabajador; fecha de nacimiento; nacionalidad; estado civil; previsión de salud; teléfono del trabajador; sexo del trabajador -->

**Datos personales**, en la ficha, guarda la dirección, la comuna, el teléfono, el sexo, la nacionalidad, el estado civil, la fecha de nacimiento, la AFP y la salud: lo que piden los contratos y las boletas de honorarios. Viene plegado y dice cuántos de los 9 están completos; tócalo para abrirlo.

![Los datos personales de la ficha](help/trabajadores/07-datos-personales.webp)

## Compartir la ficha
<!-- preguntas: compartir la cuenta de un trabajador; mandar los datos de un trabajador; imagen con la cuenta; qr del trabajador; ficha para compartir -->

**🖼 Compartir**, al pie de la ficha, arma una tarjeta con el nombre, el RUT, la cuenta donde cobra y sus QR, sin datos personales ni contratos:

![La ficha para compartir](help/trabajadores/08-compartir.webp)

- **📋 Copiar imagen** la deja lista para pegar en WhatsApp o en un correo, y **⬇ PNG** la descarga.
- **Copiar texto** copia lo mismo como texto.
- Muestra lo guardado: si la ficha tiene cambios sin guardar, lo avisa.

## Ver lo que trabajó una persona
<!-- preguntas: cuánto ha ganado un trabajador; días trabajados de una persona; resumen del trabajador; detalle de jornadas de un trabajador -->

**📊**, en la fila de la persona, muestra lo que trabajó en los ciclos abiertos, día por día y con el total.

![El resumen de un trabajador](help/trabajadores/09-resumen.webp)

- **📂 Por ciclo** separa cada ciclo; **📜 Cronológico** junta todos los días en orden.
- **📂 Incluir ciclos cerrados** suma también los cerrados, dentro de las fechas que elijas.
- **📋 Copiar imagen**, **📥 Descargar PNG** e **🖨 Imprimir** lo comparten tal como se ve.
- **📊 Resúmenes por grupo**, arriba de la lista, arma lo mismo para varias personas a la vez.

## Corregir el RUT o eliminar a alguien
<!-- preguntas: corregir el rut; cambiar rut provisorio; cédula extranjera; eliminar un trabajador; borrar un trabajador duplicado -->

- El **RUT** se corrige en la ficha, por ejemplo de una cédula provisoria al RUT definitivo. Lo ya registrado con el RUT anterior sigue siendo de la misma persona.
- **✕** elimina a una persona solo si nada la nombra: ni días, ni anticipos o bonos, ni QR, ni contratos u honorarios, ni un lugar en las labores de un ciclo abierto. El aviso dice qué tiene. Una ficha duplicada con días se une a la otra con **🔀** (ver "Unir una ficha duplicada").
- Los **IDs QR** se ven en la ficha, pero se asignan en **Pesajes QR**.

## Unir una ficha duplicada
<!-- preguntas: trabajador duplicado; dos fichas de la misma persona; unir fichas; pasar las jornadas a otra ficha; rut provisorio de otra empresa; juntar dos trabajadores -->

Si una persona quedó con dos fichas, por ejemplo porque la importación de cosecha la creó con el RUT provisorio que le dio otra empresa, une la duplicada a la que se queda:

1. En la fila de la ficha duplicada, toca **🔀**.
2. Busca la ficha que se queda y toca **Unir con esta**.
3. Revisa lo que pasa. Si las dos tienen jornada el mismo día, en la misma labor y el mismo tipo, elige cuál queda; en cosecha también se pueden sumar.
4. Escribe **unir** y toca **Unir fichas**.

![Unir una ficha duplicada](help/trabajadores/10-unir-fichas.webp)

- Las jornadas sin nómina pasan a la ficha que se queda. Las que ya están en una nómina no se tocan.
- La ficha duplicada deja de aparecer en Trabajadores y en los buscadores. Sus pagos anteriores se ven en el historial de Nómina de la que se queda, y sus pesajes, en Cosecha QR con los de ella.
- Su RUT queda apuntando a la que se queda: la próxima importación calza con ella, y no se puede crear otra ficha con ese RUT.
- No se puede unir una ficha con QR, con anticipos o bonos con saldo, con contratos, o con jornadas sin nómina en un ciclo cerrado: el aviso dice qué resolver antes.

## En el teléfono
<!-- preguntas: trabajadores en el celular; buscar un trabajador desde el teléfono -->

En el teléfono la lista pasa a tarjetas, con los mismos datos y botones. Toca el RUT (📋) para copiarlo.

![La lista en el teléfono](help/trabajadores/11-telefono.webp)

## Si algo no funciona
<!-- preguntas: no aparece el trabajador; no me deja guardar la ficha; ya existe un trabajador con ese rut; no puedo eliminar un trabajador -->

- **La lista está vacía**: escribe al menos 2 letras o números, o elige un filtro.
- **"Ya existe un trabajador con ese RUT"**: búscalo por el RUT; puede estar con otro nombre.
- **"El RUT de pago es de otra persona"**: falta el **Nombre del titular**.
- **No se puede eliminar**: algo la nombra (días, anticipos, QR, contratos o una labor de un ciclo abierto); el aviso dice qué.
- **Alguien inscrito con el escáner no aparece**: aparece solo en menos de un minuto, o al tiro con **Recargar datos** en Nómina.
