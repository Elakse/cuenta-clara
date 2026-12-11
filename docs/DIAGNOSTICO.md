# Diagnóstico de Cuenta Clara

**Estado de referencia: 11 de diciembre de 2026, versión 0.3.0.** Este documento registra comportamientos observados, no garantiza elegibilidad fiscal en otros casos.

## Cómo funciona

1. **Leer.** CCMA presenta obligaciones, pagos, accesorios y cierres por período e impuesto. Cuenta Clara contrasta los movimientos con cada cierre. Los iconos de reafectar son candidatos; varios pagos pueden compartir un solo saldo del grupo y no se suman como si fueran créditos independientes.
2. **Proponer.** El motor busca cubrir capital con fuentes completas, sin exceder los saldos de origen o los importes pendientes. Muestra el origen, los destinos y cada importe por separado. Una propuesta no es un movimiento aceptado. La interfaz no inventa opciones si ARCA no las ofrece.
3. **Preparar.** Se cotejan contribuyente, período, códigos, pago original, aplicado, disponible y remanente. Los campos se completan usando las listas nativas de ARCA, que se actualizan en cadena. No se envía nada al preparar.
4. **Agregar y confirmar.** Agregar envía un destino y tiene que devolver una fila exacta en el detalle. Confirmar aplica la distribución completa. En 0.3.0 los dos controles nativos se muestran dentro del panel, y los acciona el usuario con su clic. No hay clic sintético de envío ni llamada directa a una API.
5. **Verificar.** La extensión compara la nueva cuenta con la anterior. Busca un débito exacto en el origen y créditos exactos en los destinos. Los accesorios se concilian por separado. Un cambio de contexto, una discrepancia o una respuesta dudosa no permite asumir éxito ni reenviar.

## Casos reales

| Caso | Qué se verificó de punta a punta | Límite de la evidencia |
| --- | --- | --- |
| Aporte jubilatorio 021/019/019 a otro período del mismo concepto | Débito y crédito iguales. Los intereses del destino cambiaron y se comprobaron por separado. | No prueba fuentes con un resto ni otros códigos. |
| Obra Social 024/019/019 al mismo concepto de otro período | El formulario mostró el destino; tras agregar y confirmar, CCMA mostró el débito, el crédito y dejó ese destino en cero. | No prueba que cualquier origen de Obra Social se pueda mover. |
| Ajuste de Obra Social 024/019/078 repartido entre 020/019/019 y 021/019/019 | Prueba real desde el panel: el usuario aplicó el reparto; se conciliaron el débito, ambos créditos y el recálculo de intereses. El cálculo quedó sin deuda ni crédito. | No prueba otras clases de ajuste, fuentes parcialmente usadas ni otros destinos. |

Además pasaron **25 pruebas automatizadas**, la revisión del manifiesto y la demo completa en Edge a **1440 px y 390 px**. La demo usó datos ficticios, cuatro destinos y tres confirmaciones. La demo valida el software; únicamente los movimientos reales de arriba validan la respuesta de ARCA en esos casos.

## Por qué el KPI puede dar cero con un pago pendiente

Los indicadores muestran los **cierres de CCMA**; no cuentan el importe bruto de cada pago como saldo disponible. Si CCMA muestra un pago pendiente de conciliación que cubre la cuota, el saldo neto puede figurar en cero aunque la imputación no sea definitiva. Se muestra el pago por separado y no se ofrece ese grupo como origen. La diferencia de saldos no es una instrucción de pago.

## Diagnóstico rápido

- **No aparece un código:** no completar por atajo. Revisar si cambió el período, si la opción estaba habilitada y si la lista dependiente terminó de cargar.
- **Aviso de reafectación pendiente tras recargar:** revisar el detalle. Si la fila pendiente coincide con la propuesta, no agregarla dos veces; si no coincide, detenerse. El aviso no demuestra que la sesión haya vencido.
- **Respuesta dudosa después de enviar:** verificar cuenta corriente y detalle o historial antes de repetir. No usar F5 sobre una respuesta a un envío.
- **La deuda baja más que lo movido:** comprobar capital y recálculo de accesorios por separado. No inferir éxito de la resta entre totales.
- **Hay remanente o un pago sin conciliar:** no tratarlo como origen completo. No se sabe por estas pruebas cómo conserva ARCA la parte no aplicada.
