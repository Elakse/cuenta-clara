# Pruebas pendientes

No crear movimientos fiscales solamente para aprender. Cada ampliación debe probarse primero con datos ficticios. En ARCA, leer antes de escribir y verificar cambios sólo para una operación real que el usuario necesita y decide aplicar.

| Prioridad | Escenario | Qué debería observarse |
| --- | --- | --- |
| Alta | Sesión vencida antes de preparar o entre dos destinos | Mensaje claro, sin grabar nada nuevo; tras iniciar sesión, releer origen y detalle. |
| Alta | Recarga, doble clic, dos pestañas o respuesta interrumpida después de Agregar o Confirmar | No duplicar. El estado recuperado distingue destino pendiente, resultado aplicado y resultado incierto. |
| Alta | Restos de crédito y fuentes parcialmente aplicadas | El producto actual no los envía; para ampliar, comprobar con evidencia dónde queda el resto y cómo se reconoce contablemente. |
| Alta | Pago en conciliación que luego queda acreditado | Sigue fuera de fuentes mientras esté pendiente. Se incorpora sólo si un nuevo cálculo de ARCA confirma saldo disponible. |
| Media | Otros cruces, otros ajustes y baja retroactiva | Distinguir opción en pantalla, aceptación de ARCA y trámite aplicable. No reutilizar como regla el ajuste 078 probado. |
| Media | Destinos de intereses u otros accesorios | La versión actual no los propone como capital. Validar si el caso requiere una operación independiente o se resuelve con recálculo. |
| Media | Cambio de vista, fecha, período, filtros, contribuyente o forma de la tabla | Rechazar la propuesta antigua y no mostrar un control que envíe un estado distinto. |
| Media | Accesibilidad real del panel | Teclado, foco visible, zoom y desplazamiento; revisar que el control nativo corresponda al único paso mostrado. |

**Criterio de cierre:** pruebas repetibles con fixtures ficticias y, si surge una operación real necesaria, verificar débito, créditos, resto e intereses en una lectura nueva. Registrar por separado lo observado, lo inferido y lo aún desconocido.
