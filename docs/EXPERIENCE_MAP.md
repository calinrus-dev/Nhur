# Mapa de la app

Dónde vive cada cosa en Nhur, cómo se llega y qué crea cada botón. Si una pantalla contradice este documento, se corrige la pantalla. Reescrito el 24 de diciembre de 2026 con la navegación de la [decisión 0005](decisions/0005-adaptive-navigation.md).

## La idea en tres frases

**Inicio junta lo que te espera y lo que publica la gente.** **Cada Entorno es una casa** y los Canales son sus habitaciones. **Los Chats son tus mensajes privados.**

De ahí sale la única regla que manda sobre las demás: **cada cosa vive en un solo sitio**. Puede asomarse en otro (un aviso, una tarjeta en Inicio), pero al tocarla te lleva a su casa.

## Los cinco destinos

Siempre los mismos y en este orden: **Inicio, Explorar, Chats, Avisos y Tú**. Tus Entornos van a su lado.

| Destino | Qué hay | Dirección |
| --- | --- | --- |
| **Inicio** | «Todo»: lo que te espera y lo último. Al lado, una página por cada Entorno tuyo | `/global` |
| **Explorar** | Buscar, entrar con un código, crear un Entorno, los públicos y de qué se habla | `/explore` |
| **Chats** | Personas y grupos. Ningún Canal, salvo que lo metas tú en una carpeta | `/chats` |
| **Avisos** | Respuestas, menciones, reacciones y lo del equipo | `/notifications` |
| **Tú** | Tu perfil y lo tuyo: estado, medidas, Biblioteca, guardadas, Máscaras, racha, Tienda, Glow, efectos y Ajustes | `/profile` |

«Todos», al final de la fila de Entornos, abre la lista completa con las novedades de cada uno (`/spaces`).

## Dentro y fuera

Fuera de un Entorno, la navegación está siempre a la vista. Dentro de un Entorno, o en una conversación, manda el sitio: ocupa la ventana con su color, su letra y su fondo, y lo demás se recoge.

| Ancho en puntos | Fuera | Dentro |
| --- | --- | --- |
| Menos de 600 | Barra abajo. En Inicio, la fila de Entornos y el botón de crear encima | En Inicio, la barra se guarda en el botón «Nhur». Una conversación ocupa toda la pantalla y se sale con Volver |
| De 600 a 839 | Menú a la izquierda | «Nhur» en el borde izquierdo y «Canales» o «Chats» en el derecho |
| De 840 a 1.199 | El mismo menú y, en Inicio, una columna con lo que te espera y tus chats | Igual, y se puede dejar fijo un panel |
| Desde 1.200 | El menú enseña los nombres | Igual, y caben los dos fijos |

- Recogido no es escondido: el botón dice qué hay dentro y cuánto te espera.
- Los paneles salen con su botón, arrastrando hacia dentro en tablet, acercando el ratón al borde o con Ctrl+B y Ctrl+J. Siempre siguen al dedo. Escape o Volver los cierra.
- La chincheta deja fijo un panel y se recuerda en ese aparato. Si no quedan 440 puntos para la pantalla, se recoge solo y vuelve cuando hay sitio.
- En el Inicio del móvil, deslizar de lado cambia de Entorno. La fila hace lo mismo con un toque.
- Al girar o cambiar de tamaño se conserva lo que estaba abierto.

## Un Entorno

Una portada, dos botones y cinco partes en una fila que se queda arriba al bajar.

| Parte | Qué hay |
| --- | --- |
| **Portada** | Seguir por el último Canal, la visita diaria y lo que el equipo haya puesto |
| **Canales** | Hablar: texto, rol y voz. Quien puede, los crea y los ordena aquí |
| **Entradas** | Lo que se ha publicado en él |
| **Wiki** | Sus páginas y, donde se usan, sus Máscaras |
| **Miembros** | La gente y sus roles |

- **Equipo** solo lo ve quien lleva el Entorno, con el número de casos por revisar: moderación, miembros y roles, invitar, Canales, estudio, copias, normas y actividad. Cada persona ve lo que puede hacer.
- **Más** tiene las normas, los roles, tu perfil aquí, compartir, guardar una copia, denunciar y salir.
- Un Entorno que no es tuyo se abre encima, con Volver y con Unirme. Al entrar pasa a estar en Inicio.

## Dónde vive cada cosa

| Cosa | Su casa | Quién la ve | Dónde se asoma |
| --- | --- | --- | --- |
| **Entrada** | Tu perfil, o el Entorno donde la publicas | Quien pueda ver ese sitio | Inicio |
| **Canal** | Un Entorno | Sus miembros | La fila de Entornos, si hay algo nuevo |
| **Chat** (una persona o un grupo) | Chats | Solo quien está invitado | Inicio y Avisos |
| **Página de wiki** | Un Entorno | Quien pueda ver ese sitio | Enlaces |
| **Máscara** | Un Entorno: es un personaje de ese mundo | Quien pueda ver ese sitio | Tu perfil y los Canales de rol donde hablas con ella |
| **Rol, nivel y reputación** | Un Entorno | Sus miembros | Tu perfil |
| **Caso por revisar** | Equipo de un Entorno | Quien puede resolverlo | Inicio |
| **Borradores, plantillas, archivos y packs** | Tu Biblioteca | Solo tú | El editor y el compositor |
| **Tu nombre, tu aspecto y tu muro** | Tú | Según tu privacidad | Toda la app |

Para distinguir lo parecido:

- **Canal o chat.** Si lo lee quien entra en el Entorno, es un Canal. Si solo lo lee quien tú invitas, es un chat. Un Canal con candado sigue siendo un Canal: lo lleva el equipo del Entorno.
- **Mensaje, Entrada o wiki.** Lo que pasa es un mensaje. Lo que publicas es una Entrada. Lo que se consulta es una página de wiki.
- **Perfil o Máscara.** Tu perfil eres tú, y en cada Entorno puede tener otro nombre y otra cara. Una Máscara es un personaje: se elige en el compositor, al ir a hablar.

## Qué crea el +

**El + crea donde estás, y lo dice en el título.** Ofrece solo lo que puede vivir ahí. Lo propio de la parte en la que estás va primero y destacado; el resto conserva siempre el mismo orden.

| Dónde estás | Título | Primero | Después |
| --- | --- | --- | --- |
| Inicio, Avisos, Tú | Crear | Entrada | Mensaje · Grupo · Entorno |
| Explorar, tus Entornos | Crear | Entorno | Entrada · Mensaje · Grupo |
| Chats | Crear | Mensaje | Grupo · Entrada · Entorno |
| Portada y Entradas de un Entorno | Crear en *Entorno* | Entrada | Página de wiki · Máscara · Canal · Invitar |
| Canales | Crear en *Entorno* | Canal, si puedes; si no, Entrada | El resto |
| Wiki | Crear en *Entorno* | Página de wiki, o Máscara si las estás viendo | El resto |
| Miembros | Crear en *Entorno* | Invitar, si puedes | El resto |

- En el móvil está en la fila de Entornos, y al lado de cada lista hay un botón para lo suyo. Desde 600 puntos está arriba en el menú.
- Lo que no puedes hacer no sale. Canal e Invitar piden permiso; Máscara sale si el Entorno tiene Canales donde usarla.
- **Fuera de un Entorno no se ofrece crear una Máscara**, porque no tendría dónde vivir. Desde tu galería sí, y lo primero que pregunta es en qué Entorno.
- El formato de una Entrada (escrito, galería, pregunta…) se elige en el editor, no en este menú.

### Una Máscara, de principio a fin

1. Entras en un Canal de rol y tocas tu cara en el compositor: **¿Quién habla?**
2. Eliges una Máscara de ese Entorno o creas otra ahí mismo. Al guardarla vuelves al Canal con ella puesta.
3. Las de todos están en Wiki, en Máscaras. Las tuyas, juntas, en Tú.

## Qué significa cada marca

**Un número es para ti. Un punto es que hay vida.**

- **Chats** y **Avisos** llevan número: todo lo que llega ahí es para ti.
- **Un Entorno** lleva número si te mencionan o te responden en un Canal, y punto si solo hay mensajes nuevos.
- **«Nhur»**, con el menú recogido, suma lo de Chats y Avisos.
- Un sitio silenciado no enseña punto. Lo que te mencione a ti sigue contando.
- **Con la app cerrada** solo avisa que alguien te hable a ti, y al tocar el aviso llegas a su sitio. Un punto nunca sale de la app. [Qué avisa y qué no](PUSH.md).

## Enlaces

Las direcciones de antes siguen llegando. `/space`, `/channels`, `/wiki` y `/space-members` llevan a esa parte del Entorno: en Inicio si es tuyo, y encima de lo que haya si no. `/spaces?view=discover` lleva a Explorar y `/chats?open=` abre la conversación. Las reglas están en `apps/expo/src/hooks/home-address.ts`, con su prueba.

## La primera vez

Nada de tutoriales. Al terminar el registro se entra en Inicio con los Entornos elegidos en la fila. Cada parte vacía dice en una frase para qué sirve y tiene un solo botón. Las tres frases del principio están en Ajustes, en Ayuda.

## Palabras

Inicio, Explorar, Entorno, Canal, Entrada, Máscara, Wiki, Chat, Avisos y Tú. «Chat» nunca nombra un Canal, ni «sala», ni «grupo» nombra un Entorno. «Conversación» sirve para los dos cuando da igual cuál. En inglés: Home, Explore, Space, Channel, Entry, Mask, Wiki, Chat, Notices y You.

## Cómo se comprueba

Alguien que abre Nhur por primera vez tiene que hacer esto sin ayuda. Entre paréntesis, los toques desde Inicio en un móvil.

1. Decir en qué Entorno está, mirando la pantalla (0).
2. Pasar de un Entorno a otro (un gesto, o 2).
3. Volver a Inicio desde dentro de un Entorno (2, o deslizar).
4. Leer el Canal en el que hay algo nuevo (2).
5. Escribir a una persona (3).
6. Crear un personaje y hablar con él, partiendo de un Canal de rol (2, más escribir el nombre).
7. Publicar una Entrada en un Entorno concreto (3).
8. Encontrar Ajustes (2).
9. Quien modera: llegar a lo que tiene por revisar (1).

El punto débil es el 3: lo recogido se usa menos. Hay que verlo con gente.

## Referencias

El punto de partida fue un estudio de documentación pública de [Amino](https://support.aminoapps.com/hc/es-419/articles/360010019893-Comenzando-tu-Amino), [Discord](https://support.discord.com/hc/en-us/articles/11074987197975-Community-Onboarding-FAQ) y [Reddit](https://support.reddithelp.com/hc/en-us/articles/360043043552-What-s-the-difference-between-r-all-r-popular-news-and-my-home-feed). De Amino queda que entrar en una comunidad es entrar en un mundo. De Discord, separar los mensajes privados de los Canales. No se ha copiado ningún recurso ni se ha usado ninguna API privada.
