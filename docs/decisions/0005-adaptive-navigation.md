# 0005. Una navegación para todas las pantallas

Fecha: 24 de diciembre de 2026. Estado: aprobada sobre una maqueta navegable. En la app no está hecha todavía; es la primera parte de los cimientos del [Roadmap](../ROADMAP.md#orden-de-trabajo).

![La misma estructura en móvil, tablet y PC](../media/adaptive-navigation.webp)

## Contexto

En el móvil convivían la barra de abajo, un panel que sale por la izquierda y el Perfil, y los tres enseñaban cosas propias. Al entrar en un Entorno la barra cambiaba de significado. En PC había otro orden, con un carril y un panel. Se compararon tres maquetas: barra que cambia al entrar, Entornos en fila y una sola lista con capas. Se eligió la fila, con lo que mejor resolvían las otras dos.

## Decisión

Cinco destinos que no cambian nunca, en este orden: Inicio, Explorar, Chats, Avisos y Tú. Los Entornos van a su lado. Dentro de un Entorno manda el Entorno, y todo lo demás se recoge.

| Ancho en puntos | Fuera de un Entorno | Dentro de un Entorno o en una conversación |
| --- | --- | --- |
| Menos de 600 | Barra abajo. En Inicio, la fila de Entornos y el botón de crear encima | Pantalla completa. La barra se guarda en un botón abajo |
| De 600 a 839 | Carril a la izquierda con los destinos y los Entornos | Ventana completa. El menú y la lista se guardan en los bordes |
| De 840 a 1.199 | El mismo carril, y en Inicio una columna con lo que te espera | Igual, con sitio para dejar fijo un panel |
| Desde 1.200 | El carril enseña los nombres | Igual, con sitio para dejar fijos los dos |

- Un Entorno tiene cinco partes: Portada, Canales, Entradas, Wiki y Miembros. Van en una fila bajo su portada que se queda fija al bajar.
- Al girar o cambiar de tamaño se conserva lo que estaba abierto.
- En el Inicio del móvil, deslizar de lado cambia de Entorno y no hace otra cosa. Todo gesto tiene un botón que hace lo mismo.
- La base es sólida. Cristal, brillos y movimiento se encienden por separado y no cambian dónde está nada.

### Los paneles

Entrar en un Entorno recoge los paneles, salir los devuelve y lo que la persona fija no se mueve.

- El Entorno ocupa toda la ventana, con su color, su letra y su fondo hasta los bordes. Con una conversación abierta queda solo la conversación, también si es un chat privado. Al cerrarla vuelve lo que había.
- El menú general está a la izquierda. La lista está a la derecha: los Canales dentro de un Entorno, los chats fuera. Salen por encima del contenido y llevan el aspecto del sitio donde se está.
- Recogido no es escondido. En cada borde queda un botón con su nombre y el número de lo que espera.
- Con ratón salen al llegar al borde y se van al apartarse. Con el botón o con el teclado (Ctrl+B para el menú, Ctrl+J para la lista) se quedan hasta que se cierran. En tablet se arrastran hacia dentro. En el móvil la barra sube y baja con el dedo o al tocar su botón. Siempre siguen al dedo.
- En tablet y PC cada panel se puede dejar fijo, y se recuerda. Si no cabe, se recoge y vuelve cuando hay sitio.
- Entrar y salir se nota como un cambio de sitio: el Entorno se abre desde donde se ha tocado. Con movimiento reducido no hay animación y se entiende por el cambio de aspecto.

Se comparó con dejar las columnas siempre puestas, que encerraba al Entorno entre dos paneles, y con un menú a pantalla completa que enseña todos los sitios, que tapa lo que se estaba viendo.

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
| «Ir a» | El menú general, que dentro de un Entorno sale por el borde |

Las palabras no cambian. La maqueta dice «comunidades» y la app sigue diciendo Entornos.

## En qué se apoya

- Con 179 personas y seis webs, en móvil se usó la navegación en el 57 % de los casos si estaba oculta y en el 86 % si parte quedaba a la vista. [Nielsen Norman Group](https://www.nngroup.com/articles/hamburger-menus/).
- Apple pide que la barra siga visible al cambiar de sección, porque sin ella se puede olvidar dónde se está. [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars). Dentro de un Entorno se hace lo contrario a propósito, para que entrar sea cambiar de sitio.
- Android recomienda barra en anchos compactos y carril en los demás. Los cortes son los suyos. [Navegación adaptable](https://developer.android.com/develop/adaptive-apps/guides/build-adaptive-navigation) y [clases de tamaño](https://developer.android.com/develop/adaptive-apps/guides/use-window-size-classes).
- Una persona combina varias comunidades porque ninguna le da todo. [TeBlunthuis y otros](https://arxiv.org/abs/2201.04271).

Son estudios de webs y de otras apps. No prueban que esto funcione en Nhur.

## Consecuencias

- El [mapa](../EXPERIENCE_MAP.md) describe la app de ahora hasta que esto se construya, y entonces se reescribe.
- Los enlaces que ya existen tienen que seguir llegando a su sitio aunque cambien las pestañas.
- Con muchos Entornos la fila se queda corta. Hacen falta un orden propio y una vista de todos.
- Lo que no se ve se usa menos. Los botones con nombre y número lo compensan en parte, y hay que comprobar con gente que se vuelve a Inicio y se cambia de Entorno sin ayuda.
- Llevar los paneles por los bordes puede chocar con el gesto de volver de Android. En tablet se arrastra desde cualquier punto de la página, no solo desde el borde.
- Poner la fila de Entornos abajo, cerca del pulgar, es criterio propio y resta alto al contenido. Se decide usándola en un teléfono.
- Falta medir en aparatos reales el coste de los paneles y de los efectos.
