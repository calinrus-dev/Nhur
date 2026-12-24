# Estado de Nhur

Revisión del 24 de diciembre de 2026. En desarrollo, sin versión pública.

## Vida diaria, cuidado y código abierto del 24 de diciembre

| Área | Qué hay | Qué falta |
| --- | --- | --- |
| Navegación | [Mapa](docs/EXPERIENCE_MAP.md): Inicio, Explorar, Chats, Avisos y Tú, con los Entornos al lado. Dentro de un Entorno manda el Entorno, y los paneles se recogen y se pueden fijar. El botón de crear ofrece lo que puede vivir donde estás. Un número es que te hablan; un punto, que hay novedades | Teléfono y tablet de verdad, ordenar los Entornos y verlo con alguien que no conozca la app |
| Edad y avisos | Fecha declarada, +16, +18 y motivos en Entornos, Canales, Entradas, mensajes, imágenes, wiki y Máscaras. Lo tapado no se filtra por avisos, buscador ni listas. [Reglas](docs/AGE.md) | Una comprobación de edad de verdad. Hasta entonces, lo +18 está cerrado. Revisión legal |
| Gobierno | Medidas graduadas con motivo y recurso, normas que se aceptan, filtros, votaciones, traspaso, herencia y cierre. [Contrato](docs/GOVERNANCE.md) | Quién atiende los recursos contra una propiedad |
| Avisos con la app cerrada | Directos, menciones, respuestas, invitaciones y medidas, agrupados por conversación. Respetan lo silenciado, los bloqueos, lo tapado y la noche de un menor. Apagados y sin enseñarse hasta tener credenciales. [Guía](docs/PUSH.md) | Las credenciales de FCM y APNs y verlo en un teléfono de verdad |
| Copias y mudanzas | Cuenta, Entorno, Canal o chat en un zip que se lee en cualquier navegador, con o sin archivos, y que se puede volver a traer. Un Canal puede hacerse Entorno. [Formato](docs/ARCHIVE_FORMAT.md) | Medir copias grandes en un teléfono modesto |
| Reutilizar | Packs, plantillas y bloques guardados que se copian entre Entornos y se comparten con un código | Catálogo público |
| Glow y Glow Up | Solo cambian el aspecto. Se notan en nombre, marco, aura, Entradas y burbujas | Compras reales |
| Efectos y letra | Cristal, brillos y movimiento por separado sobre una base sólida, con cuatro combinaciones con nombre. Onest para leer y para los títulos de Nhur | Medir cada combinación en un teléfono modesto y bajarlas con ahorro de batería |
| Letra grande, toque y gestos | Hasta el 160 % en Ajustes, con barras, botones, filas y pestañas que crecen. La vibración solo avisa de un cambio. Los avisos se deslizan como los chats, con su botón y Deshacer | Verlo en el teléfono y quitar un aviso |
| Idiomas | Catálogo en español e inglés para los controles comunes, el estado y casi todos los Ajustes, con el idioma a elegir en Ajustes. El lint rechaza un texto nuevo fuera del catálogo | Los textos de 249 archivos, los errores del servidor, seguir el idioma del teléfono y que alguien que hable inglés lo revise |
| Código abierto | AGPL-3.0, [acuerdo de aportaciones](CLA.md), [filosofía](docs/PHILOSOPHY.es.md), [guía para montarlo](docs/SELF_HOSTING.md) y licencias dentro de la app | Añadir las licencias de las librerías nativas |

Recorrido en navegador, en tamaño de móvil y de PC, sobre la demostración: crear y personalizar un Entorno, escribir con Máscara, marcar una imagen, reaccionar, aceptar un traspaso, convertir un Canal en Entorno, hacer una copia con una imagen dentro y volver a traerla, y un recurso contra una medida. En un teléfono Android se probaron los gestos, el teclado, la cámara, el desenfoque y el desplazamiento. Falta el lector de pantalla. [Medidas](docs/UI_QA.md#teléfono-del-24-de-diciembre-de-2026).

Un error de hidratación de React (n.º 418) apareció una vez en web y no ha vuelto en más de 19 cargas. La causa sigue sin conocerse.

## Reconstrucción con la estética de Glow

Se ha rehecho la interfaz, el almacén local y el servidor sobre la misma base de dominio. Las secciones siguientes, anteriores a esta fecha, quedan como historial.

| Área | Qué hay | Qué falta |
| --- | --- | --- |
| Aspecto | Motor de temas que se hereda de Global a Entorno y Canal, cristal, diez fondos animados, ocho letras y tres niveles de luz. Galería en `/lab` | Medir la batería y un teléfono modesto |
| Entornos | Estudio con 24 temas y vista previa viva, asistente de creación con 7 tipos de comunidad, inicio por secciones, niveles y visita diaria | Invitar con enlace |
| Canales y roles | Grupos, seis tipos de Canal, acceso por rol, jerarquía, sanciones y revisión | Edición de portada del Canal |
| Chat | Teclado sincronizado, Máscaras, acciones, narración, dados, reacciones, respuestas, fijados, notas de voz y escritura larga | Voz entre personas |
| Perfiles | Perfil global y por Entorno, Máscaras con ficha por secciones, racha y reputación | Contador de seguidores |
| Global y wiki | Flujo por formatos, comentarios, encuestas, cuestionarios y wiki con revisión | Recomendaciones más allá de seguidos y pertenencia |
| Datos | Una fila por entidad en SQLite e IndexedDB, historial paginado, migración desde el formato anterior | Probar varias pestañas y dispositivos a la vez |
| Servidor | Veintitrés migraciones nuevas: operaciones, tiempo real, archivos privados, roles, invitaciones, Máscaras, wiki, comentarios, votos, reputación, aspecto del perfil, carpetas, edad y marcas, categorías de denuncia, grupos privados, gobierno de los Entornos, mudanza de Canales, copia de la cuenta, una revisión de las reglas antes de publicarlas y avisos con la app cerrada. Todas están aplicadas en un proyecto alojado de pruebas | Recorrer allí los grupos con tres cuentas y la copia completa desde la app |

Medido en el equipo de desarrollo con 5.000 mensajes guardados: enviar uno cuesta 0,75 ms de almacén. Con el formato anterior, que reescribía todo el estado en cada cambio, eran 28,6 ms. En un teléfono de 120 Hz, el chat se desplaza con entre un 0,15 % y un 0,32 % de cuadros con tirón. [Medidas](docs/UI_QA.md#teléfono-del-24-de-diciembre-de-2026).

El tiempo real y los archivos funcionan en un proyecto alojado de pruebas: dos cuentas reales completaron allí 27 pasos con chat, roles, Máscaras, archivos, denuncias, Entradas y wiki. [Resultado](docs/UI_QA.md#dos-cuentas-en-un-proyecto-alojado-del-24-de-diciembre-de-2026). Las pruebas automáticas usan PostgreSQL embebido con sustitutos de Supabase Realtime y Storage. `EXPO_PUBLIC_ENABLE_REALTIME` los enciende. [Backend](docs/BACKEND.md) · [Contrato](docs/CONTRACTS.md).

La sala de voz es una vista previa local. Voz, vídeo y ver contenido juntos necesitan un servidor de medios.

## Interacciones móviles y plan integral del 29 de noviembre

Se documentaron el diseño móvil y las dependencias de interfaz, permisos, datos, rendimiento y distribución. El menú Crear y el editor muestran Plantillas en un carril horizontal. El lienzo comienza con título y un campo de texto. Las Entradas tienen acciones contextuales y resaltado al mantener pulsado. Se puede guardar una copia personal desde un borrador o una Entrada que cumpla las reglas de reutilización.

La bandeja permite seleccionar varios chats y guardarlos por cuenta y dispositivo en carpetas. El chat distingue enlaces, menciones y hashtags. Los enlaces de texto se abren bajo demanda y la búsqueda se conserva como destino de menciones y hashtags. Se corrigieron la zona segura y los controles de la vista previa local de llamadas. Las plantillas oficiales, el silenciado de notificaciones push y las reacciones a historias quedan como contratos remotos.

## Pulido del editor móvil del 29 de noviembre

La vista previa empieza por el título. El ojo de la cabecera alterna la vista y Publicar permanece arriba a la derecha. Al regresar se recuperan la posición de edición y el texto que estaba en el importador. En una ventana baja, la barra de bloques deja sitio al contenido. Abrir el destino muestra las opciones de Entrada y los avisos de publicación aparecen junto a la confirmación. [Pruebas del editor](docs/UI_QA.md#editor-móvil-del-29-de-noviembre-de-2026).

Se instaló la compilación ARM64 sobre la anterior y se verificó el editor en un teléfono con Android 17 y texto del sistema al 160 %. Se corrigieron la superposición del teclado y de la navegación del sistema y se comprobó un ciclo de borrador, vista previa y publicación en la demostración.

## Entradas, personalización y coste del 29 de noviembre

El editor incorpora estructura de mini página, fuentes, color de selección, formato clásico pegado e índice en lectura. Conserva borradores largos y muestra el límite de publicación. Se añadieron seis burbujas a las tres anteriores, cuatro fuentes de chat y marcos de perfil con iluminación que respeta el movimiento reducido. [Creación](docs/CREATION_AND_LX.md) · [Cobertura de las funciones históricas](docs/REFERENCES.md#amino-como-referencia-funcional).

El editor móvil agrupa herramientas y prueba el pegado con una pantalla táctil de 320 px. Chromium verificó en 390 px la selección de foto, el ajuste por arrastre y la reapertura del borrador con sus ajustes. El alta de fotos propias sigue siendo local. Se validaron las exportaciones web, Android e iOS. Falta medir rendimiento y probar la interacción en teléfonos físicos.

Se añadió el conversor de formato clásico y se corrigieron pérdidas de bloques y formato, tolerancia de reloj al dar de baja una cuenta y cierre de denuncias duplicadas. El proyecto alojado de pruebas registró las nueve migraciones. Dos cuentas desechables comprobaron sesiones con contraseña, contenido estructurado, bloqueo y baja por API. [Backend](docs/BACKEND.md).

Fuera del chat visible, el ritmo periódico pasó de 30 segundos a dos minutos. Chromium verificó cinco consultas en diez minutos fuera de chat, cero con la pestaña oculta y reconexión inmediata. La mediana de ese proyecto con ocho Entradas fue de 76 ms y el p95 de 91 ms. El build de producción comprueba que el destino y el plan se declaren y que la telemetría sin presupuesto esté desactivada. [Latencia y cuotas](docs/BACKEND.md#peticiones-cuotas-y-latencia) · [Compilación de producción](docs/CI_CD.md#configuración-de-una-compilación-de-producción).

## Entrega del 29 de noviembre

El recorrido prioritario de beta va de descubrir un Entorno a leer sus reglas, unirse y conversar. La primera prueba se centra en comunidades de anime, rol y aficiones de nicho. [Producto](docs/PRODUCT.md) y [Roadmap](docs/ROADMAP.md) recogen el alcance y los criterios de salida.

La búsqueda de Entradas admite consultas sin tildes, conserva la distinción entre `n` y `ñ` y evita devolver toda la lista con `@` o `#` incompletos. El chat separa los días según la hora local y presenta cada fecha como encabezado accesible. Se actualizaron los parches requeridos por Expo SDK 57. `npm run verify` pasó con 96 pruebas de Jest, 18 de arquitectura y configuración y 16 de backend. `npm run audit:ci` devolvió cero avisos en esa ejecución.

En Chromium de escritorio y móvil se probaron la búsqueda, la separación por días, el envío de un mensaje en la demostración y su persistencia al recargar. Se exportaron web y los bundles de Android e iOS. Queda pendiente probar esta revisión en dispositivos físicos.

## Entrega del 18 de noviembre

Global presenta un Entorno para descubrir y permite volver a los propios. La ficha muestra las reglas antes de unirse y abre el chat al participar. El acceso utiliza los proveedores configurados y ofrece una demostración explícita en instalaciones sin backend.

Las invitaciones revocables, los directos de texto por consentimiento, el bloqueo bidireccional, la creación de Entornos y Canales, la revisión de denuncias sobre Entradas y la baja de cuenta ya disponen de controles en PostgreSQL y pruebas de aislamiento. La búsqueda reaprovecha los textos visibles al escribir. El detalle de pruebas y los bloqueos de distribución se mantienen en [QA](docs/UI_QA.md) y [Backend](docs/BACKEND.md).

## Historial de la versión del 21 de octubre

### Interfaz actual

Reconstrucción editorial en grafito y blanco roto. Acceso compacto, Google/Facebook visibles, Global sin hero promocional, Entornos/Canales, lectura, búsqueda, guardados, perfil, Máscaras, actividad, ajustes, bienvenida y propuestas Glow.

Barra inferior contextual y menú Crear. Chat a pantalla completa con burbujas, respuesta citada, búsqueda, historial, emojis, stickers vectoriales, adjuntos y notas de voz locales. Información de Canal con reglas, participantes visibles, Entradas y archivos. Editor a pantalla completa con bloques editables y reordenables y publicación siempre accesible. [Mapa de pantallas y referencias](docs/EXPERIENCE_MAP.md).

### Persistencia y backend

Se conserva la base existente: dominio puro, Result/Failure, IndexedDB web y SQLite nativo por cuenta, transacciones de entidad/outbox, reintentos, recibos idempotentes y RPCs con autorización. Pruebas PostgreSQL locales incluidas. Sin credenciales hay una demostración explícita y separada.

Perfil, pertenencia, Entradas, mensajes de Canal, reportes y bloqueo disponen de contrato remoto. Falta validar un Supabase alojado y dos cuentas reales. El refresco actual es periódico y por conectividad/primer plano.

Borradores, me gusta, guardados y preferencias son locales. Creación/edición de Entornos y Canales y mensajes directos siguen siendo prototipos locales. Adjuntos y audio se guardan por cuenta en IndexedDB/FileSystem; el envío de archivos a otras personas está pendiente. Máximo 10 MB por archivo y dos minutos por nota grabada. La limpieza de archivos sin referencia requiere una política posterior.

### Límites explícitos

No hay presencia en directo, voz multiusuario, recibos de lectura, notificaciones push, hilos independientes por Entrada, invitaciones verificadas, administración remota de miembros/roles, eliminación de cuenta ni cobros. Las encuestas y listas interactivas en lectura son temporales. Los autores visibles no equivalen al directorio completo de miembros.

La UI ya no presenta contadores, actividad o voz ficticia como servicios conectados. Conserva los datos existentes y no aplica una migración destructiva.

### Validación

La entrega debe acompañarse de tipos, lint, pruebas de dominio/almacenamiento/backend, enlaces de documentación, compatibilidad Expo y exportaciones web/nativa. El registro concreto y las limitaciones de pruebas quedan en [QA de interfaz](docs/UI_QA.md).

### Siguiente integración

Validar Auth, RPCs y cambio entre cuentas reales con [Backend](docs/BACKEND.md) y los escenarios de [Offline first](docs/OFFLINE_FIRST_STRATEGY.md). Después conectar uploads, mensajería directa, notificaciones y operaciones de moderación antes de anunciar esas capacidades como remotas.


### Ampliación de creación, comunidad y LX

Nueve acentos, estilos/densidades y marcos Glow/Glow Up con iluminación; mini ficha y perfil ajeno; chat con formato y Smart Blocks. Editor con formato, tablas, listas, vídeo, imágenes ajustables y apoyos. Biblioteca con guardado explícito, búsqueda, duplicado, archivo/restauración, plantillas propias/compartidas y bloques reutilizables.

Visibilidad avanzada y promoción según rol, acceso de Canal, invitaciones con caducidad/capacidad/traza y moderación local. Tienda y monedero LX con colección equipable, recargas simuladas, desbloqueo, apoyos, costes de imágenes, comisiones y recompensas idempotentes de prueba. [Detalle y límites](docs/CREATION_AND_LX.md).

Todo saldo, plan de prueba y operación económica es local. No hay cobros ni derechos de suscripción reales. El RPC anterior rechaza los metadatos avanzados para evitar una publicación remota con visibilidad incorrecta. Sigue pendiente trasladar las políticas y el ledger al servidor antes de compartir entre cuentas.

#### Maqueta social ampliada — 21 de octubre de 2026

- Personalización contextual, selector de tono/HEX/favoritos, marcos Glow/Glow Up y estilos de burbuja; catálogo original de temporadas y atribución de creador.
- Editor con formato, tablas, vídeo, archivos/enlaces, bloques LX, borradores y plantillas. Catálogo de Entornos, destacados, etiquetas y configuración local de colaboradores con revisiones.
- Roles con permisos, jerarquía y restricciones temporales con motivo; conservación y retirada de contenido; los permisos no se trasladan al contrato remoto antiguo.
- Mensajes locales editables, eliminables/restaurables, temporales, de aperturas limitadas o precio LX; respuestas, reacciones y detalles de lectura sin recibos inventados.
- Directorios separados de Canales, chats, directos, llamadas y bots; detalle de Canal y vista previa de voz/vídeo. Navegación inferior estable y menú Crear ampliado.
- Privacidad y sonidos opcionales; bots configurables por el operador local, sin ejecución ni claves en cliente. Véase [conversaciones y bots](docs/COMMUNICATION_AND_BOTS.md).
- No equivalen a servicios de producción: siguen pendientes contratos remotos de roles/colaboración/LX, pagos, almacenamiento privado, presencia, WebRTC y ejecución de bots.

#### Revisión integral de UI/UX

Compositor y directorios de chat rehechos, perfiles compactos y navegación consistente. Corregidos renderizado estático de audio, controles interactivos anidados, texto comprimido, separadores de formularios, estados vacíos, copia de plantillas restringidas y búsqueda de menciones. Validación por rutas, accesibilidad automática e interacciones; registro en [UI QA](docs/UI_QA.md). Las integraciones pendientes siguen enumeradas en el mapa de experiencia y conversaciones/bots.

#### Instalación física y límites de compilación

La maqueta editorial se compiló e instaló en un teléfono, con arranque confirmado y sin borrar datos. Hay un perfil de compilación para equipos con poca memoria, que limita Gradle, Metro y Ninja. El ajuste posterior de cabecera/barra inferior para fuentes al 160 % está compilado; su instalación y comprobación física están pendientes de reconectar el móvil. Véanse [compilación local](docs/CI_CD.md) y [resultado y límites de QA](docs/UI_QA.md), incluida la actualización de parches que solicita el control Expo en línea.
