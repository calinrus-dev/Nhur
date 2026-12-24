# Prueba del recorrido social en Chromium

Desde la raíz del monorepo, instala las dependencias con `npm ci`. El navegador requiere el módulo de desarrollo `playwright` y su Chromium compatible. Puedes usar una instalación externa mediante `NODE_PATH` y `PLAYWRIGHT_BROWSERS_PATH`.

```sh
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:4190 \
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_local_browser_test \
npm run export:web --workspace @nhur/expo -- --output-dir ../../artifacts/qa/web

node scripts/qa/browser.cjs
```

El segundo comando admite la carpeta de otra exportación de prueba como argumento. Escribe capturas y un resumen de las peticiones en `artifacts/qa/results`. Define `NHUR_QA_OUTPUT` para elegir otra carpeta.

Cada ejecución arranca dos servidores en la interfaz de bucle local, en los puertos 4190 y 4191, y una base PGlite en memoria. El navegador bloquea las peticiones a orígenes externos. El adaptador crea tres cuentas de prueba independientes, simula el acceso por contraseña y traduce las peticiones HTTP a las RPC del proyecto. Cada transacción actúa con el rol `authenticated`, el usuario y la sesión correspondientes. Se ejecutan todas las migraciones reales antes de abrir Chromium. Al terminar se cierran el navegador, los servidores y la base.

El recorrido comprueba la creación y pertenencia a un Entorno, la publicación y retirada de una Entrada, la cola de moderación, el canje de una invitación privada, el intercambio de mensajes directos entre dos miembros y la conservación del contenido de terceros al eliminar una cuenta. Las comprobaciones de correo, proveedores de identidad y PostgREST alojado requieren un entorno de integración aparte.

## Autenticación y PostgREST reales en local

La prueba de integración levanta un clúster PostgreSQL temporal, Supabase Auth y PostgREST en puertos dinámicos de `127.0.0.1`. Genera las contraseñas y el secreto JWT para esa ejecución y retira procesos y datos al finalizar. La confirmación automática del correo permite probar el acceso por contraseña sin enviar mensajes.

Necesitas Python 3.11 o superior, los ejecutables `initdb`, `pg_ctl`, `psql`, `gotrue` (o `auth`) y `postgrest` en `PATH`, y el directorio de migraciones SQL de la misma versión de Supabase Auth. Ejecuta desde la raíz de Nhur como usuario normal.

```bash
python3 scripts/qa/loopback.py --auth-migrations /ruta/a/migraciones-de-supabase-auth
```

Se verificó con PostgreSQL 18.7, Supabase Auth 2.198.0 y PostgREST 16.6. Dos cuentas se registran e inician sesión por HTTP. La prueba aplica todas las migraciones de Nhur y comprueba el acceso privado, los reintentos, las invitaciones, la mensajería de Canal y directa, el bloqueo, la revisión de reportes, la respuesta HTTP 429 y el borrado con sesión reciente. El despliegue alojado, la entrega de correo, los proveedores OAuth y los enlaces que abre el sistema operativo requieren validación en staging.

### Probar la web con dos cuentas en este ordenador

Exporta el cliente con el origen y la clave pública de esta pasarela local.

```bash
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:4186 \
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_nhur_loopback \
npm run export:web

python3 scripts/qa/loopback.py --auth-migrations /ruta/a/migraciones-de-supabase-auth --serve-web apps/expo/dist
```

Abre `http://127.0.0.1:4186` y registra una cuenta de prueba. Usa otro perfil de navegador o una ventana privada para la segunda cuenta. La base empieza vacía y cada sesión funciona hasta que cierres la prueba con Ctrl+C. El servidor de este ordenador sirve la web y reenvía `/auth/v1` y `/rest/v1` a las instancias locales de Auth y PostgREST. Cada arranque genera un secreto JWT nuevo. La clave pública del ejemplo identifica el acceso anónimo de este cliente local.

## Registro con GoTrue real

En una instancia **desechable** con alta por correo y confirmación automática habilitadas, expón la web, GoTrue y PostgREST en `http://127.0.0.1:4186` y ejecuta `node scripts/qa/registration.cjs`. La prueba crea una cuenta temporal en esa base, comprueba que el alta lleva a bienvenida, completa el perfil y cierra la sesión. Tras recargar la portada comprueba que vuelve a mostrarse el acceso y que la misma cuenta entra en Global. El navegador solo admite el origen local. La cuenta creada permanece en la instancia de prueba hasta que la restablezcas.
