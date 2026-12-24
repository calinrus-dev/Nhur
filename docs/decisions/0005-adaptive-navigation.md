# 0005. Una navegación para todas las pantallas

Fecha: 24 de diciembre de 2026. Estado: aprobada sobre una maqueta navegable. En la app no está hecha todavía; es la primera parte de los cimientos del [Roadmap](../ROADMAP.md#orden-de-trabajo).

![La misma estructura en móvil, tablet y PC](../media/adaptive-navigation.webp)

## Contexto

En el móvil convivían la barra de abajo, un panel que sale por la izquierda y el Perfil, y los tres enseñaban cosas propias. Al entrar en un Entorno la barra cambiaba de significado. En PC había otro orden, con un carril y un panel. Se compararon tres maquetas: barra que cambia al entrar, Entornos en fila y una sola lista con capas. Se eligió la fila, con lo que mejor resolvían las otras dos.

## Decisión

Cinco destinos que no cambian nunca, en este orden: Inicio, Explorar, Chats, Avisos y Tú. Los Entornos van a su lado. Cuando la pantalla crece se abren columnas, no otro menú.

| Ancho en puntos | Navegación | Columnas |
| --- | --- | --- |
| Menos de 600 | Barra abajo. En Inicio, la fila de Entornos y el botón de crear encima | Una |
| De 600 a 839 | Carril a la izquierda con los destinos y los Entornos | Una |
| De 840 a 1.199 | El mismo carril | El Entorno, y al lado sus Canales o una conversación |
| De 1.200 a 1.599 | El carril enseña los nombres | Las mismas dos |
| Desde 1.600 | Igual | El Entorno, sus Canales y una conversación a la vez |

- Un Entorno tiene cinco partes: Portada, Canales, Entradas, Wiki y Miembros. Van en una fila bajo su portada que se queda fija al bajar. Si los Canales ya se ven en su columna, no se repiten en la fila.
- En Chats y en Avisos, desde 840 puntos, la lista queda a un lado y lo que se abre al otro.
- Al girar o cambiar de tamaño se conserva lo que estaba abierto.
- En Inicio, deslizar de lado cambia de Entorno y no hace otra cosa. Todo gesto tiene un botón que hace lo mismo.
- La base es sólida. Cristal, brillos y movimiento se encienden por separado y no cambian dónde está nada.

## Dónde va lo que hay ahora

| Ahora | Pasa a |
| --- | --- |
| Global | Inicio, en «Todo», con lo que te espera arriba |
| Pestaña Entornos | La fila o el carril. Descubrir va en Explorar |
| Campana y buscador de la cabecera | Avisos es un destino. Buscar está en Explorar y en las cabeceras |
| Panel que sale de tu cara: estado, recompensas, Biblioteca, guardadas, Máscaras, Tienda, Glow, luz y Ajustes | Tú, junto al perfil |
| Barra propia del Entorno | Las cinco partes de su portada |
| Entradas dentro del Inicio de un Entorno | Su propia parte |
| Máscaras del Entorno | Wiki, solo donde se usen |
| Moderación, roles, estudio, normas y actividad | Equipo, un botón de la portada que solo ve quien lleva el Entorno |
| «Ir a» | Desaparece: los demás Entornos ya están a la vista |

Las palabras no cambian. La maqueta dice «comunidades» y la app sigue diciendo Entornos.

## En qué se apoya

- Con 179 personas y seis webs, en móvil se usó la navegación en el 57 % de los casos si estaba oculta y en el 86 % si parte quedaba a la vista. [Nielsen Norman Group](https://www.nngroup.com/articles/hamburger-menus/).
- Apple pide que la barra siga visible al cambiar de sección, porque sin ella se puede olvidar dónde se está. [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars).
- Android recomienda barra en anchos compactos y carril en los demás. Los cortes son los suyos. [Navegación adaptable](https://developer.android.com/develop/adaptive-apps/guides/build-adaptive-navigation) y [clases de tamaño](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes).
- Una persona combina varias comunidades porque ninguna le da todo. [TeBlunthuis y otros](https://arxiv.org/abs/2201.04271).

Son estudios de webs y de otras apps. No prueban que esto funcione en Nhur.

## Consecuencias

- El [mapa](../EXPERIENCE_MAP.md) describe la app de ahora hasta que esto se construya, y entonces se reescribe.
- Los enlaces que ya existen tienen que seguir llegando a su sitio aunque cambien las pestañas.
- Con muchos Entornos la fila se queda corta. Hacen falta un orden propio y una vista de todos.
- Poner la fila de Entornos abajo, cerca del pulgar, es criterio propio y resta alto al contenido. Se decide usándola en un teléfono.
- Falta medir en aparatos reales el coste de las columnas y de los efectos.
