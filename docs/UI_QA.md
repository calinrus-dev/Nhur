# QA de la interfaz

## Cimientos de la interfaz del 24 de diciembre de 2026

En navegador, sobre la demostración y con la versión web exportada. Falta el teléfono y la tablet.

- **Navegación.** A 412, 820, 1.180, 1.440 y 1.920 px: Inicio y sus páginas, un Entorno propio y uno ajeno, sus partes, Equipo, Explorar, Tú y una conversación. De 1.920 a 412 px se conserva el Entorno abierto. Los paneles se abrieron con botón y con Ctrl+B y Ctrl+J, se cerraron con Escape y se fijaron.
- **Paneles con el ratón.** A 1.440 px salen al llevar el ratón al borde y se van al apartarlo. Los que se abren con el botón se quedan.
- **Paneles fijos.** Con los dos fijos, a 840 px se recoge Canales, a 412 px se recogen ambos y a 1.440 px vuelven. Fuera del Entorno solo queda el menú.
- **Paneles y barra con el dedo.** Con toques simulados. A 760 px los dos paneles siguen al dedo al abrirse y al cerrarse, y un gesto corto o vertical no los abre. En web esto no existía y se añadió para pantallas táctiles; con ratón, arrastrar sigue seleccionando texto. A 412 px la barra sube y baja con el dedo y vuelve a su sitio si el gesto es corto.
- **Recorrido a clics.** Desde el menú de PC y desde la barra y la fila del móvil: los cinco destinos, tres Entornos, sus partes, la lista de todos, una conversación y Volver. Aquí apareció que ir de un destino a otro no hacía nada, porque el router solo sabía volver desde algo abierto encima; quedó corregido y con prueba. También que un Entorno abierto desde el menú se quedaba al 90 % de su tamaño, porque las entradas de Reanimated en web conservan lo que miden a media animación.
- **Enlaces.** `/space`, `/channels`, `/wiki`, `/space-members`, `/spaces?view=discover`, `/chats?open=` y `/member` con la propia cuenta llegan a su sitio, y Volver desde un enlace lleva a la lista que toca.
- **Textos.** Un guion buscó textos cortados con la letra al 160 % a 320 y 412 px, y al 130 % a 412, 820 y 1.180 px. Solo llevan puntos suspensivos los que escribe la gente. Ninguna pantalla se sale de lado.
- **Contraste.** 4,5:1 en los 24 temas con las ocho combinaciones de efectos, en prueba automática sobre el lienzo y sus superficies. El texto sobre una foto se miró a ojo.

## Teléfono del 24 de diciembre de 2026

Un teléfono Android ARM64 con Android 17, 120 Hz, navegación de tres botones y letra del sistema al 160 %. El APK compilado en GitHub se instaló con `adb install -r` sobre la versión anterior, sin borrar datos. Se probó la demostración en dos rondas, la segunda con la interfaz de ese mismo día.

| Medida | Primera ronda | Segunda ronda |
| --- | --- | --- |
| Primer arranque, con la migración del almacén anterior | 637 ms hasta la primera imagen | |
| Cinco arranques en frío | Entre 346 y 403 ms | Entre 401 y 481 ms |
| Desplazamiento rápido en Global | 0,50 % con tirón, p99 de 23 ms | 0,86 %, p99 de 38 ms |
| Desplazamiento rápido en un chat | 0,15 %, p99 de 21 ms | 0,32 %, p99 de 17 ms |
| Enviar un mensaje | 0,66 % | 2,09 %, p99 de 57 ms |
| Abrir el panel de emojis | 1,85 %, p99 de 36 ms | 2,42 %, p99 de 26 ms |
| Mantener pulsado un mensaje, con desenfoque | | 0,64 %, p99 de 36 ms |
| Deslizar para responder | | 1,40 %, p99 de 15 ms |
| Hoja de buscar, con el teclado | | 1,20 %, p99 de 18 ms |
| Abrir un Canal | | 2,08 %, p99 de 48 ms |
| Abrir una Entrada | | 5,24 %, p99 de 73 ms |
| Leer una Entrada | | 0,29 %, p99 de 16 ms |
| Memoria en la portada, con las cuatro pestañas y tras abrir un chat doce veces | 259, 456 y 584 MB | |
| Memoria con las cuatro partes de un Entorno y un Canal abiertos | | 610 MB |

- El teclado abrió al primer toque en cinco de cinco intentos, en las dos rondas, y la conversación subió con él. El panel de emojis ocupó su sitio y el botón atrás lo cerró sin dejar nada asomando.
- Deslizar un mensaje hacia la izquierda abrió la respuesta con su cita y el teclado. El doble toque puso el corazón y otro lo quitó.
- La cámara pidió su permiso, se abrió y volvió al chat.
- Abrir y cerrar un chat seis veces y doce veces dejó la misma memoria y el mismo número de vistas.
- La segunda ronda encontró cinco defectos. Se corrigieron y se vieron bien en el teléfono en una tercera, con el mismo binario y el JavaScript de los arreglos, sin el código de avisos con la app cerrada:
  - La hora de cada mensaje salía dos veces, y en los cortos se pisaban. Dentro de otro texto, Android lee `transparent` como «sin color».
  - Al volver de la cámara, el panel de adjuntar quedaba vacío. Cerrarlo antes de salir no bastó, porque la pausa cortaba también el cierre y dejaba la pantalla levantada. Ahora la cámara espera a que termine, y cinco de cinco vueltas quedaron bien.
  - Con esta letra, los rótulos de ese panel se partían a mitad de palabra.
  - Con esta letra, las pestañas de la wiki tapaban la primera línea de su portada. Las portadas crecen ahora con su texto.
  - Las filas que se desplazan pintaban un degradado negro sobre las tarjetas claras. Ahora se desvanece el contenido, y solo por el lado donde hay más.
- En la tercera ronda, abrir otra Entrada desde Global dio un 1,94 % de cuadros con tirón la primera vez y un 1,5 % las dos siguientes.
- La app se cerró una vez, con `addViewAt` de React Native, tras abrirla mientras Android terminaba de reemplazarla por la versión nueva y creaba dos actividades seguidas. Con arranques normales, siete recorridos del mismo camino no lo repitieron.
- Falta la letra al 100 %, un teléfono de 4 GB, para el que la memoria de base es alta, y que alguien valore la vibración en la mano.

## Ensayo local de dos cuentas del 24 de diciembre de 2026

Dos cuentas en Chromium sobre las migraciones reales en PGlite, con un Realtime y un Storage mínimos que hablan el protocolo del cliente y aplican las políticas del proyecto. Pasaron los 27 pasos: mensaje, reacción, respuesta, edición, borrado, dados, imagen privada, burbuja, corte de conexión y directo; rol, Canal restringido, Máscara e invitación; Entrada, comentario, edición, denuncia, ocultación con motivo, mensaje retirado y página de la wiki aprobada. Un mensaje tardó unos 400 ms de una pantalla a la otra.

El ensayo destapó fallos que las pruebas unitarias no veían:

- En web, la capa de los avisos cubría la pantalla y se quedaba con todos los clics.
- El editor abierto para un Entorno que aún no había cargado publicaba en Global.
- Cada mensaje propio descargaba la copia completa de la cuenta.

## Dos cuentas en un proyecto alojado del 24 de diciembre de 2026

Con las 16 migraciones del 23 y el 24 de diciembre aplicadas en un proyecto alojado de pruebas del plan gratuito, dos cuentas reales repitieron en Chromium los 27 pasos del ensayo y pasaron todos. Un mensaje tardó 383 ms de una pantalla a la otra y «escribiendo», entre 145 y 207 ms. También pasaron nueve comprobaciones por API del aspecto, lo fijado en el perfil y las carpetas, con datos que el servidor debe rechazar. Las cuentas, sus Entornos y sus archivos se borraron al terminar.

Dos cosas solo se vieron contra el servicio alojado:

- La primera conexión tras reactivar el proyecto falló con `MissingPartition`, porque Realtime aún no había preparado el día. La app volvió a intentarlo y entró.
- En un directo sin estrenar, «escribiendo» se pedía antes de que existiera la conversación. El servidor lo rechazaba y los reintentos se espaciaban hasta 60 s. Ahora se pide desde el primer mensaje: 2,7 s en lugar de 7,8 s en la misma prueba.

El análisis de Supabase no encontró errores. Señaló un índice repetido en `memberships` y 14 claves foráneas sin índice. `202612240004_indexes` lo corrige.

Después, con las 21 migraciones del 23 y el 24 y la app con todas las áreas encendidas, otras dos cuentas reales pasaron 13 pasos más:

- Mensaje en 348 ms, «escribiendo» en 168 ms, cuatro envíos sin descargar la copia, un directo nuevo y una Entrada denunciada con su categoría.
- Un mensaje y un Entorno +16 cerrados para una cuenta de 15 años, sin que su texto ni su fecha de nacimiento lleguen a la otra parte.
- Un mensaje retenido por un filtro y publicado al aprobarlo, un aviso cuyo recurso no pudo contestar quien actuó, una votación con papeleta secreta y la copia de la cuenta.

Por API se comprobaron una mudanza de Canal a un Entorno privado y el escudo de un rol. Un grupo necesita tres cuentas y se recorrió solo en local, con 7 pasos. Estas cuentas también se borraron.

La revisión de las reglas, `202612240008_hardening`, se comprobó después por API en el mismo proyecto, ya con las 32 migraciones, y con otras dos cuentas que también se borraron. Pasaron los 16 casos:

- Una cuenta subió una imagen y la otra la descargó con los mismos bytes. La de un Entorno privado no le llegó ni pudo firmar su enlace. Entraron 20 subidas sin terminar y la 21 se rechazó, sin contar las terminadas.
- Crear un Entorno, unirse, editar el perfil, bloquear y desbloquear. Unirse a uno privado sin invitación se rechazó.
- Enviar y editar un mensaje. El carácter nulo, escapado en una tarjeta o suelto, se rechazó sin afectar a la copia de la otra cuenta.
- Un reintento exacto se aceptó una sola vez, también con los recibos que dejaba la versión anterior. Usar el mismo identificador para otra operación se rechazó.

## Gestos, plantillas y bandeja del 29 de noviembre de 2026

- En Chromium táctil de 390 px, el menú Crear mostró Plantillas antes de las demás acciones. Un movimiento horizontal en el tirador conservó la hoja y el arrastre hacia abajo la cerró. Un lienzo nuevo abrió con título y texto. El carril permitió añadir la tabla ordenable y verla con el ojo. Mantener pulsada una Entrada dejó abierto el menú al soltar y conservó la ruta del feed.
- En Chromium se creó una plantilla personal, se abrió como nueva Entrada y se guardó un borrador como otra plantilla. A 320 px con zoom al 160 %, la vista previa local de llamadas confirmó la selección accesible del micrófono de muestra y la acción Colgar.
- La prueba de bandeja seleccionó dos conversaciones con pulsación prolongada y casillas, guardó una carpeta y la recuperó después de recargar. Quitar un chat mantuvo el hilo en el listado completo. Se comprobó el recorrido en ventanas móviles y al 160 %.
- Los mensajes con URL larga, menciones y hashtags pasaron en Chromium móvil, a zoom del 160 % y en escritorio. Los enlaces de Nhur reconocidos conservan el destino. Las páginas externas no se solicitan al mostrar el mensaje.
- El APK ARM64 se actualizó por ADB sobre la firma de desarrollo manteniendo la instalación. En el teléfono con Android 17 y letra del 160 % se comprobó el cierre de Plantillas por arrastre desde el tirador. La vista previa local de llamadas mostró los controles de pie separados de la navegación de tres botones. La pulsación larga sobre una Entrada se verificó en navegador. Quedan iOS, sincronización de carpetas, push, plantillas oficiales e historias con audiencia remota.

## Navegación, chat y editor del 29 de noviembre de 2026

- En un teléfono Android ARM64 con Android 17, tipografía al 160 % y navegación de tres botones, el teclado de la demo comenzaba a y=1534 px y el compositor terminaba a y=1489 px. Adjuntar y el botón de envío con texto quedaron a y=1493 px. Con el teclado cerrado, el área de escritura terminaba a y=2574 px y la barra de navegación del sistema comenzaba a y=2626 px.
- La actualización ARM64 con el editor reorganizado se instaló sobre la firma de desarrollo existente. En el mismo Android se abrió la Tabla ordenable desde Plantillas. El ojo abrió la vista previa con Publicar en la cabecera y sin barra de edición. La segunda instalación comprobó que las celdas envuelven el texto de la tabla al 160 % sin perder caracteres. También se amplió un mensaje de prueba conservando el foco y se envió en el chat de demostración con el teclado abierto.
- En Chromium se probaron el compositor ampliable, las citas, los adjuntos y el envío en escritorio, en 320 × 370 y a 390 px con zoom al 160 %. Se comprobó la ruta desconocida con HTTP 404 y se recorrieron Perfil, edición de nombre y bio y aplicación del marco Glow Up al 160 %. El marco persistió después de recargar.
- El editor en Chromium abrió Plantillas desde Crear y aplicó fondo blanco y un borde extraído de una imagen PNG local. La vista previa aplicó contraste negro sobre blanco, ordenó la tabla en ambas direcciones y conservó tres columnas en su orden tanto apiladas en móvil como en fila en escritorio. La segunda cuenta del adaptador local abrió el mismo Entorno público tras entrar con contraseña.
- La vista previa estática incluye la página 404 de Nhur. Los archivos estáticos ausentes mantienen su respuesta de error. La regla de hospedaje se debe verificar antes de producción.

## Editor móvil del 29 de noviembre de 2026

En la revisión anterior, Chromium táctil a 320 × 740 comprobó que la vista previa comenzaba en el título, ocultaba las herramientas y permitía publicar desde la barra inferior. El recorrido actual usa Publicar en la cabecera. Volver al editor recuperó la posición de desplazamiento y el texto pegado. A 320 × 370 se verificó que la barra de bloques cede espacio y que el campo sigue editable. Con zoom web al 125 % y al 160 %, el destino y la identidad quedaron visibles y el aviso de publicación apareció una vez junto al botón, sin desbordamiento horizontal.

Se repitieron la selección de formato, las estructuras, la reapertura de borradores y la publicación en la demostración. La prueba de imagen en Chromium incluyó arrastre táctil, reapertura del borrador y sustitución del adjunto local por una URL HTTPS.

En un teléfono Android ARM64 con Android 17 y fuente del sistema al 160 %, se instaló el APK ARM64 de pruebas con la firma de desarrollo existente. El borrador sobrevivió a la actualización. Se verificaron la edición del cuerpo por encima del teclado, la apertura de la vista previa en un toque, la confirmación de destino y la publicación en la demo local. Los controles quedaron por encima de la navegación del sistema. Quedan pendientes la galería física, el registro y la recuperación por correo, Google y el recorrido entre dos dispositivos.

## Validación local del 18 de noviembre de 2026

- En Chromium a 390 × 844 y 1440 × 900 se recorrieron Global, catálogo, ficha con reglas, alta de membresía y conversación. Se verificaron la persistencia tras recargar y el bloqueo de lectura tras perder acceso. Las ocho revisiones automáticas de esas pantallas terminaron sin infracciones de axe. La comprobación de acceso incluyó la carga de la portada.
- El recorrido de tres cuentas usa Chromium, el SDK Supabase y las migraciones reales en PGlite. El adaptador local simula identidad y transporte HTTP. Comprueba participación, moderación, invitación privada, intercambio de directos, aislamiento de un tercero y conservación del contenido ajeno tras una baja. [Prueba reproducible](../scripts/qa/README.md).
- Se repitieron por HTTP las operaciones contra PostgreSQL 18.7, Supabase Auth 2.198.0 y PostgREST 16.6 en loopback con sus siete migraciones. Dos altas por contraseña, permisos de Canal, invitación con doble canje, directos, bloqueo, decisión de moderación, respuesta HTTP 429 y baja con conservación del contenido ajeno pasaron con sesiones reales.
- En Chromium, dos cuentas nuevas completaron la bienvenida y volvieron a entrar con contraseña contra esos mismos servicios. Una creó un Entorno, la otra se unió y publicó, y la primera leyó la Entrada después de recargar. Las 24 respuestas de identidad y datos terminaron correctamente y el navegador no registró errores de JavaScript.
- Se exportó la app en modo demostración y contra dos orígenes de prueba. Metro incluye las variables públicas en su clave de caché para que HTML y JavaScript apunten al mismo destino entre compilaciones.
- Gradle completó el APK de demostración 0.1.0 para Android ARM64. `apksigner` verificó su firma local de desarrollo. Las 25 bibliotecas nativas admiten páginas de 16 KiB y `zipalign` verificó el archivo. El manifiesto empaquetado desactiva la copia de seguridad y excluye el permiso de superposición. La instalación de esta versión en un teléfono queda pendiente.
- Con 200 Entradas y 80 coincidencias en el mismo banco de pruebas, la mediana del filtrado durante la escritura pasó de 5,59 a 0,30 ms. Tras cambiar el estado, pasó de 5,90 a 4,79 ms. Se midió el filtrado en Node. Para repetir, ejecutar `NHUR_BENCHMARK_SEARCH=1 npm test -- --runInBand --runTestsByPath apps/expo/src/features/social/search-performance.test.ts`.
- Los reintentos de red preservan las operaciones pendientes después de seis fallos consecutivos. La demo, las cuentas sin red y las sesiones en segundo plano suspenden el sondeo periódico. Se mantiene la protección de visibilidad tras sincronizar.
- La auditoría dejó a cero las alertas críticas. El único aviso directo que queda en el árbol de dependencias es el de `picomatch`. npm lo propaga a sus consumidores. El paquete no figura en los mapas de módulos de los tres clientes exportados. La política de CI sigue marcando la auditoría en rojo. [Aviso de seguridad](https://github.com/advisories/GHSA-fc5q-39xc-vjpf).

Las comprobaciones con servicios de identidad y datos alojados, recuperación por correo, OAuth, recuperación desde una copia de seguridad y distribución con firma de tienda siguen pendientes.

## Historial de la versión anterior


Revisión: 2026-10-21. Entorno local con datos de demostración y sin Supabase alojado.

### Controles de entrega

Resultados registrados en esta entrega:

| Control | Resultado |
| --- | --- |
| TypeScript estricto y ESLint sin avisos | Aprobados |
| Jest | 19 suites, 75 pruebas aprobadas |
| Límites de arquitectura | 7 pruebas aprobadas |
| Backend PostgreSQL local | 9 comprobaciones del runner aprobadas |
| Enlaces de documentación | 30 archivos Markdown comprobados |
| Compatibilidad Expo SDK 57 | Dependencias compatibles |
| Exportación web | Aprobada; rutas estáticas generadas |
| Exportación Android/iOS | Ambos bundles generados |
| Navegador y axe | 26 rutas × escritorio/móvil: 52 vistas sin errores JS/HTTP, sin desbordamiento horizontal y sin incidencias de accesibilidad automática |

Rutas analizadas en la revisión final: acceso, recuperación, nueva contraseña, Global, Entornos, ficha de Entorno, directorio/detalle de Canal, directorio/chat/directo, llamada, editor, Entrada, perfil propio/público, biblioteca, tienda, LX, Glow, búsqueda, ajustes, actividad, guardadas, intereses y bots. La recuperación se revisa sin cuenta, incluido su estado de acceso no disponible.

La exportación de bundles no prueba permisos ni comportamiento físico de Android/iOS.

### Escenarios requeridos

- Acceso compacto en escritorio/móvil; validación de correo, cambio de modo y botones Google/Facebook sin proveedor configurado.
- Búsqueda con y sin resultados, abrir un Entorno, leer información, unirse y abrir Canal.
- Chat: enviar texto, buscar, citar, abrir información, emojis, stickers, adjuntos y reproducir el audio de ejemplo.
- Editor: añadir/editar/mover bloques, guardar, reabrir borrador y publicar en vista local.
- Perfil/identidades, guardadas, actividad, ajustes y menú Crear móvil.
- Recargar rutas directas y verificar que no haya errores de consola, desbordamiento horizontal ni fallos graves de accesibilidad automática.

No se graba el micrófono del usuario durante una prueba automatizada. La denegación de permisos y la grabación en teléfonos reales necesitan validación manual específica.

### Interacciones comprobadas

- Validación de correo y respuesta de Google sin configuración, sin iniciar un acceso ficticio.
- Catálogo, búsqueda vacía, detalle de Entorno y apertura de Canales.
- Mensaje de Canal guardado con identidad contextual; burbuja propia, sticker y conservación del texto no enviado al mandar el sticker.
- Panel de audio sin solicitar micrófono; envío y reproducción del audio de ejemplo.
- Selección del WAV de prueba como archivo local, envío, recarga y reproducción posterior desde almacenamiento persistente.
- Información del Canal y pestaña de Entradas.
- Texto, cita y encuesta editados; reordenación, vista previa, cierre/reapertura del borrador con opciones conservadas y publicación local.
- En móvil: Global/Entornos/Crear/Chats/Perfil permanecen estables; Crear abre Entradas, biblioteca, Smart Blocks, chats/llamadas y Entornos. Una conversación sustituye la barra por su compositor.

### Límites

OAuth y Supabase alojado no se validan con credenciales reales. El micrófono no se graba durante la prueba; se valida su panel y la reproducción/adjunto con un WAV sintetizado. Quedan pendientes permisos, grabación y galería en dispositivos físicos. La comprobación automática no sustituye una auditoría completa con lector de pantalla o usuarios reales.

### Revisión integral de la interfaz — octubre de 2026

Se revisan acceso, recuperación, Global, Entornos, detalle de Entorno, directorio/detalle de Canal, directorio/chat/directo, llamadas, editor, lectura, perfiles propio/público, biblioteca, tienda, LX, Glow, búsqueda, ajustes, actividad, guardadas, intereses y bots. Los informes automáticos cubren 26 rutas en escritorio (1440 × 900) y móvil (390 × 844), más interacciones manuales en navegador.

Correcciones de esta revisión:

- El compositor del chat tiene texto con ancho útil, crecimiento acotado, envío con Enter y salto con Shift+Enter en web, controles secundarios agrupados y borradores de texto por conversación. Se comprueba regresar y recuperar el texto, y que enviar lo limpie.
- Los mensajes usan una sola acción contextual visible, fechas legibles, burbujas que se contraen en móvil y audio de anchura suficiente. Las menciones y los controles de contenido no quedan anidados dentro de otro botón.
- Los sonidos se instancian solo en cliente y cuando están activados: se elimina el fallo de renderizado estático React 419 y la carga innecesaria de cuatro reproductores en todas las pantallas.
- La selección de un chat privado espera a cargar el estado local: abrir su URL directa no produce el error de hidratación React 418 ni un cambio prematuro de la barra inferior.
- Movimiento reducido comparte una sola suscripción a la plataforma. Las apariciones mantienen el contenido visible y los temporizadores de mensajes se detienen al finalizar.
- Las cabeceras móviles, botones y enlaces permiten ajuste de texto; el saldo del perfil ocupa una sola línea. Los perfiles separan Entradas, venta, plantillas y biblioteca, con bloqueo/reporte en opciones del perfil.
- Los filtros se despliegan cuando se necesitan. La búsqueda incluye menciones y excluye bloques restringidos; tampoco se pueden copiar como plantilla hasta desbloquearlos.
- Etiquetas y categorías conservan espacios y saltos mientras se escriben. Se validan publicación con categoría/colaborador, cambio de formato, guardado y navegación.

Los resultados concretos se guardan en los artefactos de la revisión. Un informe sin errores significa que no se detectaron en esas rutas y tamaños, no una garantía sobre todos los dispositivos o combinaciones posibles. La exportación Android/iOS verifica el empaquetado; permisos, teclado del sistema, lectores de pantalla y llamadas reales requieren dispositivos y servicios conectados.

### Instalación Android y texto ampliado

La APK ARM64 de la maqueta editorial se instaló sobre la versión existente del teléfono (Android 16), sin desinstalar ni borrar datos. Se confirmó su arranque y actividad en primer plano. Los registros inspeccionados no mostraron errores ReactNativeJS ni un cierre AndroidRuntime; sí registraron avisos de componentes del fabricante. Esta comprobación no cubre micrófono, cámara ni llamadas.

El dispositivo usa una escala de fuente de 1.6. Se detectó un solapamiento en la cabecera y se corrigió con altura mínima adaptable, etiqueta local de una línea y más ancho útil. La barra inferior separa su borde de la zona de navegación del sistema y ajusta las etiquetas al espacio disponible. Se conservan la escala del sistema y el texto ampliado del contenido. La APK corregida está compilada; queda pendiente instalarla y comprobarla al reconectar el dispositivo.

Después del ajuste pasan tipos, lint, 75 pruebas Jest, 7 pruebas de arquitectura, 9 comprobaciones PostgreSQL y enlaces de documentación. Pasan exportaciones web/Android/iOS y la comprobación web de Entornos en móvil/escritorio, sin errores detectados ni desbordamiento horizontal. El control Expo en línea pidió parches más recientes (`expo ~57.0.31`, `expo-router ~57.0.29`, `@expo/ui ~57.0.26`): por ello `npm run verify` no terminó en verde. El control sin red pasó contra las versiones instaladas, pero no sustituye esa comprobación en línea. No se actualizaron dependencias durante la instalación.
