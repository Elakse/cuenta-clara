# Cuenta Clara

Extensión para leer la cuenta corriente de Monotributo en ARCA (CCMA), proponer cómo usar saldos a favor y comprobar las reafectaciones. Esta carpeta es el proyecto de referencia para continuar el trabajo.

## Empezá acá

- [Diagnóstico y alcance](docs/DIAGNOSTICO.md): cómo se lee la cuenta, qué aprendimos de las pruebas reales y cómo diagnosticar fallos.
- [Plan de pruebas pendientes](docs/PRUEBAS-PENDIENTES.md): casos prioritarios, expectativas y cuándo parar.
- [Registro de validación](extension/docs/validation.md): evidencia por versión y resultados de las pruebas, sin datos de la cuenta.
- [Arquitectura y README técnico](extension/README.md): código, simulador y comandos de mantenimiento.
- [ZIP de la versión 0.3.0](releases/Cuenta-clara-0.3.0.zip): copia empaquetada. El código editable está en `extension/`.

## Mantener o volver a instalar

Desde `extension/`: `npm ci`, `npm test` y `npm run check`. `npm run demo` abre un simulador en localhost con datos ficticios, sin acceso a ARCA. `scripts/package.ps1` empaqueta el proyecto.

La instalación actual de Edge no fue movida ni recargada al crear esta carpeta. Para que una instalación apunte a este proyecto, se debe cargar explícitamente la carpeta `extension/` como extensión desempaquetada; editar esta copia no cambia la instalación anterior. No cargar las dos en paralelo en el mismo perfil. El ZIP es de respaldo; no hace falta reinstalar para consultar la documentación.
