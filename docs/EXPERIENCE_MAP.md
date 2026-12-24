# Mapa de la app

Dónde vive cada cosa en Nhur, cómo se llega y qué crea cada botón. Si una pantalla contradice este documento, se corrige la pantalla. Decidido el 24 de diciembre de 2026.

> La navegación nueva está decidida y sin construir: [una para todas las pantallas](decisions/0005-adaptive-navigation.md). Hasta que esté en la app, esto describe lo que hay.

## La idea en tres frases

**Global es la plaza:** lo que publica la gente. **Cada Entorno es una casa** y los Canales son sus habitaciones. **Los Chats son tus mensajes privados.**

De ahí sale la única regla que manda sobre las demás: **cada cosa vive en un solo sitio**. Puede asomarse en otro (un aviso, una tarjeta en Global), pero al tocarla te lleva a su casa.

## Dónde estás

Hay tres alturas y se distinguen sin leer nada.

| Altura | Barra de abajo | Colores | Arriba a la izquierda |
| --- | --- | --- | --- |
| Fuera | Global · Entornos · **+** · Chats · Perfil | Los tuyos | Tu cara: abre tu panel |
| Dentro de un Entorno | Inicio · Canales · **+** · Wiki · Miembros | Los de la comunidad | Volver, y el nombre del Entorno: abre «Ir a» |
| En una conversación | El compositor | Los del Canal o los tuyos | Volver, y con quién o dónde hablas |

- La barra de fuera y la de dentro nunca se mezclan. El botón Inicio de un Entorno lleva **su icono**, para saber en qué casa estás.
- El nombre del Entorno es un botón: abre **Ir a**, con Global, tus Chats y tus otros Entornos. Es la salida, a la vista, desde cualquier pantalla de dentro.
- Buscar y Avisos están siempre arriba a la derecha en las cuatro pestañas de fuera. Dentro de un Entorno, Buscar busca allí primero.

## Dónde vive cada cosa

| Cosa | Su casa | Quién la ve | Dónde se asoma |
| --- | --- | --- | --- |
| **Entrada** | Tu perfil, o el Entorno donde la publicas | Quien pueda ver ese sitio | Global |
| **Canal** | Un Entorno | Sus miembros | La lista de Entornos, si hay algo nuevo |
| **Chat** (una persona o un grupo) | Chats | Solo quien está invitado | Avisos |
| **Página de wiki** | Un Entorno | Quien pueda ver ese sitio | Enlaces |
| **Máscara** | Un Entorno: es un personaje de ese mundo | Quien pueda ver ese sitio | Tu perfil y los Canales de rol donde hablas con ella |
| **Rol, nivel y reputación** | Un Entorno | Sus miembros | Tu perfil |
| **Borradores, plantillas, archivos y packs** | Tu Biblioteca | Solo tú | El editor y el compositor |
| **Tu nombre, tu aspecto y tu muro** | Tu perfil | Según tu privacidad | Toda la app |

Para distinguir lo parecido:

- **Canal o chat.** Si lo lee quien entra en el Entorno, es un Canal. Si solo lo lee quien tú invitas, es un chat. Un Canal con candado sigue siendo un Canal: lo lleva el equipo del Entorno.
- **Mensaje, Entrada o wiki.** Lo que pasa es un mensaje. Lo que publicas es una Entrada. Lo que se consulta es una página de wiki.
- **Perfil o Máscara.** Tu perfil eres tú, y en cada Entorno puede tener otro nombre y otra cara. Una Máscara es un personaje: se elige en el compositor, al ir a hablar.

## Qué crea el +

**El + crea donde estás, y lo dice en el título.** Ofrece solo lo que puede vivir ahí. Lo propio de la sección en la que estás va primero y destacado; el resto conserva siempre el mismo orden.

| Dónde estás | Título | Primero | Después |
| --- | --- | --- | --- |
| Global, Perfil | Crear | Entrada | Mensaje · Grupo · Entorno |
| Entornos | Crear | Entorno | Entrada · Mensaje · Grupo |
| Chats | Crear | Mensaje | Grupo · Entrada · Entorno |
| Inicio de un Entorno | Crear en *Entorno* | Entrada | Página de wiki · Máscara · Canal · Invitar |
| Canales | Crear en *Entorno* | Canal, si puedes; si no, Entrada | El resto |
| Wiki | Crear en *Entorno* | Página de wiki | El resto |
| Wiki · Máscaras | Crear en *Entorno* | Máscara | El resto |
| Miembros | Crear en *Entorno* | Invitar, si puedes | El resto |

- Lo que no puedes hacer no sale. Canal e Invitar piden permiso; Máscara sale si el Entorno tiene Canales donde usarla.
- **Fuera de un Entorno no se ofrece crear una Máscara**, porque no tendría dónde vivir. Desde tu galería sí, y lo primero que pregunta es en qué Entorno.
- El formato de una Entrada (escrito, galería, pregunta…) se elige en el editor, no en este menú.
- En móvil se crea con el +. En PC, además, cada lista tiene su botón.

### Una Máscara, de principio a fin

1. Entras en un Canal de rol y tocas tu cara en el compositor: **¿Quién habla?**
2. Eliges una Máscara de ese Entorno o creas otra ahí mismo. Al guardarla vuelves al Canal con ella puesta.
3. Las de todos están en Wiki · Máscaras. Las tuyas, juntas, en tu perfil.

## Qué significa cada marca

**Un número es para ti. Un punto es que hay vida.**

- **Chats** lleva número: todo lo que llega ahí es para ti.
- **Entornos** lleva número si te mencionan o te responden en un Canal, y punto si solo hay mensajes nuevos.
- **La campana** lleva número: reacciones, respuestas, invitaciones, moderación.
- Un sitio silenciado no enseña punto. Lo que te mencione a ti sigue contando.
- **Con la app cerrada** solo avisa que alguien te hable a ti, y al tocar el aviso llegas a su sitio. Un punto nunca sale de la app. [Qué avisa y qué no](PUSH.md).

## Qué hay en cada pestaña

- **Global.** Por dónde seguir (lo que te espera, en una fila) y el flujo de Entradas. No lista tus Entornos: están al lado, en su pestaña.
- **Entornos.** Los tuyos, con sus Canales con novedades a un toque, y Descubrir.
- **Chats.** Personas y grupos. Ningún Canal, salvo que lo metas tú en una carpeta.
- **Perfil.** Cómo te ven: destacado, Entradas, Máscaras, muro y comunidades.
- **Tu panel**, desde tu cara. Lo que es tuyo y nadie más ve: estado, recompensas, Biblioteca, guardadas, tus Máscaras, Tienda, Glow, luz y Ajustes.

Dentro de un Entorno:

- **Inicio.** Seguir por el último Canal, lo pendiente y la portada; y las Entradas, en su pestaña.
- **Canales.** Hablar: texto, rol y voz.
- **Wiki.** El mundo: sus páginas y sus Máscaras.
- **Miembros.** La gente y sus roles.
- Lo demás (estudio, moderación, normas, compartir, salir) está en el menú de arriba.

En PC, el carril sustituye a la barra de fuera y el panel del Entorno a la de dentro. El orden y los nombres no cambian.

## La primera vez

Nada de tutoriales. Tres ayudas que desaparecen solas:

1. Al terminar el registro se entra por la pestaña Entornos, con los elegidos y sus Canales.
2. Una tarjeta con las tres frases del principio. Se cierra y no vuelve; queda en Ajustes, en Ayuda.
3. Cada sección vacía dice en una frase para qué sirve y tiene un solo botón.

## Palabras

Global, Entorno, Canal, Entrada, Máscara, Wiki y Chat. «Chat» nunca nombra un Canal, ni «sala», ni «grupo» nombra un Entorno. «Conversación» sirve para los dos cuando da igual cuál.

## Cómo se comprueba

Alguien que abre Nhur por primera vez tiene que hacer esto sin ayuda. Entre paréntesis, los toques desde Global.

1. Decir en qué Entorno está, mirando solo la barra de abajo (0).
2. Salir de un Entorno a otro (2 desde dentro).
3. Leer el Canal en el que hay algo nuevo (2).
4. Escribir a una persona (3).
5. Crear un personaje y hablar con él, partiendo de un Canal de rol (2, más escribir el nombre).
6. Encontrar los personajes de los demás en ese Entorno (2 desde dentro).
7. Publicar una Entrada en un Entorno concreto (2 desde dentro).
8. Encontrar Ajustes (2).
9. Explicar la diferencia entre un Canal y un chat después de haber visto las dos listas.

## Referencias

El punto de partida fue un estudio de documentación pública de [Amino](https://support.aminoapps.com/hc/es-419/articles/360010019893-Comenzando-tu-Amino), [Discord](https://support.discord.com/hc/en-us/articles/11074987197975-Community-Onboarding-FAQ) y [Reddit](https://support.reddithelp.com/hc/en-us/articles/360043043552-What-s-the-difference-between-r-all-r-popular-news-and-my-home-feed). De Amino queda que entrar en una comunidad es entrar en un mundo. De Discord, separar los mensajes privados de los Canales. No se ha copiado ningún recurso ni se ha usado ninguna API privada.
