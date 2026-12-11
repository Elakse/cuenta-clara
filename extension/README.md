# Cuenta clara · CCMA

Extensión local para Edge. Muestra el cálculo de cuenta de ARCA a pantalla completa, distingue obligaciones no vencidas y deuda vencida, propone un reparto de fuentes completas y acompaña la revisión del formulario nativo.

## Estado

Cuenta clara 0.2.0 incorpora recuperación segura de borradores en Edge. Modelo y planificador verificados con pruebas sintéticas. La simulación contiene datos inventados y no se conecta con ARCA. Leer [validación y límites](docs/validation.md) antes de usar sobre una cuenta.

El asistente **no pulsa Agregar ni Confirmar**, no reconstruye solicitudes y no maneja claves. Cargar un destino requiere pulsar una acción que muestra sus códigos, período e importe. La confirmación final se realiza personalmente en ARCA.

Los casos 024, pagos que ya cubren parte de su obligación original y remanentes sin asignar quedan bloqueados para carga asistida hasta completar su validación. Pueden aparecer en una propuesta contable para revisión, sin implicar permiso fiscal.

La vista distingue la deuda total de sus intereses y accesorios. Si CCMA informa un pago pendiente de conciliación, se muestra por período y su grupo no se usa como origen hasta que el cálculo lo confirme. La diferencia entre deuda y saldo es solo aritmética; no indica cuánto pagar ni qué acepta ARCA.

Si volvés al cálculo con una propuesta pendiente, Cuenta clara deja visible el estado y permite releer el resultado. No inicia otra propuesta hasta verificar el cambio esperado o hasta que descartes explícitamente el borrador local tras revisar ARCA. Descartar no modifica ni revierte nada en el portal.

La pantalla de cuenta pone el saldo y la propuesta primero. El panel del movimiento muestra origen, destinos e importe juntos, y cambia de paso según lo que ARCA haya cargado o agregado. Los botones Mostrar Agregar y Mostrar Confirmar cambios solo ubican el control nativo; no lo enfocan ni lo pulsan.

## Probar sin cuenta real

Requiere Node 24.15 o superior para las pruebas completas. La extensión y demo no requieren compilación ni dependencias de ejecución. Las pruebas DOM usan jsdom, instalado solo como dependencia de desarrollo.

```powershell
npm ci
npm test
npm run check
npm run demo
```

Abrir `http://127.0.0.1:4178/demo/index.html`. La simulación permite recorrer cuenta → propuesta → origen → carga de campos → Agregar ficticio → Confirmar ficticio → verificación del cálculo. Sus reglas son hipótesis de prueba explícitas, no aceptación de ARCA.

Para ver el caso ficticio de un pago sin conciliar y deuda con intereses, abrí `http://127.0.0.1:4178/demo/index.html?caso=conciliacion`.

## Cargar en Edge

La instalación debe realizarla o aprobarla el usuario. En `edge://extensions`, activar modo de desarrollador, elegir Cargar descomprimida y seleccionar esta carpeta. Abrir el cálculo CCMA ya autenticado y usar Cuenta clara o el icono de la extensión. No cargar una segunda sesión ni copiar cookies. El modo desarrollador y los permisos los decide personalmente el usuario.

Para actualizar una copia ya instalada desde esta carpeta, pulsar **Recargar** en Cuenta clara en `edge://extensions`. No recargar un formulario fiscal en uso: para ver el cambio, abrir un cálculo nuevo una vez cerrada la revisión actual.

Permisos: almacenamiento de sesión y acceso de content script solo a la ruta CCMA de `servicios2.afip.gob.ar`. Sin cookies, debugger, historial, redirección de solicitudes, servicios externos o telemetría. El estado fiscal transitorio vive en `chrome.storage.session`, ligado a pestaña y contribuyente; expira a los 15 minutos y se elimina al cerrar la pestaña.

## Mapa para próximos agentes

- [AGENTS.md](AGENTS.md): límites y verificación del trabajo.
- [Arquitectura](docs/architecture.md): módulos y navegación.
- [Validación](docs/validation.md): evidencia real, pruebas y pendientes.
- [Investigación de noviembre](../ARCA_NOVEMBER_OBSERVATIONS.md) y [antecedentes](../ARCA_CCMA_RULES_EVIDENCE.md).
- `src/`: implementación sin dependencias.
- `demo/`: página y servidor fiscal ficticios, separados de ARCA.
- `test/`: pruebas del dinero, grupos, planificación y conciliación.

Si cambia el HTML o una cifra no concilia, la extensión debe bloquear la preparación y permitir volver a ARCA. No agregar selectores que oculten una discrepancia contable.


### Panel lateral (0.3)
Prepará cada destino en el panel; Agregar y Confirmar cambios son los controles
originales mostrados dentro del panel, sin reenviar clics ni llamar a endpoints.
El clic del usuario agrega un destino o aplica el reparto detallado, según el paso.
El resultado se concilia en el cálculo siguiente antes de iniciar otro movimiento.
Se habilitan casos completos acotados (incluido 024/019/078 hacia capital 020/021).
Eso no garantiza que el servidor acepte ese cruce. No se reintentan envíos dudosos.

El estado vigente, los casos reales y sus límites están en [Validación y límites](docs/validation.md).
