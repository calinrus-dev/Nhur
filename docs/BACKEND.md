# Conectar el backend de Nhur

La aplicación funciona en modo local sin configuración. Para cuentas reales necesita un proyecto Supabase del usuario. Ningún dominio, ID de proyecto, secreto de servicio o despliegue de producción se presupone.

El proyecto de pruebas es privado. Para crear el tuyo, sigue [la guía de instalación](SELF_HOSTING.md).

## Esquema

Usar un proyecto Supabase Auth dedicado a Nhur. La baja elimina la identidad en `auth.users` y el contenido propio vinculado a ella. En un proyecto que comparta identidades con otros productos hace falta un modelo de baja diferente.

Aplicar por orden las migraciones en [supabase/migrations](../supabase/migrations). Se conserva el esquema previo y sus recibos de sincronización. Las tablas privadas tienen RLS y el cliente utiliza funciones con permisos para `authenticated`.

Para la primera instalación alojada, usar un proyecto dedicado de pruebas. Comprobar el historial remoto y ejecutar `supabase db push --remote --skip-vault --dry-run` desde el proyecto CLI vinculado antes de aplicar. Revisar que el proyecto de destino y las versiones pendientes sean los esperados. Tras aplicar, volver a consultar el historial y dejar `nhur_private` fuera de los esquemas expuestos por la Data API.

| Operación | Comportamiento |
| --- | --- |
| `nhur_snapshot` | Perfil y pertenencias propios, catálogo visible, Entradas accesibles y mensajes de los Canales autorizados. Filtra bloqueos y contenido oculto antes de aplicar límites. |
| `nhur_apply_operation` | Confirma la operación y su recibo en la misma transacción. Un mismo ID y contenido tiene un único efecto. Rechaza reutilizarlo para otro cuerpo. |
| `create_space` dentro de la operación | Crea Entorno, membresía y Canal General juntos. El servidor obtiene el propietario de la sesión. Límite inicial de 20 Entornos por propietario. |
| `create_channel` dentro de la operación | Requiere pertenencia vigente y el permiso `manage_channels`. Cada Entorno admite hasta 100 Canales contando General. |
| Operaciones de comunidad | Mensajes (reacción, edición, borrado, fijado), Entornos, Canales, grupos, roles, medidas, perfiles, Máscaras, comentarios, votos y wiki. Cada tipo es una función `nhur_private.op_<tipo>` inscrita en `nhur_private.operation_kinds` con su límite por minuto. [Contrato](CONTRACTS.md). |
| `nhur_features`, `nhur_channel_history` y `nhur_space_members` | Colecciones de comunidad, historial por cursor y miembros por páginas, con los mismos permisos que la copia. |
| `nhur_review_entry` | Publica u oculta una Entrada en espera. Requiere `review_entries`. |
| `nhur_media_register`, `nhur_media_paths` y `nhur_media_discard` | Alta, lectura y borrado de archivos privados. |
| `nhur_report_queue` y `nhur_review_report` | Moderación del Entorno. Quien puede ocultar Entradas revisa las denuncias sobre personas de menor rango. Un operador designado en `nhur_private.report_operators` revisa también las del propietario y las de Global. La cola devuelve 20 pendientes y 10 decisiones recientes, de un Entorno o de todos. Descartar u ocultar exige un motivo, y quien escribió la Entrada lo lee si se oculta. |
| `nhur_push_register` y `nhur_push_discard` | Alta y baja de un aparato para los [avisos con la app cerrada](PUSH.md). Van atadas a la sesión. |
| `nhur_account_archive` | Copia de lo que ha escrito la cuenta y de sus conversaciones privadas, por páginas. |
| `nhur_delete_account` | Comprueba titular, sesión vigente y un método de autenticación de los últimos cinco minutos. Tolera hasta 30 segundos de reloj adelantado en Auth. La baja conserva Entornos, Canales y contenido ajeno. Cada Entorno del titular pasa a la primera persona de su lista de herencia que siga allí. Si no hay nadie y tampoco está cerrando, la baja falla con `NH412`. Antes de confirmar la baja, la app borra los archivos remotos de la cuenta; si no puede, no continúa. El dispositivo limpia los datos de ese UUID, incluidos borradores y adjuntos. |

Los códigos de invitación se emiten para un Entorno completo por 1, 24 o 168 horas y para 1, 5 o 25 incorporaciones. Los crea, ve y anula quien tiene `manage_invites`, y un código deja de valer si quien lo creó pierde ese permiso. Cada Entorno admite hasta 20 invitaciones activas. El emisor recibe el código una vez. La base almacena su huella SHA-256. El canje es atómico; revocar un código impide nuevas incorporaciones y conserva las membresías existentes.

En los directos, el servidor fija el remitente y verifica la política del destinatario, el contexto compartido para iniciar y el bloqueo en ambos sentidos. Ajustes permite retirar solo los bloqueos que puso la cuenta. Cada cuenta tiene un límite de escrituras por minuto y tipo de acción. Cada instalación pone los suyos en `nhur_private.write_limits`, por nombre de acción o tipo de operación; lo que no esté ahí conserva el valor del código. Una entrega repetida con el mismo recibo cuenta una sola vez. Si se alcanza un límite, la cola local conserva la operación para el reintento.

La asignación de operadores corresponde al administrador de la base de datos. El ámbito de esta consola son las Entradas. Las denuncias de mensajes y personas llegan por `nhur_features` a quien modera el Entorno; las de Global y directos, a los operadores.

Antes de invitar a participantes, asignar al menos un operador verificado en el proyecto de pruebas y comprobar la revisión de una denuncia en Global. Una base nueva empieza sin operadores. También hace falta un operador para las denuncias sobre Entradas del propietario y para un Entorno que se ha quedado sin equipo.

Ocultar una Entrada resuelve juntas sus denuncias abiertas, conserva el motivo de cada denuncia y registra una decisión. El alta de denuncias y la ocultación se coordinan para que una Entrada oculta no vuelva a quedar en la cola por una escritura concurrente.

El snapshot devuelve hasta 200 Entradas, 500 mensajes de Canal y 500 mensajes directos visibles. El directorio de directos devuelve hasta 500 contactos autorizados. El historial anterior de cada conversación se pide por páginas. Un Canal puede abrirse a todo el Entorno, a personas invitadas o a roles concretos.

## Tiempo real y archivos

`EXPO_PUBLIC_ENABLE_REALTIME=true` enciende el tiempo real en la app y exige reconstruirla. Sin esa variable queda la sincronización periódica. Las escrituras emiten con `realtime.send` en canales privados y las políticas de `realtime.messages` comprueban la pertenencia. En el panel de Supabase hay que desactivar el acceso público a Realtime.

La migración crea el contenedor privado `media`, con 10 MB por archivo y 250 MB por cuenta. Cada archivo se registra con su lugar antes de subirlo. La app lo muestra con enlaces firmados de una hora que renueva a los 50 minutos.

## Aplicar migraciones a un proyecto alojado

Supabase pausa los proyectos del plan gratuito que llevan un tiempo sin uso. En pausa no responden y la CLI falla con `DbConfigIpv6Error`, aunque la red esté bien. Se reactivan en el panel con «Resume project», conservan sus datos y tardan unos minutos.

1. Hacer una copia de la base.
2. Ejecutar `npm run test:backend`.
3. Ejecutar `supabase db push --remote=<ref> --skip-vault --dry-run` y comprobar el destino y las versiones pendientes.
4. Repetir sin `--dry-run` y revisar el historial.
5. Comprobar que existen el contenedor `media` y las políticas `nhur_receive`, `nhur_publish` y `nhur_media_*`. Las migraciones las omiten sin error si faltan los esquemas `realtime` o `storage`.
6. Probar con dos cuentas un mensaje, una imagen y una baja antes de encender el tiempo real.

Las del 23 de diciembre se aplican juntas y en orden: las de comunidad sustituyen funciones de las primeras.

Las del 24 de diciembre van después. `202612240002_write_limits` permite cambiar los límites por minuto. `202612240001_looks_and_folders` añade el aspecto y lo fijado en la ficha del perfil y las carpetas de la biblioteca. Sin ella, `profile_card` rechaza `pins` y `cosmetics`, y las carpetas se quedan en la cola del dispositivo.

`202612240003_care` añade la edad, las marcas, las categorías de las denuncias y el escudo de los roles. Las correcciones de fecha esperan en `nhur_private.ages` y las resuelve quien administra la base:

```sql
select user_id, birth_date, correction_date from nhur_private.ages where correction_date is not null;
select nhur_private.review_age('<cuenta>', true);
```

`202612240004_indexes` añade los índices que usa la baja de una cuenta. `202612240005_groups` guarda los grupos privados. `202612240006_governance` guarda normas con versiones, medidas y recursos, filtros, votaciones y propiedad. `202612240007_moves_and_archive` guarda las mudanzas de Canales y da la copia de la cuenta.

`202612240020_push` avisa con la app cerrada. Activa `pg_net` si el proyecto la ofrece, y sin ella no avisa a nadie y lo demás funciona igual. [Qué más hace falta](PUSH.md#encenderlo).

Desde `202612240006_governance` hay tareas que nadie pide: contar las votaciones terminadas, borrar los Entornos cuyo cierre ha vencido, olvidar lo que solo se guardaba para un recurso y olvidar los aparatos que ya no tienen la app. Las hace la primera copia que se pide pasados diez minutos. Para que no dependan de que entre alguien, se pueden programar con `pg_cron`:

```sql
select cron.schedule('nhur-chores', '*/10 * * * *', 'select nhur_private.do_chores()');
```

## Datos de desarrollo

[seed-development.sql](../supabase/seed-development.sql) crea tres Entornos y seis Canales para un proyecto aislado de desarrollo. No crea usuarios, mensajes, contadores ni membresías ficticias. Aplicarlo es opcional y nunca forma parte automática del arranque de una cuenta real.

Una cuenta puede crear su primer Entorno desde el catálogo. Los datos de ejemplo son opcionales.

## Auth y variables

1. Copiar [apps/expo/.env.example](../apps/expo/.env.example) a apps/expo/.env.
2. Rellenar EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY con la URL y clave pública del proyecto. Jamás usar service-role.
3. Activar Email, configurar confirmación, recuperación y entrega de correo en Supabase.
4. Autorizar la URL web real de /auth-callback y sus variantes con intent=recovery y con intent=welcome, que lleva a la bienvenida después de confirmar el correo o entrar con un proveedor. Sin permitirla, el enlace cae en la dirección principal del proyecto. En desarrollo usar el origen exacto que sirve la aplicación. El código deriva el origen; no hay un dominio productivo de ejemplo incorporado.
5. En builds nativas, permitir nhur://auth-callback, nhur://auth-callback?intent=recovery y nhur://auth-callback?intent=welcome. OAuth nativo necesita una build con el esquema configurado; no se certifica con Expo Go.
6. Si se configura Google, Apple o Facebook, añadir sus nombres separados por comas en EXPO_PUBLIC_AUTH_PROVIDERS. El secreto del proveedor va en Supabase, nunca en EXPO_PUBLIC*.
7. Reiniciar Expo. Abrir el enlace PKCE de confirmación/recuperación desde el mismo navegador o dispositivo donde se solicitó; el verificador está ligado a ese almacenamiento.

El SMTP integrado de Supabase solo admite destinatarios autorizados de la organización. Hace falta SMTP propio antes de probar el alta y la recuperación con participantes externos. Para Google, registrar en Google Cloud el callback de Supabase, guardar el secreto en el proveedor de Supabase Auth y comprobar el regreso al cliente con una cuenta autorizada antes de activar `google` en Expo.

En web, la sesión persiste en el origen. En nativo se usa SecureStore. La UI no almacena contraseñas y el cierre de sesión usa scope local. Compras y biometría no están activadas.

## Verificación antes de conectar personas reales

npm run test:backend ejecuta las migraciones reales en PostgreSQL embebido (PGlite), con un sustituto mínimo de auth.users/auth.uid y los roles anon/authenticated. Prueba acceso directo denegado, visibilidad privada, pertenencia, autor, Canal, ID reutilizado, entrega duplicada, revocación, reportes y bloqueo. También cubre el historial, los avisos en vivo, los archivos y los permisos de comunidad.

El entorno de integración local también arranca PostgreSQL, Supabase Auth y PostgREST con puertos de bucle local. Verifica sesiones reales, invitaciones, mensajes, moderación, límites por cuenta y baja. Puede servir una exportación conectada con una base temporal. Los escenarios de SMTP, OAuth y dos dispositivos en una instalación alojada quedan pendientes. [Pruebas y arranque](../scripts/qa/README.md).

La CLI 3.4.0 reconoció las nueve migraciones y verificó la actualización desde siete a nueve sobre PostgreSQL temporal. En un proyecto alojado de pruebas se comprobó que el rol propietario puede bloquear filas de Auth y efectuar la baja, que las tablas privadas tienen RLS y que un visitante carece de permiso para ejecutar el snapshot. Dos cuentas desechables iniciaron sesión con contraseña, compartieron una Entrada estructurada, bloquearon y desbloquearon y verificaron el borrado. El ensayo usó altas confirmadas desde el panel. Quedan pendientes la entrega de correo, la asignación de un operador y la autenticación y baja con Google.

## Peticiones, cuotas y latencia

La app hace una sola sincronización en vuelo por cuenta y agrupa disparos concurrentes. Fuera de un chat visible, una cuenta sin operaciones pendientes consulta cada dos minutos. Un chat visible conserva el refresco de 30 segundos, salvo que el tiempo real esté conectado: entonces también espera dos minutos, y enviar, reaccionar, editar, borrar o fijar solo manda la cola, porque el resultado vuelve por su canal. En una prueba local con la copia llena, 200 Entradas y 500 mensajes en 509 KB sin comprimir, cinco envíos descargaban cinco copias y ahora ninguna. La app en segundo plano, la pestaña oculta y el dispositivo sin conexión dejan de programar el refresco. Volver al primer plano o recuperar la conexión desencadena una sincronización. La cola conserva su reintento independiente. En Chromium se verificaron cinco refrescos periódicos en diez minutos visibles fuera de chat frente a veinte con el intervalo anterior, y cero refrescos en diez minutos con la pestaña oculta.

Medición desde el equipo de desarrollo hacia un proyecto alojado de pruebas con HTTPS persistente, gzip y una cuenta de prueba. Se midió desde el envío hasta completar el cuerpo, con 12 solicitudes secuenciales por caso. El inicio con contraseña tardó 390 ms y el primer snapshot vacío tardó 267 ms. Se retiraron las Entradas y la cuenta del ensayo.

| Datos visibles | Mediana | p95 | Cuerpo gzip | JSON |
| --- | ---: | ---: | ---: | ---: |
| Cuenta vacía | 77 ms | 121 ms | 226 B | 328 B |
| Ocho Entradas de unos 1.600 caracteres | 76 ms | 91 ms | 4.278 B | 17.319 B |

Con el segundo cuerpo como referencia, 1.000 cuentas con 30 minutos visibles al día fuera del chat generarían unos 1,93 GB de cuerpos de snapshot al mes. El intervalo anterior supondría unos 7,70 GB para ese mismo recorrido. Es una estimación con el tamaño medido. La facturación real agrega proyectos y endpoints, y el volumen cambia con Entradas, chats, archivos y autenticación. Antes de ampliar el piloto medir percentiles y egress con el volumen esperado y con red móvil. [Cuotas y medición de egress de Supabase](https://supabase.com/docs/guides/platform/manage-your-usage/egress).

Fuentes: [funciones de Supabase](https://supabase.com/docs/guides/database/functions), [migraciones](https://supabase.com/docs/guides/deployment/database-migrations), [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow), [contraseñas](https://supabase.com/docs/guides/auth/passwords), [redirects](https://supabase.com/docs/guides/auth/redirect-urls), [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) y [Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google).
