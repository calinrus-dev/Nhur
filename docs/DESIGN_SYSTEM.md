# Sistema de diseño

Nhur se construye con luz y cristal sobre fondo oscuro, y cada Entorno decide cómo es su mundo. El código manda: los componentes están en `apps/expo/src/ui`, el tema en `packages/ui/src/theme/glow-theme.ts` y la galería viva en la ruta `/lab`.

## Tema

Un tema es un `ThemeSpec` (`packages/domain/src/social/theme-spec.ts`) con todos los campos opcionales. `resolveGlowTheme` junta las capas en este orden y la última gana:

1. Global, o el aspecto personal de la cuenta.
2. El Entorno.
3. El Canal.
4. Una pantalla concreta, como la ficha de una Máscara.

Después se aplican los efectos de la persona, su tamaño de letra, su contraste y la accesibilidad del sistema, que nadie puede anular. Las pantallas leen el resultado con `useTheme()`. No hay colores fijos en las pantallas, salvo blanco o negro translúcido sobre una imagen.

### Cristal, brillos y movimiento

La base es sólida y tiene que ser bonita sin nada encima. Cada persona enciende tres cosas por separado, gratis con cualquier plan, y se guardan en su aparato:

| Efecto | Qué enciende | En el tema |
| --- | --- | --- |
| Cristal | Transparencia y desenfoque de barras, hojas y tarjetas | `glass`, `glassBlur` |
| Brillos | Halos, neón, bordes con luz y auras | `glow` |
| Movimiento | Fondos animados, partículas y transiciones vistosas | `motion` |

Un lugar propone cuánto cristal y cuánta luz lleva, pero no enciende lo que la persona ha apagado. Cuatro combinaciones tienen nombre: Sólida, ninguno; Calma, solo cristal; Equilibrio, cristal y brillos; e Inmersivo, los tres. Mientras nadie elige, `useEffects()` decide por la memoria del aparato. Quien había elegido Calma o Inmersivo en el ajuste anterior conserva lo que veía.

`theme.light` resume cuánta vida suman los brillos y el movimiento: `reduced` sin ninguno, `balanced` con uno e `immersive` con los dos, que es cuando hay partículas y bordes que corren. Lo que solo depende de un efecto mira ese efecto en `theme.effects`.

**Glow y Glow Up son solo los nombres de los planes**: nunca nombran un efecto ni una combinación.

## Superficies

Tres planos: fondo vivo (`Backdrop`), tarjetas (`Glass`, `Card`) y barras que flotan (`Glass overlay`, `Sheet`, barras inferiores).

| Pieza | Fondo | Para qué |
| --- | --- | --- |
| `Card`, `Glass` | `glassBody` neutro y encima `glassFill` | Contenido quieto. No desenfoca |
| `Glass solid` | `raised`, opaco | Texto largo o tarjetas de una lista |
| `Glass overlay` | `glassOverlay`, con desenfoque | Lo que flota sobre contenido que se mueve |
| `Veil` | El lienzo, que sube desde el borde | Apaga lo que pasa por detrás de una barra flotante |
| `Dim` | `scrim`, con desenfoque si el tema y el aparato lo permiten | La pantalla entera detrás de algo que pide atención |

En Android solo desenfoca lo que está fuera del contenido de la pantalla: sus barras y las capas flotantes. Un `Glass overlay` dentro del contenido sale denso, porque desenfocar un contenedor donde está él mismo cierra la app. De eso se encarga `GlassTarget`, el único sitio que usa `BlurTargetView`.

Dentro de una tarjeta no va otro cristal: van filas, `wash`, `fill` y líneas finas. `surface` y `raised` son opacos: sobre ellos se garantiza la lectura.

## Tinta

- `ink`, `inkMuted` e `inkFaint` para el texto, de más a menos importante.
- `accentInk` y `accentAltInk` son los colores del sitio movidos lo justo para leerse sobre el lienzo. `accent` a secas es para fondos, no para letras.
- **Sobre el acento** o su degradado, siempre `tone="onAccent"`. Puede ser blanco o casi negro según el color que haya elegido la comunidad: nunca se escribe `#FFFFFF`.
- El degradado del tema se reserva para la acción principal y para lo activo.

## Texto

`<T variant>` con `display`, `title`, `heading`, `subheading`, `body`, `callout`, `label`, `caption` y `micro`. **Onest** es la letra de Nhur, en los títulos y en todo lo que se lee, y viaja en el arranque. Tiene latino y cirílico. Las demás familias se cargan cuando un tema o una Entrada las pide. La letra de un Entorno cambia sus títulos, y también el cuerpo si su familia tiene una versión cómoda de leer.

`T` ya aplica el tamaño que elige cada persona, también a un `fontSize` escrito en `style`. Un `TextInput` multiplica el suyo por `useTextScale()`. Lo que tiene un alto o un ancho fijo se mide con `useLetterScale()`, que cuenta también la letra del teléfono. Lo que encaja en un dibujo, como las iniciales de un retrato, usa `allowFontScaling={false}`.

Un control no corta su nombre: `Button`, `Chip`, `Row` y las cabeceras crecen o pasan a otra línea, y `Segmented` reserva sitio para el nombre más largo y se desplaza si no caben todos. Una sola línea con puntos suspensivos queda para lo que escribe la gente, como el nombre de un Entorno en una lista o la última frase de un chat.

## Personas

| Pieza | Uso |
| --- | --- |
| `MemberName` | Todo nombre de persona, con su estilo. Quieto en listas; `live` en un perfil o una ficha |
| `RoleName`, `RoleBadge`, `RoleCrest` | Dentro de un Entorno: nombre con el color del rol, placa y escudo. El estilo que la persona eligió para su nombre gana al color del rol |
| `MemberAvatar` | Todo retrato, con su marco o, sin él, el anillo de su plan |
| `AvatarFrame` | Los marcos. Se mueven desde 72 puntos; en listas están quietos |
| `Aura` | Luz y partículas detrás de un perfil, una ficha o una Entrada. Sin brillos ni movimiento queda solo el color |
| `Bubble` | La burbuja del chat. La Tienda y el estudio enseñan esta misma, no una copia |

Marcos, nombres, auras y burbujas son cosméticos. Un plan nunca cambia lo que alguien puede hacer, ganar o recibir.

La luz de un plan va donde escribe esa persona: el borde de sus burbujas y de sus Entradas se enciende con Glow y, con Glow Up, además la cruza una banda de luz (`Sweep`). Sin brillos no hay ninguna de las dos.

En web, `LegendList` recorta cada fila en su borde. `global.css` lo desactiva para que esa luz no acabe cortada en seco.

## Filas y pestañas

- `ScrollRow` para cualquier fila horizontal: se difumina en los bordes, se arrastra con el ratón y centra lo elegido. No se usa un `ScrollView` horizontal suelto.
- `PageTabs` para las partes de una página. Va en `sticky`, bajo la cabecera.
- `Segmented` para elegir un valor entre pocos, dentro de una tarjeta.

## Movimiento

Muelles compartidos en `ui/motion.ts`: `snappy` para toques, `smooth` para hojas y paneles, `bouncy` para lo que merece atención. Las entradas y salidas comunes están en `moves`. Los gestos, el teclado y los bucles de luz corren en el hilo de interfaz con Reanimated; `Animated` de React Native no se usa. Un solo reloj (`useGlowClock`) acompasa los halos.

Todo bucle decorativo mira `theme.motion`: se detiene con el movimiento apagado y cuando el sistema pide reducir el movimiento. La respuesta a un toque puede animarse siempre. Lo que señala un enlace, como un mensaje o un comentario, se ilumina con `FlashLight`.

## Toque y gestos

- **Vibración.** Solo cuando algo cambia: enviar, reaccionar, votar, fichar, encender un interruptor, soltar lo que se arrastra o abrir un menú al mantener pulsado. Moverse, elegir una pestaña o filtrar no vibra. `Press` no lleva vibración de serie: quien la necesita la pide con `haptic`.
- **Deslizar una fila.** `SwipeRow`: sigue al dedo, hacia la derecha hace una sola cosa al soltar y hacia la izquierda descubre botones. Hoy lo usan los chats y los avisos.
- Todo gesto tiene un botón que hace lo mismo, a la vista o en el menú de la fila, y lo que quita algo se puede deshacer.

## Pantallas

`Screen` aplica el tema del lugar, pinta el fondo, reserva los márgenes seguros y coloca cabecera, pestañas y pie. Con `cover` pone una portada grande que se va con el desplazamiento y deja la fila de `sticky` arriba; la portada flota sobre la página, así que solo sus botones reciben toques. Quien usa una lista propia en una pantalla con portada le pasa `scrollY` por `sharedValues`, para que las dos se muevan a la vez.

La navegación cambia a 600, 840 y 1.200 puntos de ventana (`useSize()`). Una pantalla no mira la ventana, sino el sitio que le queda (`usePane()`, `useWide()`), porque puede tener paneles fijos al lado. Dónde vive cada cosa está en el [mapa de la app](EXPERIENCE_MAP.md).

Las listas largas usan `LegendList`. El chat sigue al teclado fotograma a fotograma con `react-native-keyboard-controller`.

## Accesibilidad

- Zonas táctiles de 44 puntos, nombre en cada botón sin texto y foco visible en web. Los campos de texto señalan el foco con su propio borde.
- 4,5:1 en el texto sobre el lienzo, sus superficies y el degradado. `resolveGlowTheme` corrige las tintas cuando una comunidad elige colores difíciles.
- **Contraste alto**, en Ajustes: 7:1 en las tintas del tema, superficies opacas, fondo liso y líneas marcadas (`ui/contrast.ts`). Se aplica en `ThemeProvider`, así que ningún tema se lo salta. Quien calcule una tinta por su cuenta pide `readingRatio(theme)`. El texto sobre una fotografía queda fuera de esa garantía.
- El tamaño de letra de Ajustes (100, 115, 130 o 160 %) multiplica al del sistema, hasta un 210 % entre los dos.
- El estado nunca se indica solo con color.
