# Atelier · Acomodo inteligente
Primera iteración funcional de laboratorio con datos ficticios. No es un servicio habilitado para datos personales: no hay autenticación, servidor ni persistencia compartida todavía.
## Ejecutar
Servir el directorio raíz por HTTP. Node 20+: `node tests/engine.test.mjs`.
Cloudflare Pages: rama main, archivos estáticos en raíz.
## Incluye
- Tres etapas, asignación contextual de grupos, conteo de acompañantes, incompatibilidades de misma mesa, cambios de mobiliario con adaptación, bloqueo, deshacer, almacenamiento local y CSV de prueba.
- Plano rectangular ficticio de 24×17 m, obstáculos, arrastre, giro libre mediante control y búsqueda de posiciones.
- Geometría conservadora mediante cajas orientadas para todas las formas; no certifica circulación ni dimensiones reales. Proximidad euclidiana heurística, no rutas transitables. Catálogo ilustrativo.
## Pendiente antes de datos reales
Autenticación/OTP por correo y D1, aislamiento servidor, bibliotecas CRUD, planos calibrados y polígonos reales, inventario/fecha, carga Excel, integración RSVP, edición invitados/relaciones, restricciones de distancia, accesibilidad, versiones compartidas, aprobación y reportes finales, pruebas visuales y de carga.
Reglas permanentes: AGENTS.md.
