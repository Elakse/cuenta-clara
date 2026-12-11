# Trabajo en Cuenta clara

Este proyecto es independiente de game. No modificar otros repositorios. El prompt de noviembre y las decisiones del usuario prevalecen sobre los planes preliminares de octubre.

Mantener README y docs actualizados. No guardar datos de la cuenta real, CUIT, domicilio, identificadores de pagos, HTML/capturas fiscales, cookies o tokens. Las fixtures deben ser inventadas. No registrar objetos fiscales en consola.

No realizar movimientos reales como tests. La instalación en Edge y el ingreso/envío de datos fiscales requieren respetar la política de la herramienta y la autorización concreta del usuario. No automatizar el botón nativo de confirmación. Agregar también transmite al servidor.

Antes de ampliar reglas, distinguir documentación, formulario observado, validación cliente y aceptación servidor. No convertir pruebas sintéticas en reglas fiscales. Actualmente 024 y remanentes parciales siguen limitados.

Verificación normal: `npm test`, `npm run check`, prueba del flujo local completo y revisión visual de escritorio y móvil. La demo sirve exclusivamente datos estáticos locales; no agregar una pasarela ni transporte a ARCA.
