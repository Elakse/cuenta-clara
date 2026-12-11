# Validación y límites

## Estado vigente: Cuenta Clara 0.3.0 (11 de diciembre de 2026)

Instalada y habilitada en Edge. Pasaron 25 pruebas automatizadas y el control de sintaxis y manifiesto. La demo aislada de Edge (1440 y 390 px) completó cuatro destinos y tres repartos; comprobó que el panel no envía por clics sintéticos. El último caso real fue operado por el usuario desde el panel de la extensión y verificado tras volver al cálculo de CCMA.

### Evidencia real

| Origen y destino | Qué se verificó en CCMA | Qué no demuestra |
| --- | --- | --- |
| 021/019/019 → 021/019/019 de otro período | Débito de origen, crédito completo en destino y recálculo de intereses. | Fuente parcialmente usada o destinos de otros conceptos. |
| 024/019/019 → 024/019/019 de otro período | Débito, crédito completo y saldo del destino en cero; desapareció el interés asociado. | Compatibilidad universal de Obra Social. |
| Ajuste 024/019/078 → reparto íntegro en 020/019/019 y 021/019/019 | Prueba real desde el panel: el conciliador reconoció el débito y los créditos esperados, los intereses se recalcularon y el cálculo quedó sin deuda ni crédito. | Otros tipos de ajuste, remanentes, baja retroactiva o que todos los cruces estén habilitados. |

Se observó además que recargar el formulario después de Agregar puede devolver un aviso de reafectación pendiente aunque la fila siga en el detalle. No equivale a sesión vencida ni autoriza duplicar el envío. Antes de una acción, releer el formulario y cotejar la fila o el resultado.

### Flujo y alcance

- Sin envíos: leer y conciliar la cuenta, calcular una propuesta, abrir el origen, preparar campos y verificar opciones habilitadas e importes exactos. La propuesta no prueba que el servidor acepte el cruce.
- Agregar envía un destino a ARCA y lo deja en el detalle; Confirmar cambios aplica el reparto. El panel presenta los controles nativos para un clic explícito del usuario; no simula clics ni invoca endpoints. La aceptación se verifica en la cuenta corriente, no solo en el aviso.
- Generalizable: origen completo, destino único o varios destinos de capital que ARCA ofrezca, presupuesto compartido sin duplicar filas, conciliación independiente de accesorios, bloqueo ante resultado ambiguo. No generalizar a crédito incompleto, pagos no conciliados, reasignación de intereses, códigos desconocidos o esquemas fiscales no verificados. Sin reenvío automático.
- Indicadores: deuda y saldo se obtienen de los cierres de CCMA. Un pago marcado pendiente de conciliación puede dejar el saldo neto del período en cero sin ser definitivo. Se muestra en un aviso separado y no habilita ese grupo como origen; no se suma otra vez a deuda o crédito. La diferencia teórica no es un monto a pagar.
- Privacidad: código y evidencia técnica en este proyecto; sin CUIT, importes de la cuenta, capturas o HTML reales, credenciales ni tokens en documentación o fixtures. El borrador transitorio usa la sesión de la extensión, acotado a la pestaña.

## Historial de versiones

Las secciones siguientes describen el estado en cada etapa; las limitaciones antiguas de instalación y de pruebas 024 no reemplazan el estado vigente.


## Verificación de movimientos 0.2.1

- La prueba real 021 dejó débito en el origen y crédito equivalente en el destino. CCMA modificó los intereses del destino y mantuvo la fecha original en el crédito. No se generaliza a 024 o a remanentes parciales.
- El verificador exige los movimientos correlativos, mismo contribuyente, mismo alcance y ausencia de cambios ajenos. Trata el recálculo visible de intereses 051 en un destino de capital por separado. No estima intereses ni transforma una diferencia en un importe a pagar. Ante una discrepancia, conserva el borrador y no repite el envío.
- Queda por distinguir, sin envíos de prueba, qué opciones muestra el formulario de cada fuente 024 y qué trámite corresponde en cada caso. Un icono o una opción no prueban aceptación. No habilitar un movimiento sin evidencia suficiente.

## Flujo guiado 0.2.0

- En el caso real 021, Agregar devolvió una fila coincidente y habilitó Confirmar cambios. Se observó la etapa previa a la confirmación; no prueba el movimiento final ni otros códigos.
- La nueva interfaz se probó en Edge con la demo aislada. En escritorio y ancho de teléfono muestra un solo paso principal. La guía no pulsa Agregar ni Confirmar: ambas acciones se hicieron por separado en el simulador, y se verificó su resultado ficticio. Las 23 pruebas y el control de manifiesto pasaron.

## Listas dependientes y recuperación de carga 0.1.4

- Espera acotada por campo, sin reutilizar una lista anterior al cambio de impuesto o período. Solo admite un código numérico inequívoco que el formulario haya habilitado, incluso si el valor nativo omite ceros iniciales. No inventa opciones, no cambia la propuesta ni la envía.
- 23 pruebas automatizadas. Edge local: Concepto ausente, aviso específico sin perder el borrador, opción tardía en el reintento, destino preparado y relectura sin Agregar ni Confirmar. No verifica la disponibilidad real de 019 para una cuenta ni la aceptación de ARCA.

## Recuperación de borradores 0.1.3

- 21 pruebas automatizadas: volver con cálculo sin cambios, conservar o descartar el borrador local con confirmación, mantenerlo ante un resultado incierto, conciliar un resultado exacto y revisar el estado actualizado antes de abrir un origen desde una pantalla anterior.
- En Edge aislado con datos ficticios: abrir un origen, llenar campos sin agregar, volver, releer, cancelar un descarte, descartar explícitamente y rehacer una propuesta. No se accedió a ARCA ni se cambiaron permisos o reglas de envío.

## Actualización visual 0.1.2

- En la demo local de Edge, la revisión del origen conserva visible el encabezado y el cierre al desplazar el contenido. Se verificó que la acción y el formulario simulado siguen disponibles a 1263×605, 900×400, 390×460 y 320×270. No cambiaron las validaciones fiscales, permisos ni envíos.
- 18 pruebas automatizadas y control de sintaxis/manifiesto aprobados para 0.1.2. Las observaciones de abajo sobre ejecución en navegador son históricas; la prueba de esta corrección no usó la sesión fiscal real.

## Evidencia real

El 12/11/2026 se leyó la tabla y un formulario de fuente 021/019/019 reimputada, con importe aplicado al origen cero y original/saldo/remanente iguales. Se leyó el cliente y se comprobó que Agregar hace POST. No se ingresaron montos, agregaron destinos ni confirmaron movimientos. El lector quedó bloqueado al volver al listado; no se identificó una interfaz visible para cerrar. Esperar al usuario antes de volver a intentar la cuenta.

Los formularios 024 y la aceptación del servidor siguen sin inspeccionarse/probarse. La extensión no está instalada ni verificada sobre esa cuenta. Su carga asistida real de 024 permanece cerrada, aunque las fixtures permitan ese caso.

## Comprobaciones locales

- 17 pruebas aprobadas: dinero, fechas, deuda no vencida, presupuesto compartido, reparto completo, estabilidad, diferencias de un centavo, ausencia de deuda, origen aplicado, destinos ajenos, cambios de alcance y conciliación exacta.
- Integración DOM con jsdom: lector sobre tablas anidadas, salida que conserva los controles originales y flujo completo de tres orígenes/cuatro destinos. Comprueba selects dependientes, escritura exacta, ausencia de clic automático de Agregar/Confirmar y conciliación de los cambios ficticios hasta cero pendientes y cero crédito.
- Sintaxis de todos los módulos y manifiesto: aprobada. Sin compilación ni dependencias de ejecución. jsdom 31.0.0 es una dependencia de desarrollo fijada en el lockfile; no se empaqueta dentro de la extensión.
- Flujo en navegador real y revisión visual: **no verificados**. Se intentó abrir la demo local en una pestaña de Edge y el lector devolvió el mismo bloqueo de interfaz de extensión. No se sorteó. jsdom no implementa diseño visual y no certifica estilos, geometría, zoom ni accesibilidad en Edge.

La demo queda servida localmente para revisión manual. No instalar ni presentar esta versión como habilitada para todos los casos fiscales. Antes del siguiente movimiento necesario faltan la propuesta concreta aprobada, la lectura de los formularios correspondientes y el handoff del paso final.

## Antes de habilitar más casos

1. Completar lectura de los formularios 024 y resolver su alcance, incluyendo baja retroactiva y ajustes078.
2. Obtener aprobación concreta antes de ingresar destino y monto en la cuenta real; dejar confirmación final al usuario según la herramienta. Verificar origen, destino, accesorios e historial después de cada movimiento necesario.
3. Determinar qué significa cada saldo después de Agregar y cómo se cierra una fuente con remanente no asignado. El módulo actual no implementa ese caso.
4. Verificar navegación de Agregar y Confirmar, expiración, ventana secundaria, recarga y doble pestaña. La conciliación exacta bloquea discrepancias, pero no equivale a un comprobante fiscal.
5. Verificar instalación en Edge, aislamiento de estilos y storage.session real con aprobación del usuario. Ninguna simulación certifica aceptación del servidor.

No se verificó un ambiente oficial de pruebas de CCMA. No hay garantía de reversión ni de lote atómico. No hay cálculo propio de intereses ni compatibilidad completa entre códigos.
