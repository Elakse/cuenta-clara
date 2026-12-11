# Arquitectura y flujo

`domain.js` interpreta centavos enteros y fechas civiles, agrupa cierres por período/impuesto y concilia Debe/Haber. Una cuenta con componentes no conciliables puede verse, pero no producir una propuesta asistida.

`planner.js` busca un subconjunto de fuentes completas dentro de presupuestos compartidos, y distribuye mediante flujo máximo. Evita asumir que una fuente divisible conservará su resto. Las aristas son candidatas para revisión nativa, no permisos universales de ARCA. Desempata de forma estable buscando mayor cobertura, mayor coincidencia de impuesto y menos fuentes. El límite de búsqueda de esta versión es de 12 fuentes candidatas; no presenta una búsqueda truncada como óptimo.

`adapter.js` reconoce la tabla por encabezados directos y el formulario por sus secciones. Conserva referencias a los controles nativos. Nunca ejecuta texto extraído de handlers ni arma un POST. Los selects se cargan mediante sus propios eventos; se esperan opciones efectivamente ofrecidas. No se rellenan anticipo/establecimiento de casos fuera del alcance.

`view.js` y `theme.css` crean una superficie Shadow DOM. El cálculo original se oculta visualmente sin borrar sus nodos; vuelve al cerrar la vista. Durante el formulario la ayuda ocupa una columna y conserva ARCA visible. Teclado, movimiento reducido y pantalla estrecha están previstos en CSS.

`main.js` coordina lectura, propuesta, apertura de un origen, comprobación, carga de campos solicitada por el usuario y conciliación posterior. El único método de carga no pulsa Agregar/Confirmar. Un cambio de identidad, saldos, destinos o estructura bloquea continuación. Un resultado desconocido no provoca reintento.

`background.js` guarda solo la operación en revisión en memoria de sesión de la extensión, con caducidad de 15 minutos y eliminación por cierre de pestaña. Acepta mensajes solo desde el host/ruta autorizados. La aprobación no sobrevive a un origen o sesión diferentes.

`demo/` utiliza la misma interfaz, lector y planificador, con un transporte ficticio de estado en sessionStorage de localhost. Las acciones nativas ficticias modifican exclusivamente su libro inventado. El servidor local rechaza POST y no tiene proxy ni acceso a ARCA.
