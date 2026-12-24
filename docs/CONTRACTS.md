# Contrato entre cliente y servidor

Fuente de los tipos: `packages/domain/src/social/model.ts`, `features.ts` y `theme-spec.ts`. El servidor devuelve y recibe exactamente esas formas en JSON, con los mismos nombres en `camelCase`. Los campos opcionales sin valor se omiten.

## Escritura

`public.nhur_apply_operation(operation_id uuid, operation jsonb)`. `operation` es un `SocialMutation`. El identificador hace que un reintento no se aplique dos veces.

`direct_message` admite `kind`, `roll`, `replyTo`, `mentions` y `bubble`, igual que un mensaje de Canal. Su texto llega a 4.000 caracteres y puede ser un sticker o un archivo registrado para esa conversación. `role_assign` acepta también `admin` y `moderator` como `roleId`. `nhur_review_entry(entry_key uuid, approve boolean)` publica u oculta una Entrada en espera y no pasa por la cola.

`bubble` es el `id` de la burbuja de la tienda que llevaba puesta quien escribe, y la ven los demás. El servidor comprueba su forma, no que la cuenta la tenga, porque las compras siguen en el dispositivo.

El cliente no encola lo que el servidor no guarda: plantillas, contenido con LX, mensajes temporales e imágenes `local:` en la portada o el cuerpo.

Las operaciones de `FeatureMutation` se resuelven con una función por tipo, `nhur_private.op_<type>(account uuid, operation jsonb) returns void`. El despachador comprueba la sesión, el recibo y los límites, y solo llama a funciones de una lista cerrada (`nhur_private.operation_kinds`). Los tipos anteriores siguen en la función que ya existía.

### Entradas publicadas

| Operación | Quién | Efecto |
| --- | --- | --- |
| `entry_edit` `{ entryId, revision, patch, at }` | Autoría o colaboración con rol `editor` | Cambia los campos de `patch` y suma una revisión. Si `revision` no es la vigente falla con `NH409`. `audience`, `channelId` y `collaborators` son de la autoría; el Entorno no cambia. En un Entorno con revisión previa vuelve a `pending`. Una pregunta con votos no puede cambiar. |
| `entry_remove` `{ entryId, reason, at }` | Autoría, o `delete_entries` con más rango | La autoría la borra con sus comentarios y votos. El equipo la retira con motivo: queda oculta con `moderation.kind = "delete"`. |
| `entry_moderate` `{ entryId, action, reason, expiresAt, at }` | `hide_entries` con más rango | `hide` exige motivo y admite caducidad; resuelve las denuncias abiertas. `restore` la devuelve. Lo retirado solo lo restaura quien tiene `delete_entries`. |

`entryEdit(state, draft, at)` del dominio prepara `entry_edit` con lo que ha cambiado en un borrador. `entry` y `entry_edit` admiten hasta 12 `collaborators`; se omiten las cuentas que ya no están en el Entorno o, en Global, sin relación con la autoría. Una Entrada oculta la ven su autor, con el motivo y sin saber quién decidió, y quien tiene `hide_entries` o `review_entries`.

### Ficha y carpetas

`profile_card` sustituye la ficha entera y admite, además de lo anterior, `pins` (hasta 12, sin repetir) y `cosmetics` (`name`, `frame`, `aura`, `bubble`). Las claves y los valores son los de `ProfilePin` y `Cosmetics`; una imagen `local:` se rechaza y toda la ficha ocupa como mucho 12.000 caracteres. El servidor no comprueba el plan ni las compras. La ficha viaja en `card` dentro de cada `spaceProfiles`, para quien puede ver ese perfil, y un cambio se anuncia en los 40 Entornos más recientes de la cuenta.

| Operación | Quién | Efecto |
| --- | --- | --- |
| `entry_folder_save` `{ folder }` | Su dueño | Crea o cambia una carpeta. Admite 500 elementos, 200 carpetas por cuenta, 5.000 elementos entre todas y ocho niveles. Cada cosa está en una carpeta como mucho: guardarla aquí la saca de donde estuviera. |
| `entry_folder_remove` `{ folderId }` | Su dueño | Quita solo la carpeta. Lo que tenía pasa a la que la contenía. |

`entryFolders` llega en `nhur_features` y solo la recibe su dueño. El `id` de un borrador, una plantilla o un archivo puede existir solo en otro dispositivo, y el servidor no lo comprueba.

### Edad y marcas

`rating` (`ContentRating`) lo admiten `message`, `direct_message`, `entry`, `entry_edit`, `mask_save`, `wiki_page_save`, `channel_update` y `presentation` en `space_update`. `{ age: 0, reasons: [] }` es lo mismo que no llevar marca, y así se quita. Quien envía `team` no lo consigue: lo pone el servidor.

| Operación | Quién | Efecto |
| --- | --- | --- |
| `age_declare` `{ birthDate, at }` | La cuenta, una vez | Guarda la fecha. Con menos de 14 años guarda solo la negativa, y desde ahí se rechaza todo menos `age_correct`, `block`, `unblock`, `space_leave` y `care_report`. |
| `age_correct` `{ birthDate, at }` | La cuenta | Deja una corrección en espera, una como mucho. La resuelve quien lleva la instalación con `nhur_private.review_age(cuenta, aceptar)`. |
| `age_prove` | Nadie | El servidor no la conoce y la rechaza. Las columnas `proof_*` de `nhur_private.ages` las escribe la respuesta de un verificador. |
| `content_rate` `{ target: { kind, id }, rating, at }` | Autoría, o el equipo con más rango: `hide_entries`, `review_entries`, `hide_profiles` o `delete_messages` según `kind` | `null` la quita. La del equipo lleva `team`; la autoría puede hacerla más estricta y no más suave, tampoco al volver a guardar. |
| `care_report` `{ report }` | Quien puede verlo y no es su autoría | Denuncia una página de la wiki o un Entorno. |

La edad cuenta con el reloj del servidor. `age` llega en `nhur_snapshot` y solo a su cuenta. Un Entorno, un Canal, una Entrada, una página o una Máscara que no son para esa edad no llegan, y sus temas en directo tampoco se abren. De un mensaje llegan el sitio, la autoría y la marca, con `body` vacío. Las citas de un mensaje con marca dicen `Mensaje tapado`. Lo que lleva una edad se anuncia con `refresh`, sin su contenido.

De una cuenta menor, `direct_policy` rechaza `shared`, nadie puede publicar su presencia en un Entorno. El muro global de cualquiera lo lee y lo escribe solo quien comparte Entorno con esa persona: una respuesta distinta para las cuentas menores las señalaría.

### Denuncias

`message_report` (`{ id, messageId, reason, category, at }`) y `member_report` (`{ id, userId, spaceId, reason, category, at }`). El servidor deduce la persona, el Entorno y el texto del mensaje. Repetir una denuncia abierta no crea otra, salvo que cambie `category` (`ReportCategory`, opcional). `report` la admite también. `report_resolve` (`{ reportId, outcome, note, at }`) registra la decisión, `acted` o `dismissed`; la primera es la que vale y `acted` cierra todas las del mismo mensaje.

Las recibe en `memberReports` quien tiene `delete_messages` o `ban_members` y más rango que la persona denunciada, sin el nombre de quien denuncia. Las de Global, las de mensajes directos y las que afectan al propietario van a `report_operators`, que reciben además las de `minor_risk`, `self_harm`, `threat` e `illegal` de cualquier Entorno. La de una página de la wiki llega a quien tiene `review_entries`, y la de un Entorno, solo a los operadores; en las dos, `excerpt` dice qué es. `careReports` trae a cada cuenta las que ha enviado ella. El texto denunciado se conserva aunque se borre el mensaje y se elimina al resolver.

Las denuncias de Entradas se leen con `nhur_report_queue(space_key)` y se deciden con `nhur_review_report`. Las ve quien tiene `hide_entries` y más rango que la autoría. Nadie decide sobre sus propias Entradas; las del propietario llegan a `report_operators`.

### Grupos privados

Un grupo es un Canal sin Entorno: se escribe con `message` y `channelId` igual al id del grupo, y el resto (reacciones, edición, archivos, historial, `typing:<id>`) funciona como en un Canal. No admite Máscaras.

| Operación | Quién | Efecto |
| --- | --- | --- |
| `group_save` `{ group: { id, name, memberIds } }` | Quien lo lleva | Lo crea, con dos personas más como mínimo y 30 en total, o cambia el nombre y las personas. Solo entra a quien ya podría escribir por directo. |
| `group_leave` `{ groupId }` | Quien participa | Lo dicho se queda. Lo lleva siempre la persona que más tiempo hace que está, y sin nadie se borra. |

Llegan en `conversations` de `nhur_features`, y sus mensajes, por `user:<userId>` con el evento `direct`. Quien comparte un grupo aparece en `directContacts` con su nombre, aunque `canSend` sea falso.

### Gobierno de un Entorno

Cada operación dice en `packages/domain/src/governance/types.ts` quién puede hacerla y qué comprueba el servidor. Además:

- `measureCases` llega entera al equipo. A la persona afectada, sin `actorId`, `before`, `reportId` ni `deciderId`. El mensaje retirado no se envía a nadie: el servidor lo guarda 30 días, o hasta que se conteste el recurso, por si hay que devolverlo.
- `heldMessages` le llega a su autoría con `reasons` vacío, y solo si está retenido. Uno señalado con `flag` está publicado y no se le dice.
- `proposals` se anuncia en `space:<spaceId>` con el recuento. La papeleta de cada persona la recibe solo ella.
- Lo que es del equipo no pasa por el tema del Entorno: se anuncia a cada persona con `refresh`.
- `charter_save` y `charter_accept` fallan con `NH409` si hay otra versión. Unas normas cambiadas con `space_update` cuentan como una versión más.
- Mientras un Entorno cierra, nadie escribe ni entra. `space_leave` y borrar lo propio siguen funcionando.
- `nhur_delete_account` falla con `NH412` si un Entorno de la cuenta no tiene heredero ni cierre. El cierre manda sobre la herencia.

### Mudanzas

`channel_forward` pide `delete_channels` en el Entorno de origen. En el de destino hace falta `manage_channels`, o `manage_space` si el Canal pasa a ser el Entorno entero, y también `manage_invites` para enviar `invited`: pertenecer a un Entorno privado no basta para meter gente en él. Un Canal archivado que se ha mudado sigue en `channels` para quien lo leía, sin sus mensajes. En `channelForwards`, cada cuenta ve en `invited` solo su propia invitación; quien lo mudó, todas.

## Lectura

| Función | Devuelve |
| --- | --- |
| `nhur_snapshot()` | Lo que ya devolvía, con los campos nuevos de cada fila: mensajes (`kind`, `mask`, `replyTo`, `roll`, `mentions`, `bubble`, `reactions`, `editedAt`, `deletedAt`, y `deletedBy: "team"` si lo retiró el equipo), Entornos (`presentation`, `memberCount`, `moderators`, `admins`), Canales (`ChannelExtras`), Entradas (`format`, `cover`, `coverStyle`, `likeCount`, `commentCount`, `revision`, `editedAt`, `collaborators`, `reviewStatus`, `moderation`) y `profile.card`. |
| `nhur_features()` | `FeatureCollections`, `moderationActions`, `memberReports` y `likes` (Entradas que le gustan a la cuenta), filtrado por pertenencia, permisos y bloqueos. |
| `nhur_channel_history(channel_key text, before_at timestamptz, before_id uuid, page_size int)` | `{ messages, hasOlder }`, de más antiguo a más reciente. Sin cursor devuelve la última página. También acepta `dm:<userId>`. |
| `nhur_account_archive(section text, after_id text, page_size int)` | `{ rows, next }`, hasta 200 filas de `entries`, `comments`, `masks`, `wikiPages`, `conversations`, `messages` o `media`, solo de la cuenta. Los directos y grupos vienen enteros, con la otra parte; de los Canales, los mensajes propios. `conversations` usa la forma de `SocialConversation` también para los directos. Cada sección se puede empezar tres veces por hora; después falla con `PT429`. |
| `nhur_space_members(space_key text, after_id uuid, page_size int)` | `{ members: SpaceProfile[], hasMore }`, por orden de cuenta. Cada perfil trae `followerCount`. |

## Tiempo real

Supabase Realtime, canales privados con autorización por pertenencia en `realtime.messages`.

| Canal | Uso |
| --- | --- |
| `channel:<channelId>` | Eventos `message` (`{ message }`), `message_patch` (`{ id, patch }`), `feature` y `refresh`, que pide de nuevo la última página del historial. |
| `space:<spaceId>` | Presencia, evento `feature` (`{ upsert: Partial<FeatureCollections>, remove: Record<string, string[]> }`) y `refresh`. |
| `user:<userId>` | Eventos `direct` (`{ message }`), `feature` y `refresh`, que pide la copia completa. |
| `typing:<channelId>` y `typing:dm:<menor>:<mayor>` | Evento `typing` (`{ userId, name }`), el único que emite el cliente. |

`remove` nombra las filas por su `id`, salvo los fijados (`messageId`), los perfiles (`spaceId:userId`) y los votos (`entryId:blockId:userId`).

El cliente aplica los eventos sobre el almacén local. Tras una desconexión pide de nuevo lo que falta.

## Avisos con la app cerrada

No pasan por la cola: son de cada aparato. [Reglas y puesta en marcha](PUSH.md).

| Función | Efecto |
| --- | --- |
| `nhur_push_register(device jsonb)` | `{ token, platform, timeZone, muted }`. `token` es el identificador de Expo, `platform` es `android` o `ios`, `timeZone` una zona IANA y `muted` hasta 250 conversaciones: el id de un Canal o de un grupo, o `dm:<userId>`. Vale para la sesión que lo llama. Repetirla lo actualiza, y otra cuenta en el mismo aparato se lo queda. Diez aparatos por cuenta. |
| `nhur_push_discard(device_token text)` | Deja de avisar en ese aparato, si es de la cuenta. |

Cada aviso lleva en `data` un `PushTarget`: `{ to: "chat", id, message? }`, `{ to: "entry", id, comment }`, `{ to: "wiki", id }`, `{ to: "wall", id, space? }` o `{ to: "measure", id }`. La app lo lee con `pushTarget` y no abre nada que no conozca.

## Archivos

Contenedor privado `media`. La ruta es `<userId>/<mediaId>`. Referencia en los datos: `media:<mediaId>`. La lectura usa enlaces firmados de corta duración si la cuenta puede ver el Entorno, el Canal o la conversación donde se registró el archivo. Sin lugar es Global y lo lee cualquier cuenta que no esté bloqueada. En un mensaje, el `id` de `encodeMedia` es el `mediaId`. El servidor rechaza `local:`.

`publishPictures(valor, { ownerId, place, onProgress })` sube las imágenes `local:` de cualquier dato y devuelve una copia con `media:`. `entryMediaPlace(entrada)` da el lugar que corresponde a sus lectores. Repetir el registro de un archivo propio actualiza su lugar.

En un audio, `encodeMedia` admite `wave`: entre 10 y 60 cifras con el volumen de cada tramo.
