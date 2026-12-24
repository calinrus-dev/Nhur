# Nhur

[English](README.md)

Nhur es una red social de código abierto para comunidades. Monta la tuya sobre lo que compartas con otra gente: un juego, un grupo de música, un idioma, una serie, el dibujo o esa afición que nadie tiene cerca. Cada comunidad tiene un **Entorno** con su aspecto, sus normas, sus roles, sus Canales, sus Entradas y su wiki, y puede llevarse una copia de sus cosas e irse.

Las herramientas se adaptan a cada una. Un grupo de estudio puede vivir en su wiki y su visita diaria, un club de dibujo en su galería y uno de rol en sus personajes, su narración y sus dados.

Funciona en Android, iOS y web con un mismo código en Expo y TypeScript.

> **Está en desarrollo. No hay versión pública ni servidor abierto.** Hoy puedes arrancar una demostración local. Para conectar a personas reales falta lo que se detalla más abajo.

![Inicio de un Entorno de pixel art, con sus Canales, su racha, su letra y su portada](docs/media/space-home.webp)

| Estudio de un Entorno | Global | Un Canal de rol |
| --- | --- | --- |
| ![Vista previa viva de un Entorno sobre una rejilla de temas](docs/media/space-studio.webp) | ![Portada de una historia, con quién la escribe](docs/media/global-feed.webp) | ![Personajes hablando en una posada, una tirada de dados y burbujas con su propia luz](docs/media/chat-mask.webp) |

[Por qué existe](docs/PHILOSOPHY.es.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Tu propia instancia](docs/SELF_HOSTING.md) · [Contribuir](CONTRIBUTING.md) · [Estado](PROGRESS.md)

## Pruébala en cinco minutos

Necesitas Git y Node 24.17 o una 24.x posterior. No hace falta cuenta, clave ni base de datos.

```bash
git clone https://github.com/calinrus-dev/Nhur.git
cd Nhur
npm ci
npm run web
```

Abre la dirección que muestra Expo, normalmente `http://localhost:8081`, y elige **Explorar Nhur**. La demostración trae Entornos, personas y conversaciones de ejemplo. Lo que hagas se queda en ese navegador. Si te pide un correo, tienes un `apps/expo/.env` configurado; elige **Mirar sin cuenta**.

Para empezar: entra en un Entorno, escribe una Entrada con bloques, cambia el aspecto de un Entorno o ponte una Máscara en un Canal de rol y tira los dados. En `/lab` están todos los componentes con temas en vivo.

## Qué funciona y qué no

| Área | Hoy | Todavía no |
| --- | --- | --- |
| Entornos | Estudio con 24 temas, puntos de partida para siete tipos de comunidad, inicio por secciones, niveles y roles con escudo | Invitar con enlace |
| Chat | Canales de texto, rol y voz, directos y grupos, Máscaras, narración, dados, reacciones, notas de voz y escritura larga | Llamadas entre personas; la sala de voz es una vista previa local |
| Entradas y wiki | Editor por bloques, biblioteca con carpetas, plantillas y packs que se comparten, comentarios, encuestas y wiki con revisión | Con cuenta conectada hay límites en las fotos y en los textos largos |
| Identidad | Perfil con muro, cosas fijadas y aspecto propio, otro perfil por Entorno y Máscaras con ficha | Comprobar la edad de verdad |
| Gobierno | Normas con versiones, medidas con motivo y recurso, registro, filtros, votaciones y traspaso de la propiedad | Quién atiende los recursos contra una propiedad |
| Cuidado | Edad mínima, contenido con aviso y denuncias urgentes con teléfonos de ayuda | La revisión legal |
| Tus datos | Copia de una cuenta, un Entorno, un Canal o un chat, para leer y como datos, y volver a traerla | Medir copias muy grandes en un teléfono modesto |
| Servidor | Operaciones en PostgreSQL que comprueban permisos, tiempo real y archivos privados. Con cuentas reales se completaron dos recorridos, de 27 y 13 pasos, en un proyecto alojado de pruebas | Un proyecto definitivo y pruebas de carga |
| Teléfonos | La CI exporta los paquetes de Android e iOS; versiones anteriores se probaron en un Android | Pruebas físicas en iOS, medir fotogramas y batería, encender los [avisos con la app cerrada](docs/PUSH.md), que están escritos y sin credenciales, y tiendas |
| Suscripciones | Glow, Glow Up y la moneda LX, simuladas en la demostración. Solo cambian el aspecto | Cualquier cobro real |

«Hoy» es lo que hace la demostración. Una cuenta conectada tiene lo mismo, salvo Glow y LX, que solo existen en la demostración. [La filosofía](docs/PHILOSOPHY.es.md) explica qué tiene que existir antes de abrir el registro.

## Cómo está hecha

| Ruta | Contenido |
| --- | --- |
| `apps/expo` | La app: rutas, pantallas, almacén local, sincronización y sesiones |
| `packages/domain` | Entidades, permisos y reglas en TypeScript puro, sin React |
| `packages/core` | `Result` y `Failure`, que usa todo lo demás |
| `packages/blocks` | Contenido de las Entradas: validación y serialización |
| `packages/ui` | Motor de temas y tokens |
| `supabase/migrations` | Esquema, reglas de acceso y funciones del servidor en SQL |

La app lee de una base local: SQLite en el teléfono e IndexedDB en la web. Cada cambio se guarda ahí junto a su envío pendiente, en una sola transacción, y después sale hacia el servidor. El servidor vuelve a comprobar los permisos y aplica cada operación una vez, aunque llegue dos. El lint rechaza un paquete compartido que importe algo de la app.

[Arquitectura](docs/ARCHITECTURE.md) · [Contrato entre cliente y servidor](docs/CONTRACTS.md) · [Por qué Expo](docs/decisions/0002-stay-on-expo.md)

## Ayudar

La [guía para contribuir](CONTRIBUTING.md), en inglés, te lleva a un primer cambio en unos diez minutos. Puedes escribir en español. Ahora ayuda mucho probar en teléfonos, revisar la accesibilidad, crear temas y contar qué echas en falta si has llevado una comunidad. Los fallos de seguridad van por [SECURITY.md](SECURITY.md), nunca en una incidencia pública.

## Licencia

Copyright © 2026 Calin Rus y quienes contribuyen.

El código es [AGPL-3.0-only](LICENSE). Si modificas Nhur y dejas que otras personas la usen por red, tienes que ofrecerles el código de tu versión. Los nombres Nhur, Glow y Glow Up, los logotipos y las ilustraciones quedan fuera; [TRADEMARKS.md](TRADEMARKS.md) explica qué hacer en un fork. En [Código abierto](docs/OPEN_SOURCE.md) está lo que es público y lo que se queda privado.
