# Atelier Eventos
Proyecto Cloudflare Pages, rama main. 

## Acceso y D1
- D1 binding de producción: DB; esquema en migrations/0001_auth.sql. No conectar la base de producción a preview.
- / = acceso/activación, /admin.html = administrador, /workspace.html = acomodo ficticio protegido por sesión. Los datos del acomodo siguen en localStorage separado por usuario; no usar clientes reales.
- Contraseñas de mínimo 10 caracteres, PBKDF2-SHA256 con sal individual, sesiones HttpOnly/Secure/SameSite Strict, caducidad 8 horas y revocación al desactivar, tokens de activación aleatorios con hash, expiración y uso único. Sin alta pública.
- El administrador crea wedding planners; los accesos de novios, persistencia de eventos, recuperación de contraseña y edición/eliminación de usuarios aún no están habilitados.
- Para enviar códigos por correo: configurar RESEND_API_KEY como secreto y OTP_FROM como remitente de dominio verificado en Pages. Sin configuración, el administrador puede generar un código manual, de uso único, con vigencia de 30 minutos. No almacenar ni compartir códigos en GitHub.
- Las tablas events/event_members son cimientos, no un módulo operativo.
- Pruebas de motor: node tests/engine.test.mjs. El acceso requiere pruebas de integración con D1 en entorno aislado y validación visual. No declarar producción apta para datos reales hasta completarlas.
