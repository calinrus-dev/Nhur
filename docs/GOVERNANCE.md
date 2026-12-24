# Gobierno y moderación de un Entorno

Quién decide qué, qué se explica a cada persona y cómo se corrige un error. Las reglas están en `packages/domain/src/governance`, las pantallas en `apps/expo/src/features/governance` y las operaciones, con lo que tiene que comprobar el servidor, en `governance/types.ts`.

**Estado, 24 de diciembre de 2026:** funciona en la demo y con una cuenta conectada a un servidor que tenga `202612240006_governance`. Las votaciones terminadas y los cierres vencidos los resuelve la primera copia que se pide pasados diez minutos, o una [tarea programada](BACKEND.md#aplicar-migraciones-a-un-proyecto-alojado).

## Principios

1. **Toda medida lleva un motivo** que la persona lee, y la norma que ha incumplido. Si ninguna norma lo recoge, también se le dice.
2. **Nadie decide sobre lo suyo** ni sobre alguien de su rango o superior.
3. **Quien decide no revisa.** Un recurso lo contesta otra persona.
4. **Una máquina no echa a nadie.** Los filtros retienen, avisan o pausan diez minutos.
5. **Un Entorno siempre tiene a alguien.**

## Dónde está

| Sitio | Quién | Qué |
| --- | --- | --- |
| Normas y votaciones, `/governance?space=` | Miembros | Normas, votaciones, registro y medidas sobre ti. La propiedad ve además su pestaña |
| Moderación, `/space-moderation?space=` | Equipo | Bandeja, medidas y filtros |
| Una hoja sobre cualquier pantalla | Equipo | `openModeration` y `openPersonFile` |

## Medidas

| Medida | Permiso | Duración |
| --- | --- | --- |
| Solo retirar | `delete_messages` o `hide_entries` | — |
| Aviso | `mute_members`, `kick_members` o `ban_members` | — |
| Silencio | `mute_members` | Hasta 30 días |
| Salida | `kick_members` | Puede volver |
| Veto | `ban_members` | La que se elija, o sin fin |

La recomendada sube un escalón por cada medida de los últimos seis meses que no se retiró: aviso, un día de silencio, siete días, 30 días de veto. Una denuncia por amenaza, contenido ilegal o riesgo para un menor recomienda el veto. Por autolesión, no: esa persona necesita ayuda.

Al retirar una medida vuelve lo que quitó: el mensaje o la Entrada, el acceso, los roles y el puesto en el equipo. Para poder devolverlo, el servidor guarda el mensaje mientras se pueda recurrir, no lo envía a nadie y después lo borra.

| Quién mira | Qué ve |
| --- | --- |
| La persona afectada | Medida, norma, motivo, lo retirado, hasta cuándo y su recurso. No ve quién lo decidió |
| El equipo | Todo |
| Los miembros | Medida, norma, día y si se rebajó o se retiró. Ni la persona ni el motivo. El Entorno puede dejar este registro solo para el equipo |

## Recursos

Uno por medida, en los 30 días siguientes. Se mantiene, se rebaja o se retira, siempre con respuesta.

| Quién actuó | Quién contesta |
| --- | --- |
| Alguien del equipo, y hay más personas con ese permiso | Cualquiera de ellas |
| Alguien del equipo, y solo queda la propiedad | La propiedad, y la respuesta lo dice |
| La propiedad | Los operadores de la instalación |
| Un filtro | Cualquiera del equipo con ese permiso |

## Bandeja

Junta denuncias, recursos, mensajes retenidos, Entradas y wiki por revisar. Arriba, riesgo para menores, autolesión, amenaza e ilegal; después acoso, odio, sexual y los recursos de más de dos días. A igual urgencia, lo más antiguo. «Lo cojo yo» dura 30 minutos.

## Filtros

Palabras, enlaces, avalancha de menciones, repetición e imágenes de recién llegados. Vienen apagados. `evaluateFilters` es una función pura: decide igual en la app y en el servidor. Las listas solo las recibe el equipo.

## Normas

Hasta 20, con título, explicación y ejemplo. Cada cambio es una versión: los miembros ven qué ha cambiado y lo aceptan cuando quieren, sin que nada se bloquee. `SocialSpace.rules` lleva siempre el mismo texto. Si alguien lo cambia por otro camino, cuenta como otra versión.

## Votaciones

Propone el equipo, los roles elegidos o quien llega a un nivel (el 3 de serie). Vota quien ya era miembro cuando se abrió y no está en silencio. Se puede cambiar el voto hasta el final, y nadie sabe qué ha votado otra persona. Una votación que se aplica sola pide al menos tres votos, o uno de cada diez miembros si son más. Un rol con permisos, que abre un Canal o tan alto como el equipo lo confirma siempre una persona. Sin la participación mínima, o con un empate, todo sigue igual.

La propiedad decide si obligan. Aun así, **un rol con permisos nunca se da solo**: lo confirma alguien del equipo. Si no, bastaría con llenar el Entorno de cuentas para quedárselo.

## Propiedad

- **Traspaso:** la otra persona tiene 14 días para aceptar. Quien lo da pasa a administración.
- **Herencia:** hasta cinco personas, en orden. Se enteran y pueden decir que no.
- **Cierre:** 30 días de solo lectura y después se borra. Se puede deshacer hasta entonces.
- **Borrar la cuenta** pide decidir antes qué pasa con cada Entorno propio.
