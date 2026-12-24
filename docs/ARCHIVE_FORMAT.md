# Formato de las copias: `nhur-archive/1`

Una copia de Nhur es un `.zip` normal. Se puede leer sin Nhur y cualquier programa puede usar sus datos. Este documento basta para escribir un lector. Los tipos están en `packages/domain/src/portability/types.ts`.

## Qué hay dentro

```text
LEEME.txt                        Qué es y cómo abrirlo
para-leer/index.html             Índice para leer en un navegador, sin conexión
para-leer/{entradas,wiki,mascaras,borradores,conversaciones}/*.html
datos/manifiesto.json            De qué es la copia, cuándo se hizo y cuánto trae
datos/<lista>/0001.json          Los datos, en ficheros de hasta 500 filas
archivos/<identificador>.<ext>   Imágenes, audios y documentos
```

Los ficheros de `datos/` son JSON en UTF-8. Cada uno es una lista, y una lista larga sigue en `0002.json`, `0003.json`… en el mismo orden. Un campo sin valor se omite. Las rutas usan solo `a-z`, `0-9`, `.`, `_`, `-` y `/`. El zip usa Deflate o ninguna compresión, sin contraseña y sin zip64.

## Manifiesto

| Campo | Contenido |
| --- | --- |
| `format` | `nhur-archive/1` |
| `createdAt` | Instante ISO 8601 |
| `target` | `account`, `space`, `channel`, `chat`, `entry`, `wiki` o `mask` |
| `title` | Nombre de lo que se ha copiado |
| `madeBy` | `{ id, name }` de quien hizo la copia. Es el único identificador de cuenta que sale |
| `options` | Lo que se eligió: `scope`, `media`, `names`, `dates`, `reactions`, `masks`, `drafts`, `from`, `until` |
| `counts` | Filas de cada lista, y `conversations`, `messages` y `files` |
| `files` | Por identificador: `{ path, mime, size }` |
| `leftOut` | Frases con lo que no está en la copia |

## Personas

`me` es quien hizo la copia. Los demás son `p1`, `p2`… y la misma persona tiene siempre la misma clave dentro de una copia, no entre dos distintas. `datos/personas/` da el nombre de cada clave. Con `names: "initials"`, los nombres son iniciales; dos personas con las mismas llevan un número. En lo que tiene autoría, `by` es la clave y `author` el nombre que usaba allí.

## Listas

| Carpeta | Filas |
| --- | --- |
| `cuenta` | Una: perfil, Entornos, guardadas y Biblioteca. Solo en la copia de una cuenta |
| `entornos` | Datos, normas, aspecto y roles sin sus miembros. `whole` dice si es el Entorno entero |
| `grupos`, `canales` | Orden y ajustes de los Canales |
| `miembros` | Nombre, títulos, roles y reputación. Solo si la hace quien lleva el Entorno |
| `entradas`, `comentarios` | `votes` trae los votos de cada opción, por bloque, sin decir de quién son |
| `wiki-categorias`, `wiki-paginas` | El mundo escrito |
| `mascaras` | Personajes con sus secciones |
| `borradores` | Los de quien hizo la copia |
| `conversaciones` | Canales, chats y grupos: nombre, número de mensajes y `folder`. `mine` marca un Canal del que solo van los mensajes de quien hizo la copia |
| `mensajes/<folder>` | Mensajes de esa conversación, del más antiguo al más reciente |
| `personas` | `{ id, name }` |

En una conversación, `complete: false` indica que falta la parte más antigua. `roleplay` indica que se lee mejor como relato.

### Mensajes

`text` es siempre legible. `kind` es `text`, `action`, `narration`, `ooc`, `roll` o `system`. `mask` es el personaje que habla. `file` describe un adjunto. `reactions` cuenta cada emoji. `body` solo aparece si el mensaje llevaba bloques, con el formato interno de Nhur.

### Textos con bloques

El `body` de una Entrada o de una página es texto simple, o un documento que empieza por `[nhur:document:v1]` y un salto de línea, seguido de una lista JSON de bloques `{ id, type, props, children }`. Un lector que no conozca un tipo puede mostrar sus `children`.

### Imágenes y archivos

Una referencia es `media:<identificador>` o `local:<identificador>`; las dos se buscan en `files` por el identificador, en minúsculas. Si no está, el archivo no viajó. `asset:<nombre>` es un dibujo incluido en Nhur, y una dirección `https://` es una imagen de otra web, que la copia no descarga.

## Lo que nunca sale

- Lo que quien hace la copia no puede leer, también por su edad.
- Mensajes directos entre otras personas, denuncias, medidas y notas de moderación, edades y códigos de invitación.
- Mensajes borrados, mensajes de otros que caducan o se ven una vez, y contenido de pago sin abrir.
- Los identificadores de cuenta de los demás.

## Páginas para leer

Todo lo escrito por una persona va escapado. Los mensajes y las imágenes con aviso van plegados, con su motivo. Cada página prohíbe con su política de contenido cualquier dirección de fuera de la carpeta, y el único script admitido es el buscador, fijado por su huella. Un archivo que un navegador pudiera ejecutar se guarda con la extensión `.bin`.

## Al abrir una copia

Quien lea una copia debe tratarla como un fichero desconocido. Nhur rechaza, antes de abrir nada:

- más de 1 GB comprimido, 2 GB abierto o 20.000 ficheros;
- un JSON de más de 32 MB, un archivo de más de 10 MB o una compresión imposible;
- rutas fuera de las carpetas del formato, repetidas, enlaces y contraseñas;
- una versión que no conoce.

Después comprueba el CRC de cada fichero y cada campo: tipo, longitud y valores admitidos. Una fila que no cumple se descarta y se cuenta. Al importar, las Entradas entran como borradores de quien importa, con su autoría citada, y los mensajes no se vuelven a publicar.

## Cambios de versión

Añadir un campo opcional o una carpeta no cambia la versión, y un lector ignora lo que no conoce. Cambiar el significado de un campo o quitarlo exige `nhur-archive/2`.
