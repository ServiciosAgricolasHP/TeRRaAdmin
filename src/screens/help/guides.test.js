import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { HELP_GUIDE_BY_PATH } from "../../components/layout/helpLinks";
import { parseGuide } from "../../utils/helpGuides";
import { buildHelpIndex, searchHelp } from "../../utils/helpSearch";
import { GUIDES } from "./guides";
import imageSizes from "./imageSizes.json";

const parsed = GUIDES.map((g) => parseGuide(g.id, g.source));
const index = buildHelpIndex(parsed);
const top = (q) => searchHelp(index, q, { isAdmin: true })[0]?.id;

describe("las guías de la ayuda", () => {
  it("cada guía tiene título y secciones, y cada sección sus preguntas de ejemplo", () => {
    for (const g of parsed) {
      expect(g.title, g.id).not.toBe(g.id);
      expect(g.sections.length, g.id).toBeGreaterThan(0);
      for (const s of g.sections) expect(s.questions.length, `${g.id}#${s.id}`).toBeGreaterThan(0);
    }
  });

  it("cada imagen existe en public/help y tiene su ancho y alto anotados", () => {
    for (const g of parsed) {
      for (const s of g.sections) {
        for (const [, src] of s.body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
          expect(fs.existsSync(new URL(`../../../public/${src}`, import.meta.url)), src).toBe(true);
          expect(imageSizes[src], src).toHaveLength(2);
        }
      }
    }
  });

  it("el botón ? de cada pantalla apunta a una guía que existe", () => {
    const ids = new Set(GUIDES.map((g) => g.id));
    for (const [, guideId] of HELP_GUIDE_BY_PATH) expect(ids.has(guideId), guideId).toBe(true);
  });
});

describe("preguntas típicas", () => {
  it.each([
    ["cómo anoto el monto de un día", "grilla-del-ciclo#anotar-el-monto-de-un-dia"],
    ["cómo agrego un trabajador al ciclo", "grilla-del-ciclo#agregar-a-una-persona-a-la-labor"],
    ["pegar una columna desde excel", "grilla-del-ciclo#anotar-o-borrar-varias-celdas-de-una-vez"],
    ["me equivoqué y quiero volver atrás", "grilla-del-ciclo#deshacer-un-cambio"],
    ["trabajador con sueldo mensual", "grilla-del-ciclo#sueldo-mensual-solo-asistencia"],
    ["no me deja escribir en la celda", "grilla-del-ciclo#si-algo-no-se-deja-editar"],
    ["importar la cosecha que manda la empresa", "grilla-del-ciclo#importar-la-cosecha-de-la-empresa"],
    ["extranjero con otro rut en la cosecha", "grilla-del-ciclo#importar-la-cosecha-de-la-empresa"],
    ["la persona viene con otro nombre en la cosecha", "grilla-del-ciclo#importar-la-cosecha-de-la-empresa"],
    ["factura informal del ciclo", "resumen-del-ciclo#cobrar-con-una-factura-informal"],
    ["imprimir las fotos de asistencia del ciclo", "resumen-del-ciclo#las-fotos-y-documentos-del-ciclo"],
    ["cobrar sin factura", "facturacion#cobrar-una-factura-informal"],
    ["volver a importar un mes", "facturacion#importar-el-registro-del-sii"],
    ["subir la hoja de asistencia del día", "grilla-del-ciclo#guardar-la-hoja-de-asistencia-de-un-dia"],
    ["la foto de la hoja salió chueca", "grilla-del-ciclo#limpiar-la-foto-de-una-hoja"],
    ["me sale nombre parecido al agregar", "grilla-del-ciclo#agregar-a-una-persona-a-la-labor"],
    ["borrar todas las jornadas de una labor", "grilla-del-ciclo#limpiar-una-labor"],
    ["deshacer una importación", "grilla-del-ciclo#limpiar-una-labor"],
    ["dos fichas de la misma persona", "trabajadores#unir-una-ficha-duplicada"],
    ["pasar las jornadas a otra ficha", "trabajadores#unir-una-ficha-duplicada"],
    ["cómo creo un fundo nuevo", "faenas-y-ciclos#crear-una-faena"],
    ["cómo agrego un cuartel a la faena", "faenas-y-ciclos#crear-una-subfaena"],
    ["cómo cierro un ciclo", "faenas-y-ciclos#cerrar-un-ciclo"],
    ["razón social de la faena", "faenas-y-ciclos#el-dueno-y-la-contraparte"],
    ["buscar una faena por rut", "faenas-y-ciclos#buscar-una-faena"],
    ["corregir un ciclo cerrado", "faenas-y-ciclos#reabrir-un-ciclo"],
    ["mover jornadas a otro ciclo", "faenas-y-ciclos#agregar-otro-ciclo-a-una-subfaena"],
    ["no me deja eliminar una faena", "faenas-y-ciclos#eliminar-un-ciclo-una-subfaena-o-una-faena"],
    ["cómo pago las horas extras", "precios-del-dia#jornadas-con-horas-extras"],
    ["qué es el piso", "glosario#piso"],
    ["cómo pongo el piso", "precios-del-dia#piso-un-bono-del-dia"],
    ["piso por envase", "precios-del-dia#piso-un-bono-del-dia"],
    ["precio por kilo de la cosecha", "precios-del-dia#cosecha-un-precio-por-calidad-y-envase"],
    ["varios precios en un día de trato", "precios-del-dia#a-trato-uno-o-varios-precios-por-dia"],
    ["cambié el precio y qué pasa con los montos", "precios-del-dia#cambiar-un-precio-que-ya-se-uso"],
    ["cómo agrego una labor", "precios-del-dia#agregar-una-labor-al-ciclo"],
    ["cómo armo la nómina de la semana", "nomina#elegir-los-ciclos"],
    ["descargar el archivo para el banco", "nomina#descargar-el-archivo-del-banco"],
    ["imprimir comprobantes para firmar", "nomina#imprimir-los-comprobantes"],
    ["ya pagué la nómina", "nomina#marcar-la-nomina-pagada"],
    ["pagar el efectivo después", "nomina#pagar-en-dos-tiempos-primero-las-transferencias"],
    ["cambiar a efectivo solo en esta nómina", "nomina#revisar-la-vista-previa"],
    ["qué son los puntos de colores en la nómina", "nomina#revisar-las-alertas"],
    ["marcar revisada una alerta", "nomina#revisar-las-alertas"],
    ["ver la nómina por grupo", "nomina#el-detalle-de-una-nomina"],
    ["descargar el detalle de pago en pdf", "nomina#descargar-el-archivo-del-banco"],
    ["los de transferencia en el comprobante", "nomina#imprimir-los-comprobantes"],
    ["cambiar a alguien a efectivo", "trabajadores#como-cobra-banco-o-efectivo"],
    ["falta alguien en la nómina", "nomina#si-algo-no-funciona"],
    ["se me olvidó una persona en la nómina", "corregir-nomina#agregar-los-dias-de-una-persona"],
    ["cómo agrego a una persona a nómina", "corregir-nomina#agregar-los-dias-de-una-persona"],
    ["cambié un monto en la grilla después de hacer la nómina", "corregir-nomina#traer-los-cambios-de-la-grilla-recalcular"],
    ["sacar un ciclo de la nómina", "corregir-nomina#agregar-o-sacar-ciclos-y-labores"],
    ["quitar a un trabajador de la nómina", "corregir-nomina#sacar-a-una-persona"],
    ["sacar un grupo de la nómina", "corregir-nomina#sacar-un-grupo-entero"],
    ["traer toda la labor a la nómina", "corregir-nomina#traer-toda-una-labor"],
    ["recalcular no trae a una persona", "corregir-nomina#traer-los-cambios-de-la-grilla-recalcular"],
    ["agregar otro ciclo a la nómina", "corregir-nomina#agregar-o-sacar-ciclos-y-labores"],
    ["cambiar los ciclos de la nómina", "corregir-nomina#agregar-o-sacar-ciclos-y-labores"],
    ["cómo anoto un anticipo", "anticipos-y-bonos#anotar-un-anticipo"],
    ["cómo ordeno los anticipos", "anticipos-y-bonos#ordenar-la-lista"],
    ["los anticipos del mismo día salen mezclados", "anticipos-y-bonos#ordenar-la-lista"],
    ["descontar el anticipo en cuotas", "anticipos-y-bonos#descontar-un-anticipo-en-cuotas"],
    ["descontar el anticipo desde diciembre", "anticipos-y-bonos#descontar-un-anticipo-desde-una-fecha"],
    ["sacar un anticipo de la nómina", "anticipos-y-bonos#quitar-un-anticipo-o-un-bono-de-una-nomina"],
    ["el anticipo se aplicó solo al recalcular", "anticipos-y-bonos#elegir-los-anticipos-y-bonos-al-recalcular"],
    ["qué significa parcial", "glosario#anticipo-bono-y-cuota"],
    ["el anticipo quedó parcial", "anticipos-y-bonos#despues-de-la-nomina"],
    ["el anticipo es más grande que lo que gana", "anticipos-y-bonos#como-los-aplica-la-nomina"],
    ["pagar un bono a un trabajador", "anticipos-y-bonos#anotar-un-bono"],
    ["cambiar el monto de un bono en la nómina", "anticipos-y-bonos#editar-un-bono-que-ya-aplico-la-nomina"],
    ["me equivoqué en el bono y ya está en la nómina", "anticipos-y-bonos#editar-un-bono-que-ya-aplico-la-nomina"],
    ["cuánto le cobro al cliente", "resumen-del-ciclo#para-cobrar-las-tarifas"],
    ["agregar un día al cobro", "resumen-del-ciclo#ajustar-un-dia-o-agregar-uno"],
    ["cobrar con iva", "resumen-del-ciclo#iva-descuento-y-columnas"],
    ["no puedo copiar el resumen", "resumen-del-ciclo#copiar-descargar-imprimir-y-excel"],
    ["importar ciclos anteriores", "resumen-del-ciclo#juntar-labores-o-traer-las-de-otro-ciclo"],
    ["cómo agrego un transportista", "transportes#agregar-un-transportista"],
    ["cómo anoto una vuelta", "transportes#anotar-las-vueltas-del-ciclo"],
    ["cambiar el recorrido propuesto", "transportes#el-recorrido-y-la-tarifa-que-se-proponen"],
    ["por qué viene lleno el destino", "transportes#el-recorrido-y-la-tarifa-que-se-proponen"],
    ["vueltas sin precio", "transportes#poner-el-precio-a-las-vueltas-que-no-lo-tienen"],
    ["mandarle el detalle al transportista", "transportes#el-resumen-de-un-transportista"],
    ["abrir la quincena desde el transportista", "transportes#el-resumen-de-un-transportista"],
    ["no aparece un resumen pagado", "pagar-transportes#si-algo-no-funciona"],
    ["balance de quincenas", "pagar-transportes#ver-cuanto-se-debe"],
    ["generar los resúmenes de transporte", "pagar-transportes#armar-los-resumenes-de-una-faena"],
    ["abono al transportista", "pagar-transportes#anotar-un-abono"],
    ["crear una quincena", "pagar-transportes#armar-la-quincena"],
    ["marcar la quincena pagada", "pagar-transportes#pagar-la-quincena"],
    ["liquidar un resumen con abonos", "pagar-transportes#liquidar-un-resumen"],
    ["pagar el saldo del resumen", "pagar-transportes#liquidar-un-resumen"],
    ["pagar un resumen sin quincena", "pagar-transportes#pagar-un-resumen-por-su-cuenta"],
    ["pagar un resumen que está en una quincena", "pagar-transportes#pagar-un-resumen-por-su-cuenta"],
    ["cómo armo la nómina de transporte", "nomina-de-transporte#armar-la-nomina"],
    ["hoja del banco de los transportistas", "nomina-de-transporte#bajar-la-hoja-del-banco"],
    ["abonar en la nómina de transporte", "nomina-de-transporte#elegir-que-resumenes-paga-cada-uno"],
    ["entregar el cheque de la nómina", "nomina-de-transporte#entregar-un-cheque"],
    ["deshacer el pago de una fila de la nómina", "nomina-de-transporte#deshacer-el-pago-de-una-fila"],
    ["qué es una nómina de transporte", "glosario#transportista-vuelta-resumen-y-quincena"],
    ["agregar vueltas a un resumen ya creado", "pagar-transportes#agregar-vueltas-que-llegaron-despues-del-resumen-o-la-quincena"],
    ["se me olvidó una vuelta en la quincena", "pagar-transportes#agregar-vueltas-que-llegaron-despues-del-resumen-o-la-quincena"],
    ["agregar un resumen a la quincena", "pagar-transportes#agregar-vueltas-que-llegaron-despues-del-resumen-o-la-quincena"],
    ["adjuntar la factura del transportista", "pagar-transportes#adjuntar-los-comprobantes"],
    ["comprobante del abono al transportista", "pagar-transportes#adjuntar-los-comprobantes"],
    ["qué es un adjunto", "glosario#adjunto-y-visor"],
    ["cómo importo las facturas del SII", "facturacion#importar-el-registro-del-sii"],
    ["marcar una factura pagada", "facturacion#marcar-si-una-factura-esta-pagada"],
    ["abono a una factura", "facturacion#anotar-un-pago-o-un-abono"],
    ["cuánto nos deben los clientes", "facturacion#ver-lo-que-falta-por-cobrar"],
    ["iva a pagar del año", "facturacion#el-resumen-del-ano-y-el-iva"],
    ["gasto sin factura", "facturacion#centros-de-costo-y-gastos-informales"],
    ["anotar un cheque", "cheques-y-pagos#anotar-un-cheque-o-un-pago"],
    ["crédito en cuotas", "cheques-y-pagos#un-credito-en-cuotas-o-un-pago-recurrente"],
    ["pago sin iva", "cheques-y-pagos#el-iva-de-un-pago"],
    ["cheque protestado", "cheques-y-pagos#aplazar-protestar-reprogramar-o-anular"],
    ["pagué con intereses", "cheques-y-pagos#marcar-un-pago-o-un-cheque-cobrado"],
    ["cuándo terminamos de pagar el crédito", "cheques-y-pagos#el-informe-de-deudas"],
    ["cuánto le debemos a un proveedor", "cheques-y-pagos#el-informe-de-una-contraparte"],
    ["abonar a un pago comprometido", "cheques-y-pagos#abonar-a-una-deuda-o-a-un-pago-comprometido"],
    ["subir la foto del cheque", "cheques-y-pagos#adjuntar-la-foto-de-un-cheque-un-comprobante-o-una-factura"],
    ["adjuntar la factura de un pago", "cheques-y-pagos#adjuntar-la-foto-de-un-cheque-un-comprobante-o-una-factura"],
    ["apuntar el qr al ciclo nuevo", "cosecha-qr#apuntar-un-prefijo-al-ciclo"],
    ["pasar la cosecha a la grilla", "cosecha-qr#pasar-los-pesajes-a-la-grilla"],
    ["darle un qr a un trabajador", "cosecha-qr#asignar-un-qr-a-un-trabajador"],
    ["quién trabajó ese día", "calendario-y-dashboard#lo-que-se-hizo-en-un-dia"],
    ["ciclos sin movimiento", "calendario-y-dashboard#los-numeros-en-el-dashboard"],
    ["datos para transferir a un proveedor", "agenda-precios-y-links#las-fichas-con-datos-bancarios"],
    ["teléfono de un cliente", "agenda-precios-y-links#buscar-un-telefono-en-la-agenda"],
    ["importar contactos de google", "agenda-precios-y-links#agregar-o-importar-contactos"],
    ["cuánto se cobró por la cosecha", "agenda-precios-y-links#el-libro-de-precios"],
    ["portal de trabajadores", "nomina#la-nomina-en-el-portal-de-trabajadores"],
    ["adjuntar el comprobante de la nómina", "nomina#adjuntar-los-comprobantes-del-pago"],
    ["dar acceso a alguien", "administracion#dar-acceso-a-una-persona"],
    ["suspender a un usuario", "administracion#el-rol-la-contrasena-y-la-suspension"],
    ["asignar una contraseña a una supervisora", "administracion#el-rol-la-contrasena-y-la-suspension"],
    ["crear una cuenta sin correo", "administracion#dar-acceso-a-una-persona"],
    ["quién cambió esto", "administracion#ver-quien-cambio-algo"],
    ["desde qué dispositivo entra", "administracion#ver-desde-donde-entra-cada-persona"],
    ["ponerle nombre a un computador", "administracion#ver-desde-donde-entra-cada-persona"],
    ["cómo agrego un trabajador nuevo", "trabajadores#agregar-un-trabajador"],
    ["cambiar la cuenta de un trabajador", "trabajadores#como-cobra-banco-o-efectivo"],
    ["el trabajador cobra en la cuenta de otro", "trabajadores#cobrar-en-la-cuenta-de-otra-persona"],
    ["pagarle en la cuenta del líder", "trabajadores#cobrar-en-la-cuenta-del-lider"],
    ["varios cobran en la misma cuenta", "trabajadores#varias-fichas-en-la-misma-cuenta"],
    ["mandar la cuenta de un trabajador por whatsapp", "trabajadores#compartir-la-ficha"],
    ["dirección del trabajador", "trabajadores#datos-personales"],
    ["contratar a todos los del ciclo", "contratos#contratar-a-varias-personas-de-una-vez"],
    ["mandar el link para que llenen la ficha", "fichas-de-ingreso#entregar-un-link-a-cada-supervisor"],
    ["aplicar la ficha de ingreso", "fichas-de-ingreso#revisar-y-aplicar-una-ficha"],
    ["aplicar todas las fichas en bloque", "fichas-de-ingreso#varias-fichas-de-una-vez"],
    ["escribió mal su dirección en la ficha de ingreso", "fichas-de-ingreso#corregir-lo-que-escribio-la-persona"],
    ["hay un menor de edad en la contratación", "fichas-de-ingreso#ver-las-fichas-que-llegan"],
    ["excel para el generador de contratos", "fichas-de-ingreso#bajar-la-hoja-para-los-contratos"],
    ["qué es una ficha de ingreso", "glosario#contratacion-y-ficha-de-ingreso"],
    ["empresa mandante", "contratos#los-mandantes"],
    ["ponerle el mandante a los contratos", "contratos#los-mandantes"],
    ["terminar un contrato", "contratos#terminar-contratos"],
    ["finiquitos pendientes", "contratos#seguir-los-finiquitos"],
    ["no veo el contrato que hizo otra persona", "contratos#si-algo-no-funciona"],
    ["cómo hago las boletas de honorarios", "contratos#generar-la-lista-de-honorarios"],
    ["anotar el folio de la boleta", "contratos#anotar-las-boletas-emitidas"],
    ["cómo hago las imposiciones", "contratos#generar-la-lista-de-imposiciones-del-mes"],
    ["honorarios de una sola faena", "contratos#generar-la-lista-de-honorarios"],
    ["agregar la dirección para la boleta", "contratos#generar-la-lista-de-honorarios"],
    ["imposiciones de una sola faena", "contratos#generar-la-lista-de-imposiciones-del-mes"],
    ["cómo se calcula el bono de las imposiciones", "contratos#generar-la-lista-de-imposiciones-del-mes"],
    ["mandar las imposiciones al contador", "contratos#enviar-las-imposiciones-al-contador"],
    ["olvidé mi contraseña", "primeros-pasos#entrar-a-terra"],
    ["cómo pongo el modo oscuro", "primeros-pasos#cambiar-los-colores"],
    ["qué es una faena", "glosario#faena-subfaena-y-ciclo"],
    ["diferencia entre faena y subfaena", "glosario#faena-subfaena-y-ciclo"],
    ["qué es una labor", "glosario#labor-y-tipo-de-labor"],
    ["qué es una jornada", "glosario#jornada-grilla-y-precio-del-dia"],
    ["qué es una vuelta", "glosario#transportista-vuelta-resumen-y-quincena"],
    ["qué es un mandante", "glosario#contrato-empleador-y-mandante"],
    ["qué es un prefijo", "glosario#pesaje-qr-y-prefijo"],
    ["diferencia entre anticipo y bono", "glosario#anticipo-bono-y-cuota"],
    ["qué es el bruto", "glosario#nomina-bruto-y-liquido"],
    ["instalar la app en el celular", "primeros-pasos#usar-terra-en-el-telefono"],
  ])("«%s» encuentra su sección primero", (question, expected) => {
    expect(top(question)).toBe(expected);
  });
});
