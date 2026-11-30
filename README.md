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

## Eventos y biblioteca (migración 0002)
- /events.html: eventos privados; administrador y wedding planner crean, novios ven solo eventos asignados. /library.html: catálogo universal, edición solo administrador. /workspace.html?id=...: acomodo persistente en D1 con revisión optimista; no se migra automáticamente el antiguo almacenamiento local ficticio.
- Cada evento conserva la copia de plano y catálogo vigente al crearlo; un cambio de biblioteca no altera eventos existentes. Las geometrías iniciales son rectangulares con obstáculos rectangulares definidos en metros. No se ofrecen todavía importación arquitectónica, fotos, múltiples modelos por geometría, inventario confirmado por proveedor ni sincronización RSVP.
- Los accesos de novios se crean desde el evento; se admite código manual, o correo cuando se configure. Los novios pueden editar relaciones y acomodo, no nombres ni confirmaciones. Desactivar el organizador bloquea sus eventos para los novios.
- Aún no se han completado pruebas de sesión real, concurrencia de extremo a extremo, ni de seguridad en producción. No usar datos reales antes de aprobarlas.

## Editor ampliado e importación
- Perímetros y obstáculos poligonales, referencias raster JPG/PNG/WebP (no PDF/CAD), rotación de obstáculos rectangulares. Validación de escala manual. No sustituye revisión de seguridad.
- Múltiples modelos de mesa por forma, fotos comprimidas, asociación de proveedor y stock de catálogo por modelo. Stock no confirma reserva.
- Importación local XLSX/CSV (primera hoja, sin fórmulas, máximo 5 MB), plantilla Excel, validación de relaciones y duplicados. Solo añade nuevos invitados; aún no sincroniza RSVP automáticamente.
- Reporte XLSX y plano imprimible/guardar como PDF desde el navegador. No es generación automática de PDF en servidor.
- Pruebas: node tests/extended.test.mjs. Pendientes: validación autenticada real, planos PDF/CAD, recuperación por correo, conexión directa RSVP y verificación de inventario por fecha.

## Migración 0003
Fotografías de lugares y tokens de recuperación. Recuperación por correo implementada, inhabilitada hasta configurar RESEND_API_KEY y OTP_FROM. Los códigos vencen en 30 minutos, se invalidan tras uso y el cambio de contraseña revoca las sesiones. No se enviaron correos durante las pruebas.

## Acomodo inteligente
- Relaciones normalizadas y vínculos directos transitivos; cuando hay referencia personal se prioriza esa red en lugar de un grupo genérico. Reglas de compartir mesa obligatorias, preferencias de cercanía y restricciones de separación. El servidor valida las reglas y conserva las relaciones.
- Acomodo de pendientes conserva asignaciones, mobiliario existente y bloqueos; el usuario elige mantener grupos completos o permitir dividirlos (las unidades obligatorias y acompañantes nunca se separan). Es una heurística, no prueba de optimalidad. La proximidad física se valida posteriormente en el plano. No se conectan otros sistemas.

## Adaptación de mobiliario
- Las propuestas automáticas respetan stock de catálogo conocido sin incrementar faltantes existentes; el inventario explícito sigue siendo un límite duro. Stock desconocido no equivale a reserva ni disponibilidad por fecha. Imperial consume dos unidades del modelo rectangular de referencia; sillas se cuentan por ocupación real.
- El botón Optimizar en etapa 2 muestra una propuesta de reducción de lugares vacíos, conserva asignaciones, posiciones y bloqueos, y permite elegir silla preferida. El cambio se aplica solo al confirmar la propuesta. Las mesas nuevas de grupos divididos se compactan sin modificar mesas previas. La búsqueda es heurística; no garantiza un óptimo global. La cabida preliminar no reemplaza validación en plano. Precios no registrados no se comparan ni se contratan servicios.

## Geometría de mobiliario
- El plano y las miniaturas usan la misma geometría de mesas y sillas que el motor de colisiones. Se comprueban polígonos físicos, distancias entre sus bordes, perímetros y obstáculos; la rotación afecta a todos los componentes. Los márgenes se aplican por mesa (doble margen entre mesas). El plano reserva espacio para todas las plazas de la capacidad del modelo, aunque el inventario solo contabiliza las sillas previstas por ocupación.
- Las mesas S admiten contornos medidos en metros, y opcionalmente centros y ángulos de sillas por combinación. Sin medidas se usa un contorno visual aproximado y una envolvente conservadora; se impide exportar el montaje definitivo. Los eventos conservan su catálogo original: actualizar biblioteca no altera su snapshot. Validar dimensiones y seguridad in situ. No equivale a certificación de evacuación.

## Plano visual premium
- Vista superior de madera, sillas acolchadas, platos, centros florales, etiquetas verticales respecto a la pantalla, pista con parquet, jardines, cabina DJ y luces doradas. No cambia los cálculos de posición, capacidad ni colisión. Luces y marcadores de grupo se pueden ocultar. Las luces son decorativas, estáticas, apuntan a la pista configurada más cercana y no calculan iluminación real. No se crean objetos invisibles en eventos existentes. Los nuevos eventos ficticios incluyen una cabina DJ para probar el efecto; el catálogo de salones permite asignar tipos visuales. Se conserva la geometría física y el margen existente. No se migra el plano de eventos previos.

## Semáforo de servicio
Separación física mínima entre cuerpos y sillas de mesas vecinas, en metros: verde >=1.20, amarillo >=0.90 y rojo <0.90 por defecto; bajo 0.60 se señala paso posiblemente impracticable. Valores editables por salón, orientativos y no normativos. La circulación entre mesas y pasillos marcados recomendados no impide guardar o exportar; las superposiciones, obstáculos y zonas reservadas siguen bloqueados. La distribución automática prefiere verde, luego amarillo y rojo si hace falta; búsqueda heurística acotada. Se pueden ocultar los indicadores. No es certificación de accesibilidad ni evacuación.

## Editor arquitectónico visual
La biblioteca de salones permite añadir elementos por clic o arrastre, seleccionar, mover, girar, redimensionar, editar vértices de zonas poligonales, duplicar, bloquear/desbloquear y deshacer/rehacer hasta 60 operaciones en el borrador. Las medidas se expresan en metros; la dirección de accesos es independiente. El plano de referencia y el perímetro se conservan. El administrador confirma escala y guarda explícitamente; no se modifica el snapshot de eventos existentes. El editor evita geometrías que salen de los límites rectangulares, pero la revisión del perímetro irregular y la seguridad del montaje sigue siendo necesaria. No es un CAD ni certificación de evacuación.

## Importación de planos y croquis
PDF (PDF.js empaquetado localmente), JPG, PNG y WebP hasta 20 MB. Los planos proporcionados permiten recortar y calibrar dos puntos; análisis local de componentes de tinta y texto PDF propone rectángulos editables, no reconoce con certeza muros, columnas o símbolos. No selecciona nada automáticamente. Los croquis sin escala permiten marcar vértices y capturar metros por pared, con dirección ortogonal sugerida o ángulo editable; se rechaza cierre mayor de 2 cm y diferencias de paredes mayores de 3 cm. Las longitudes por sí solas no determinan polígonos arbitrarios; verificar ángulos. No se superpone una imagen no proporcional al plano reconstruido. Importar conserva obstáculos anteriores, rechaza los que queden fuera de límites y reinicia el historial con confirmación cuando había geometría previa. El original no se almacena, solo referencia comprimida de plano a escala y geometría aceptada; la confirmación de escala y guardar siguen siendo explícitos. No cambia snapshots de eventos existentes.

## Montajes alternativos
En Distribución > Comparar montajes, el generador calcula Montaje simétrico, Máximo aprovechamiento y Mayor amplitud en un worker local con búsqueda heurística acotada; se comparan mesas/personas ubicadas, separación mínima entre pares cercanos, avisos de circulación y auditoría. Conserva exactamente asignaciones, tipos, sillas y mesas bloqueadas. No modifica el evento hasta aplicar; una propuesta parcial requiere confirmación. Puede producir menos de tres configuraciones distintas y no garantiza óptimo global. Al aplicar se usa el guardado y deshacer existentes. Las alternativas no se almacenan por separado, solo la elegida. Límite de 45 segundos en interfaz.

## Montaje manual
Cuarta opción en Comparar montajes y acceso directo en Distribución. No necesita el generador automático. Puede conservar las posiciones actuales o retirar del plano todas las mesas desbloqueadas, con asignaciones y modelos intactos. Retirar del plano una mesa individual no la elimina. Reubicar por arrastre o selección y toque; permanecen las validaciones físicas, bloqueos, semáforo y deshacer. No se guardan cambios al conservar el montaje actual.

## Navegación por perfil
Administrador: Evento, Lugar, Usuario y Mobiliario. Crear evento se encuentra únicamente dentro de Evento; no duplicar esta entrada en el menú. Planner: Evento y Lugar. Novios: Evento. Salones privados aislados por cuenta, sin modificar biblioteca general. Catálogo general opcional o específico por lugar, administrado. Silla pequeña >= capacidad silla grande; ambos tamaños necesarios al guardar catálogos nuevos o editados. Los eventos anteriores conservan snapshots. No se inventa mobiliario disponible.

## Administración integral de cuentas
El administrador puede crear wedding planners, editar nombre/empresa/correo de planners y novios, desactivar y reactivar, renovar activación, generar recuperación manual, cerrar sesiones y consultar eventos/salones/sesiones y movimientos. El correo modificado invalida contraseña, sesiones y códigos; requiere nueva activación. El administrador inicial está protegido y no se modifica desde este módulo. El rol no se altera; los novios se vinculan desde el evento. Borrado permitido solo en cuentas desactivadas sin eventos, membresías, salones privados ni referencias históricas, confirmando el correo; no se borra en cascada información de eventos. La biblioteca de lugares permanece universal, los salones privados aislados. Sin correo automático configurado, la entrega es manual por el administrador.

## Aprobación y cambio de salón
Solo una aprobación por evento, reemplazada por la siguiente. El borrador actual nunca se bloquea al aprobar; cambios posteriores requieren nueva aprobación. Última aprobación visible como referencia de solo lectura (plano y datos conservados). No hay historial ni recuperación de múltiples versiones. Administrador y organizador pueden cambiar a otro salón validado del mismo lugar; se conserva catálogo del evento, invitados, grupos, mobiliario y asignaciones, y se reinician posiciones y bloqueos físicos previa confirmación. No se modifica la biblioteca. Las restricciones de capacidad y geometría se revisan antes de aprobar. El cambio de salón no verifica disponibilidad comercial ni permite restaurar un borrador anterior.
