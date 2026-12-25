# Administración

Lo que hace un administrador: las cuentas de quienes usan TeRRa, la auditoría de los cambios, la consola y los ajustes que solo un admin ve en otras pantallas. Las pantallas de admin están en el grupo **🛡️ Admin**, al final del menú.
<!-- preguntas: administrador; qué hace un admin; menú admin; pantallas de admin -->

## Dar acceso a una persona
<!-- preguntas: crear una cuenta; dar acceso a alguien; nuevo usuario; agregar un usuario; invitar a alguien a terra; cuenta para una supervisora; cuenta sin correo -->

En **👥 Usuarios**:

1. Toca **+ Nueva cuenta**.
2. Escribe su correo y, si quieres, un alias, el nombre que se ve en la app.
3. Elige el rol: **Usuario** ve todo TeRRa menos las pantallas de admin; **Terreno**, para las supervisoras de terreno, usa el escáner de la cosecha y la app de asistencia y, en TeRRa, ve solo Cosecha QR; **Admin** ve todo.
4. Elige la contraseña y toca **Crear cuenta**:
   - **Enviarle el correo para elegir su contraseña**, que viene marcado.
   - **Asignarle una contraseña**, para una cuenta sin correo real, como la de una supervisora: escríbela o toca **Generar**, y entrégasela. Una cuenta admin no puede.
   - **Ninguna por ahora**: queda con una al azar que nadie conoce, y después se elige con **Contraseña**.

![Las cuentas](help/administracion/01-usuarios.webp)

![Una cuenta nueva con la contraseña asignada](help/administracion/06-nueva-cuenta.webp)

Si el correo ya tenía una cuenta (de otra app de la empresa), TeRRa lo avisa y pide confirmar antes de darle acceso: quien conozca esa contraseña va a poder entrar.

Sin perfil en Usuarios, una cuenta no entra: ve una pantalla que muestra su correo, para que se lo mande a un admin.

## El rol, la contraseña y la suspensión
<!-- preguntas: hacer admin a alguien; quitar admin; cambiar el rol; suspender a un usuario; bloquear a un usuario; mandar el correo de contraseña a un usuario; asignar una contraseña; cumpleaños de un usuario -->

En la tarjeta de cada cuenta:

- **Rol** la cambia entre Usuario, Terreno y Admin, con lo que ve cada uno. Un admin ve las pantallas de este grupo y los ajustes de las otras; los datos los ven todos igual.
- **Suspender** le corta la entrada, y **Reactivar** se la devuelve. Un admin no se suspende: primero se le cambia el rol.
- **Contraseña** le manda el correo para elegir una nueva o, en una cuenta que no es admin, le asigna una: escríbela o toca **Generar**, y **Copiar** para entregarla. Al asignarla, las sesiones abiertas de la cuenta, en TeRRa y en el escáner, se cierran como mucho en una hora. TeRRa no la guarda.
- **Cerrar sesiones**, en una cuenta que usa el escáner, cierra la sesión de sus teléfonos apenas tienen señal, después de subir lo que les queda.
- **Cumpleaños** y **Saludos** personalizan la pantalla de carga y algunos mensajes de esa persona.

![La contraseña asignada a una cuenta](help/administracion/07-contrasena.webp)

Nadie cambia su propio rol ni suspende su propia cuenta, así siempre queda al menos un admin. Cada tarjeta muestra cuándo se vio a la persona por última vez y su último cambio.

## Ver desde dónde entra cada persona
<!-- preguntas: desde qué dispositivo entra; desde qué equipos entra un usuario; en qué navegador entra; qué versión de terra usa; desde qué computador entra; ponerle nombre a un computador; distinguir dos computadores -->

En **👥 Usuarios**, cada tarjeta lista los navegadores desde donde la persona abrió TeRRa en los últimos 30 días, del más reciente al más antiguo:

- el tipo de equipo (📱 teléfono o 💻 computador), el navegador y el sistema, y el modelo del teléfono cuando el navegador lo dice;
- **app instalada**, si entra desde la app instalada en el equipo;
- la versión de TeRRa que tenía y cuándo lo usó por última vez.

El tuyo dice **Este navegador**. Los que no se usan hace más de 30 días quedan detrás de **Ver … sin usar en 30 días**, y después de 60 días salen de la lista.

![Los navegadores de una cuenta](help/administracion/04-navegadores.webp)

Dos computadores con el mismo navegador se ven iguales ("Chrome en Windows"): el navegador no dice el nombre del equipo. Para distinguirlos, toca **✏️** junto al navegador, escribe un nombre, como "PC oficina", y toca **Guardar**.

![Ponerle nombre a un navegador](help/administracion/05-nombre-navegador.webp)

El nombre sale primero en la línea, en todas las cuentas que ya entraron desde ese navegador. Para quitarlo, déjalo vacío.

## Ver quién cambió algo
<!-- preguntas: quién cambió esto; auditoría; historial de cambios; quién borró; qué hizo un usuario; historial de un trabajador -->

**🛡️ Auditoría** guarda cada cambio: quién, cuándo y qué cambió.

- **🕒 Sesiones**: elige las fechas y toca **▶ Cargar**. Los cambios salen agrupados por persona, en sesiones de trabajo. **Gap sesión (min)** decide cuántos minutos sin cambios cortan una sesión.
- **🔍 Buscar por registro**: elige el **Tipo de registro** (un trabajador, un ciclo, un transportista…), toca **▶ Cargar** y elige uno. Sale todo su historial, de cualquier fecha; un trabajador trae también sus jornadas, y un transportista sus vueltas y resúmenes.

![Las sesiones de la auditoría](help/administracion/02-auditoria.webp)

Una edición guarda solo lo que cambió, con el antes y el después. Si una fila muestra un id en vez de un nombre, **🔎 Buscar nombres** los trae.

## La consola
<!-- preguntas: consola admin; respaldo de la base; cuántas lecturas hace la app; registro de lecturas; probar el backend; respaldo -->

**📟 Consola** reúne las herramientas de mantenimiento. Cada tarjeta lee recién al abrirla:

- **🧪 Ping al backend** prueba que las funciones del servidor respondan: las que crean cuentas, mandan los avisos y publican el portal.
- **💾 Respaldos en JSON**: se genera uno solo cada domingo, y **💾 Generar respaldo ahora** hace otro. **⬇ Bajar** baja uno.
- **📈 Registro de lecturas** enciende el registro de cuánto lee cada pantalla, hasta una fecha, y **📊 Informe de lecturas** lo muestra por pantalla, persona y hora.
- Los conteos por colección y de jornadas, para ver el tamaño de la base.

![La consola](help/administracion/03-consola.webp)

## Publicar una nómina en el portal
<!-- preguntas: publicar la nómina en el portal; actualizar el portal de trabajadores; cambiar la nómina del portal; sacar una nómina del portal; varias nóminas en el portal; no puedo eliminar una nómina publicada -->

1. Abre la nómina en **Nómina** y toca **🌐 Publicar en portal**, en su encabezado.
2. Confirma: se suma a las que ya están publicadas.

El portal muestra a cada persona la nómina más reciente donde aparece y, si aparece en más de una, le avisa cuántos pagos tiene (cada uno es un depósito distinto) para que revise cada detalle.

El historial marca con **🌐 Portal** cada nómina publicada, para todos. Si la corriges después, el botón dice **🌐 Actualizar en portal**: vuelve a publicarla para que el portal muestre lo corregido.

Para sacarla, **🚫 Retirar del portal**, en el mismo encabezado: el portal deja de mostrarla y las demás siguen. Una nómina publicada no se puede eliminar: primero se retira del portal.

## Ajustes de admin en otras pantallas
<!-- preguntas: formato del archivo del banco; destinatarios de los avisos; correo de avisos de cheques; importar la planilla de cheques; proyección de ingresos; importar trabajadores -->

- **Nómina**, **⚙ Configuración**: el formato del archivo del banco.
- **Cheques y pagos**: **⚙ Avisos** elige a quién le llega el correo de avisos, con cuántos días de anticipación y desde qué cuenta; **📧 Enviar prueba** lo manda ya. **📥 Importar Excel** suma la planilla de control de cheques, sin repetir los que ya están.
- **Facturación**: la pestaña **📈 Proyección** estima los ingresos de 12 meses a partir de los del año anterior.
- **📥 Migrar CSV** importa trabajadores desde un archivo: actualiza el nombre y el correo de los que ya están y crea los nuevos con su cuenta. **🧹 Limpiar pagados** suelta las jornadas de un ciclo que quedaron marcadas como pagadas por una nómina que ya no existe.

## Si algo no funciona
<!-- preguntas: una persona no puede entrar; no llega el correo de contraseña; no se publica el portal; no llegan los avisos -->

- **Alguien no puede entrar**: revisa en Usuarios que tenga su cuenta y que no esté suspendida. Si dice "Sin correo todavía", nunca ha entrado.
- **No le llega el correo para la contraseña**: que revise la carpeta de spam, o mándalo de nuevo con **Contraseña**. Si el correo no es real, asígnale una.
- **Crear una cuenta, publicar el portal o enviar la prueba de avisos no responde**: prueba el **🧪 Ping al backend** en la consola. Si falla, el problema es del servidor, no de la pantalla.
