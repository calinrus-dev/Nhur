# Roadmap

> El 23 de diciembre de 2026 se rehízo la interfaz, el almacén y el servidor. El 24 se aplicó en un proyecto alojado de pruebas y dos cuentas reales completaron el recorrido. Lo que toca ahora está en el [orden de trabajo](#orden-de-trabajo). El estado por área está en [PROGRESS](../PROGRESS.md).

Cada etapa termina con un resultado verificable.

## Una red para cualquier comunidad

Decidido el 24 de diciembre de 2026. Nhur es una red social de código abierto para comunidades de cualquier tema, y el rol es uno de sus usos. [La decisión](decisions/0004-any-community.md) explica por qué y [Producto](PRODUCT.md#para-quién), para quién. La base ya sirve: hay siete tipos de comunidad con su punto de partida y las Máscaras y los dados son opciones de cada Canal. Lo que queda es que se note al llegar.

### Orden de trabajo

Una sola cola. Cada tanda se prueba en un teléfono antes de empezar la siguiente, y lo que se decide en una no se rehace en otra.

1. **El cierre al abrir Perfil en Android.** En un teléfono con Android 17, tocar Perfil cierra la app. Era el botón de cristal de la portada, que desenfocaba el contenedor donde está él mismo y se dibujaba sin fin. Corregido en `apps/expo/src/ui/glass.tsx` para toda la app. Hecho: veinte aperturas seguidas sin cierres en ese teléfono el 24 de diciembre de 2026.
2. **Maquetas.** Hecho. Se compararon tres formas de navegar y se eligió [una para móvil, tablet y PC](decisions/0005-adaptive-navigation.md), con la base sólida, las letras y dos ambientes de muestra. Después se llenó con todas las funciones: [cada una en su sitio](decisions/0006-everything-in-its-place.md).
3. **Cimientos.** Hecho en navegador y en un teléfono; falta una tablet. La navegación elegida, los textos en catálogo con español e inglés, la base sólida con cristal, brillos y movimiento por separado, la tipografía, los tamaños de letra y de pantalla, los gestos, la vibración y las animaciones comunes. Todo lo demás se apoya aquí.
4. **Lo de cada día.** Antes de nada, quitar lo que [se repite o sobra](decisions/0006-everything-in-its-place.md#lo-que-se-repetía), decir Comunidad y arreglar tres cosas que salieron al probar: con los efectos puestos, el 18 % de los cuadros llega tarde al deslizar entre comunidades; quien solo lleva los Canales no ve el botón Equipo, y en Android no se vuelve de un chat deslizando. Luego, Global, la portada de un Entorno, el chat, los avisos y el perfil con sus apartados, con deslizar y mantener pulsado.
5. **Crear.** El editor de Entradas con tipos, plantillas y enlaces, copiar y pegar, los destacados, montar un Entorno en un minuto y editar Canales y perfiles. Después, escribir entre varios y páginas dentro de páginas.
6. **Enseñarla.** Los ambientes que falten, la demostración con comunidades corrientes y la primera impresión. Al acabar esta tanda se puede enseñar en público.
7. **Abrir la beta.** Invitar a un Entorno con un enlace, la mesa de quien modera, el panel de administración con lo que falta de la app de Amino y los avisos del equipo. Nadie de fuera entra antes de que se pueda moderar.
8. **Que la gente vuelva.** Contador de seguidores, clasificación de miembros que cada Entorno pueda apagar, Monedas en lugar de LX, regalos, stickers propios y portugués de Brasil.
9. **Voz entre personas**, que necesita un servidor de medios. [Comunicación](#3-comunicación-y-archivos-compartidos). Los demás idiomas entran según la gente que llegue.

Los avisos push van en paralelo y no esperan a nadie.

Lo que se pide a tres de ellas:

- Demostración. La de ahora se tira entera: personas, conversaciones, Entradas, portadas y textos. No se arregla ni se traduce. La nueva se escribe de cero, en español y en inglés por separado, para que ninguna suene a traducción. [Qué comunidades trae](#las-comunidades-de-la-demostración).
- Primera impresión. La pantalla de entrada, el asistente y los intereses de la bienvenida empiezan por el rol. Se cambian con las imágenes de la demostración nueva, y se recorre la app entera como una comunidad de estudio para apuntar cada palabra o control que no venga a cuento.
- Enlace de invitación. Aceptación: una persona sin cuenta lo abre, ve a qué la invitan, se registra y acaba dentro.

### La interfaz definitiva

La navegación se decidió con maquetas y ya está en la app. El [mapa](EXPERIENCE_MAP.md) la describe, y falta probarla en un teléfono y una tablet.

- Dónde va cada cosa. Hecho: [cinco destinos fijos con los Entornos a su lado, y dentro de un Entorno los paneles se recogen](decisions/0005-adaptive-navigation.md). El panel que salía de tu cara ha desaparecido. Falta que cada persona ordene sus Entornos.
- Hecho: la vibración se reserva para lo que cambia algo, como enviar, reaccionar o fichar. Antes vibraba todo lo que se pulsaba.
- Los textos se cortaban. Desde el 24 de diciembre de 2026 los controles comunes crecen, pasan a otra línea o se recolocan, y en las pantallas medidas en navegador solo lleva puntos suspensivos lo que escribe la gente. Falta comprobar las Entradas en todos los anchos y verlo en el teléfono de prueba, que usa la letra al 160 %. Se comprueba a 320, 412 y 840 puntos, con la letra al 100 %, al 130 % y al 160 %.
- Faltan gestos. Un aviso ya se desliza para marcarlo como leído, igual que un chat de la lista; falta poder quitarlo. Se revisa qué más se resuelve deslizando: cambiar de pestaña, cerrar una hoja, volver o responder. El mismo gesto hace lo mismo en toda la app, sigue al dedo, se puede deshacer y tiene un botón equivalente.
- Mantener pulsado abre siempre lo que esa persona puede hacer con lo que tiene debajo: un mensaje, una Entrada, un Canal, un Entorno, alguien de la lista o un aviso. El menú sale de sus [permisos](GOVERNANCE.md): quien modera ve retirar, silenciar o fijar, y a quien no puede no se le enseñan apagadas. Las mismas acciones están también en un botón visible.
- Las animaciones cuentan de dónde sale algo y adónde va, y se cortan si la persona toca otra cosa. Se apagan con el movimiento reducido.
- El perfil tiene que ser de quien lo lleva y reconocerse de un vistazo. Se rehace su portada y se ordenan sus apartados: lo destacado, lo publicado, lo compartido y el muro, cada uno en su sitio. Lo guardado es privado mientras la persona no diga otra cosa.
- Compartido es un apartado nuevo: lo que alguien ha querido enseñar de otras personas, sea una Entrada, una página de wiki, un Entorno o un perfil, con su comentario. Lleva a la casa del original y nombra a quien lo hizo. Solo lo ve quien ya podía ver el original, y si se borra o se cierra deja de verse.
- Crear y editar se parecen en todas partes: Entorno, Canal, perfil, Máscara, rol y Entrada. Se ve cómo queda mientras se cambia, se sabe qué falta por guardar y se puede deshacer. Los ajustes frecuentes van delante y el resto, detrás.
- Quien modera tiene una sola mesa con lo que le espera: denuncias, recursos, contenido retenido y avisos. Cada caso enseña el contexto, las medidas anteriores de esa persona y lo que se puede hacer, y se resuelve sin salir de ahí. A la persona afectada le llega el motivo y cómo recurrir. Las reglas de [Gobierno](GOVERNANCE.md) no cambian; cambia cómo se usan.
- Un aviso del equipo de un Entorno se ve siempre dentro de la app: queda arriba en Avisos y en el Entorno hasta que la persona lo abre, aunque lo tenga silenciado. Al teléfono solo llega si ella ha encendido los avisos. Quien lo manda sabe cuántas personas lo han abierto, no quiénes, y hay un límite para que no se use de altavoz.
- Montar un Entorno tiene que costar un minuto: nombre, tema y dentro. Lo demás viene puesto según el tipo de comunidad y se cambia después desde la propia portada, tocando lo que se quiere cambiar. Una lista corta dice qué falta para abrirlo a la gente, y se puede ignorar.
- Administrar se hace desde un solo panel con miembros, roles, Canales, normas, aspecto y actividad. Lo de todos los días se resuelve en dos toques, se puede hacer con varias personas o Canales a la vez, y lo que no tiene vuelta atrás se confirma.

Aceptación: una persona que no conoce la app llega a un Entorno, a un chat y a su perfil sin ayuda y sin tarjeta explicativa, y Calin da por buena la sensación al usarla en su teléfono.

#### Idiomas

El catálogo existe desde el 24 de diciembre de 2026, con español e inglés en los controles comunes, el estado y casi todos los Ajustes. El inglés se elige en Ajustes y avisa de que está a medias; falta que lo lea alguien que lo hable. Quedan 249 archivos con sus textos dentro, apuntados en `scripts/text-pending.json`, y la CI falla si aparece uno nuevo. Seguir el idioma del teléfono espera a que el inglés esté completo, para que nadie se encuentre media app en cada idioma. La regla para lo que falta: lo que se rehaga nace ya con sus textos en un catálogo, y así no se toca dos veces.

- Primero español e inglés, completos los dos. Después portugués de Brasil, y luego francés, ruso y alemán. El árabe va al final porque cambia el sentido de lectura, pero desde el principio se maqueta con inicio y fin en vez de izquierda y derecha. Son los siete idiomas que tuvo [Amino](https://en.wikipedia.org/wiki/Amino_(app)); el orden se revisa con la gente que llegue.
- Los textos de ahora no se traducen. Los de la interfaz se escriben de nuevo con cada pantalla que se rehace, y los de la demostración, desde cero.
- Se escribe en cada idioma, sin traducir palabra por palabra. Entorno, Canal, Entrada, Máscara y las monedas tienen su nombre decidido en cada uno. Plurales, fechas, números y nombres largos salen bien, y un idioma no se publica hasta que lo ha leído alguien que lo habla.
- La app sigue el idioma del teléfono y se puede cambiar dentro. Los avisos, los errores del servidor, las plantillas, los correos y la demostración van en el mismo idioma.
- Lo que escribe la gente se queda como está. Cada persona dice qué idiomas lee, y Global y Descubrir le enseñan esos. Un Entorno dice los suyos. Traducir un mensaje a petición se estudia aparte, porque manda el texto fuera.
- Las normas, la ayuda ante una urgencia y la seguridad infantil no se quedan a medias: sin ellas traducidas y con teléfonos del país, ese idioma no se abre.

Aceptación: una persona que solo lee inglés completa el primer recorrido sin ver una palabra en español que no haya escrito alguien, y la CI falla si aparece un texto fuera del catálogo.

#### Cristal, brillos y movimiento

La base es una interfaz sólida, sin transparencias ni luz, que ya tiene que ser bonita. Encima hay tres controles que cada persona enciende por separado:

- Cristal: transparencia y desenfoque de barras, hojas y tarjetas.
- Brillos: neón, halos, auras y luz de los ambientes. Se pueden llevar con cristal o sobre superficies sólidas.
- Movimiento: fondos animados, partículas y transiciones vistosas. Lo que explica un gesto se queda, más corto.

Hecho el 24 de diciembre de 2026: los tres se encienden por separado en Ajustes, con Sólida, Calma, Equilibrio e Inmersivo como combinaciones con nombre. Manda la persona: un Entorno propone su aspecto y no puede encender lo que alguien ha apagado. Las ocho combinaciones pasan el contraste de texto en los 24 temas, con una prueba automática. La letra de Nhur ya es Onest y cada Entorno conserva la que eligió para sus títulos; las de los ambientes nuevos piden una migración, porque el servidor comprueba la lista. Falta bajar los efectos con ahorro de batería o el teléfono caliente, y medirlos.

Rendimiento, con cifras de un teléfono modesto y del de prueba:

- La primera vez se elige una combinación según el aparato, y se avisa de que se puede cambiar. Con ahorro de batería o el teléfono caliente, los brillos y el movimiento bajan solos y vuelven después.
- En segundo plano, con la pantalla apagada o detrás de otra pantalla, no se anima ni se dibuja nada, y solo queda la red que haga falta. Hoy los fondos paran al cambiar de pantalla; falta comprobar qué pasa al salir de la app.
- Se mide cada combinación: cuadros con tirón al desplazarse, memoria, batería en diez minutos de uso y en una hora en segundo plano.

#### Las comunidades de la demostración

Se parte de lo que reunía a la gente en Amino y se hace una versión propia. No hay una clasificación fiable de sus comunidades. Consta que sus dos primeras aplicaciones fueron de [K-pop y de fotografía](https://en.wikipedia.org/wiki/Amino_(app)), que el K-pop fue [una de las más grandes](https://www.cheddar.com/media/the-most-popular-app-youve-never-heard-of/) y que también se citaban el anime y el rol. El resto es criterio nuestro para que quien la vea encuentre algo suyo.

Primeras seis, terminadas del todo antes de empezar otra:

1. Música y conciertos, con el K-pop dentro: calendario de lanzamientos, votaciones, listas y crónicas.
2. Videojuegos: buscar equipo, guías, capturas y torneos.
3. Fotografía: retos semanales, series, equipo y revisión de fotos.
4. Cine y series: estrenos, debates sin destripes, clasificaciones y reseñas.
5. Anime y manga: temporada, recomendaciones y dibujos.
6. Cocina: recetas con foto y pasos, dudas y menú de la semana.

Después: deporte, libros, dibujo, viajes, estudio y rol.

Cada una se distingue de las demás a un metro de la pantalla. Trae su ambiente, entre ocho y doce personas con retrato y forma de escribir propia, cuatro Canales con conversaciones que se entienden, seis Entradas buenas de tipos distintos, una wiki empezada, normas suyas y alguna broma interna. Las cifras de miembros son creíbles. Los nombres, los textos y las imágenes son propios o tienen licencia: se habla de aficiones sin usar logotipos, personajes ni fotos de nadie. Se avisa de que es una demostración sin que estorbe.

Aceptación: ningún tema ocupa más de uno de los tres primeros sitios, alguien que no conoce Nhur cree que son comunidades de verdad hasta que lee el aviso, y se puede enseñar sin pedir disculpas.

#### Tipografía

- La base sale de las maquetas: Onest para leer y para los controles, y el título de cada Entorno con la letra de su ambiente. Las de muestra son Sofia Sans Extra Condensed y Spectral. Las tres tienen latino y cirílico; Figtree y Outfit, las de ahora, no tienen cirílico. El árabe necesitará otra.
- Se revisa la escala completa: tamaños, grosores, interlineado y longitud de línea, con una letra de interfaz que se lea bien en pequeño y otra para los títulos. Hoy hay ocho letras para elegir y la escala es la misma para todas.
- Más letras y mejor escogidas, por familias: limpias, con remate, redondas, de máquina, a mano y de fantasía. Cada una se ve con una frase antes de elegirla, y se comprueba que tenga los caracteres de los idiomas que ofrece la app.
- Cada persona elige la letra de su nombre y la de sus burbujas, aparte de la que usa para leer la app.
- En Ajustes, quien lee decide cómo ve a los demás: con la letra de cada uno o todas con una misma que elige. Lo mismo vale para el color y la forma de las burbujas. Solo cambia lo que ve esa persona, y nadie se entera.
- Hay una letra de lectura fácil. Las muy decorativas no se usan en textos largos ni en avisos del equipo, y a partir de cierto tamaño de letra del teléfono se cambian solas por la de lectura.

#### El editor de Entradas

Tiene que dar un salto. Hoy hay bloques de texto, imagen, galería, vídeo enlazado, tabla, lista, encuesta y separadores, y aun así cuesta que algo quede bonito sin pelearse con él.

- Se escribe en la página, tal como se va a leer. Las herramientas salen donde está el cursor y no tapan el texto con el teclado abierto.
- Empezar por una maquetación hecha: artículo, guía, reseña, galería, receta, ficha, crónica o anuncio. Cambiar de maquetación conserva lo escrito.
- Los bloques se mueven con el dedo, se ponen en columnas y se agrupan. Pegar un enlace, varias fotos o una tabla crea el bloque que toca.
- Las imágenes mandan: portada, tamaño, encuadre, pie, galerías y texto alrededor. El ambiente del autor o del Entorno viste la Entrada entera.
- Deshacer y rehacer siempre a mano, versiones guardadas y ninguna pérdida al cerrar la app.
- Un borrador admite 100.000 caracteres y al publicar solo caben 12.000. O sube el límite de publicación o el editor lo avisa desde el principio; no puede descubrirse al final.

Aceptación: tres personas que no conocen el editor publican desde el móvil una guía con fotos, tabla y galería, sin ayuda, y las tres quedan presentables con la letra al 100 % y al 160 %.

#### Una Entrada puede ser muchas cosas

Blog, wiki, ficha, guía, galería, encuesta o proyecto son la misma pieza con otra forma. La meta es escribir con la comodidad de un documento de Google, montar con bloques como en Notion y enlazar ideas como en Obsidian, sin que quien solo quiere poner una foto y dos líneas note nada de eso.

Primero:

- Tipos de Entrada con sus datos: una reseña tiene nota y año; una receta, tiempo y raciones; una ficha, los campos que decida la comunidad. Con esos datos un Entorno monta tablas, galerías y calendarios que se rellenan solos.
- Plantillas nuevas en lugar de las cuatro de ahora (Guía de recursos, Ficha de rol, Crónica y Tabla ordenable), al menos dos por cada tipo de comunidad, con ejemplo y con el ambiente puesto. Cada Entorno guarda las suyas y elige cuál sale primero.
- Enlazar escribiendo: al nombrar otra Entrada, una página, un Canal o a alguien se ofrece la lista, y queda una tarjeta o un enlace. Al pie se ve qué otras Entradas apuntan a esta.

Después:

- Páginas dentro de páginas, índice que se pliega y bloques que se repiten en varias Entradas y se cambian una vez.
- Notas al margen y propuestas de cambio, con lo de escribir entre varios.
- Un mapa de cómo se relacionan las páginas de un Entorno.

Destacados y paneles: el equipo monta la portada con lo mejor de la comunidad en carruseles, rejillas, tableros o una columna fija; programa cuándo entra y sale cada cosa, y puede dejar que algo suba por votos. Cada persona hace lo mismo en su perfil.

Decoración: marcos, separadores, fondos, cabeceras, sellos y tipografías de un ambiente se ponen también en una Entrada. Lo que se consigue con Monedas sirve en todas partes: perfil, burbujas, Entradas y Entornos. Quien lee puede verla sin adornos, y una Entrada nunca pierde contenido por no tenerlos.

Aceptación: la misma Entrada empieza como dos líneas y una foto y acaba siendo una guía con índice, tabla y enlaces, sin rehacerla ni cambiar de sitio.

#### Lo que traía la app de administración de Amino

Amino tenía una app aparte para crear y llevar comunidades, ACM. Según [Wikipedia](https://en.wikipedia.org/wiki/Amino_(app)) y su [ficha de Google Play](https://play.google.com/store/apps/details?id=com.narvii.amino.manager), dejaba cambiar esto. En Nhur va dentro de la misma app.

| ACM | Nhur |
| --- | --- |
| Tema, icono, lema y descripción | Está, en el estudio del Entorno |
| Página de inicio por secciones | Está, con diez tipos de sección |
| Menú lateral propio | Falta: qué destinos salen, en qué orden y con qué nombre |
| Categorías para ordenar lo publicado | Falta: hoy solo hay etiquetas |
| Líderes y curadores | Está, con roles y permisos propios |
| Faltas, expulsiones y contenido denunciado | Está; se junta en la mesa de quien modera |
| Difusiones a toda la comunidad | A medias: hay Canales de anuncios; faltan los avisos del equipo |
| Idioma de la comunidad | Está: sale en su ficha y filtra en Descubrir |
| Pedir salir en Explorar | Falta: una petición con los requisitos a la vista |

Se añade un resumen de actividad para el equipo: gente nueva, gente que vuelve, Canales con vida y denuncias sin contestar. Son cifras del Entorno, sin seguir a nadie en concreto.

#### Copiar, escribir entre varios y monedas

- Copiar se entiende sin explicarlo. Mantener pulsado un bloque, una tabla, una maquetación o un ambiente ofrece copiar; al pegar en otra Entrada, otro Entorno o el chat, se ve antes cómo queda. Lo que se usa a menudo se guarda en una colección propia con nombre y miniatura. Los packs y sus códigos ya hacen el trabajo por debajo y pasan a segundo plano. Copiar algo de otra persona respeta lo que ella permita y conserva su nombre.
- Escribir entre varios. Hoy se puede nombrar hasta doce colaboradores, que editan por turnos. Falta invitarlos desde la propia Entrada, ver quién está dentro y en qué bloque, dejar notas al margen, proponer cambios sin aplicarlos y recuperar una versión. Primero, un bloque lo edita una sola persona a la vez; escribir dos en el mismo párrafo queda para después. Al publicar firman todos.
- LX pasa a llamarse Monedas, y Coins en inglés. Se entiende al leerlo y se traduce solo en cada idioma. La personalidad va en el icono, la animación y el sonido: «Bruma te ha dado 20 monedas». El cambio llega a la app, a la documentación y a los identificadores que se ven.
- Dar monedas o un [regalo](#regalos) a alguien se hace desde su perfil, una Entrada o un mensaje, con una nota y una animación que respeta el control de movimiento. Quien recibe ve de quién vienen y puede apagarlo. Un Entorno puede tener un bote común con sus movimientos a la vista.
- Se ganan participando y sirven para dar las gracias y para adornos. No se cambian por dinero ni dan permisos, y mandar una imagen o publicar no cuesta monedas. Las compras y los apoyos siguen cerrados a menores. Vender monedas o poder cobrarlas necesita una revisión legal y no entra aquí.
- Las suscripciones se llaman Glow y Glow Up, y no cambian.

#### Regalos

- Además de monedas, se regalan cosas: una flor, un café, una medalla, un marco o un paquete entero. Cada regalo tiene su dibujo y su animación, de la pequeña a la que ocupa la pantalla un momento.
- Se manda desde un perfil, una Entrada, un mensaje o una sala, con una nota y a la vista o en privado. Quien lo recibe lo agradece con un toque.
- El perfil tiene una vitrina con los regalos recibidos, que cada persona ordena, esconde o cierra. Un Entorno puede tener los suyos, dibujados por su gente.
- Sin trucos para gastar: el precio se ve antes, no hay cuentas atrás, sorteos de pago ni listas de quién regala más, y hay un tope diario que cada persona puede bajar.
- Los regalos no se cambian por dinero. Las donaciones con dinero de verdad, a una persona o a un Entorno, son otra cosa: piden pagos, impuestos, reglas de las tiendas y revisión legal, y no se empiezan hasta tener eso. Las compras y los apoyos siguen cerrados a menores.

#### Ambientes

Un repertorio que se reutiliza en perfiles, Entornos, Canales, Entradas y burbujas. Hoy hay 24 temas, diez fondos animados, marcos y auras, y cada pieza se elige por su lado. Un ambiente las junta: paleta, fondo, marco, aura, burbujas y portadas que combinan. Es un paquete visual completo. El de nieve, por ejemplo, trae su paleta, su fondo, tres portadas, su marco, su aura, sus burbujas, sus separadores para Entradas, sus stickers y su regalo. Se aplica entero o por piezas y se comparte. La tienda y el perfil enseñan paquetes, y dentro cada pieza puesta en ti antes de elegirla.

- Elementos: fuego, agua, hielo y nieve, tormenta, tierra y viento.
- Naturaleza: bosque, desierto, montaña, costa, selva y jardín.
- Cielo: amanecer, noche, aurora y espacio.
- Sitios: ciudad de noche, cafetería, biblioteca, estudio de música, cancha y taller.
- Sobrios: papel, tinta, piedra y uno sin nada que se mueva, para quien solo quiera leer.

Cada uno tiene versión clara y oscura, pasa el contraste de texto, funciona sin movimiento y se mide en un teléfono modesto. Los de serie son gratis; Glow añade variantes, como dice la [filosofía](PHILOSOPHY.es.md#personalizar-no-es-pagar-por-existir). Dos salen de las maquetas y el resto se termina antes de la demostración, que los usa.

## Plan de evolución acordado el 29 de noviembre de 2026

El recorrido prioritario es recibir un enlace, entender dónde lleva, acceder con la identidad y permisos adecuados, conversar y crear. Los cambios visuales se prueban en esos recorridos. Una función compartida entra en beta cuando dos cuentas pueden completar la acción y una tercera sin permiso no puede leerla, encontrarla ni recibir una previsualización.

### A. Navegación, superficies y rendimiento

- Cabeceras, menús y compositores respetan las zonas seguras del dispositivo. Probar notch e isla en iOS, navegación gestual y de tres botones en Android, teclado superpuesto, escala de texto al 160 % y web desde 320 px. Las zonas táctiles apuntan a 48 dp en Android y 44 pt en iOS. Permitir que los rótulos rompan línea y que los menús largos se desplacen.
- Navegación principal por Global, Entornos, Crear, Chats y Perfil. Dentro de Entornos, ruta de regreso clara desde Canal, hilo o Entrada. Biblioteca, tienda y ajustes se alcanzan desde Perfil y desde accesos relevantes. La bandeja de Chats ofrece Recientes, Directos y Solicitudes cuando su flujo remoto exista. Separar notificaciones de ajustes y moderación de preferencias personales.
- Usar una capa de blur como máximo en la superficie activa del navegador o menú, con fondo sólido cuando el dispositivo o el modo visual lo pida. Transiciones de entrada, vuelta y menú con duración corta, sin bloqueo del toque y con alternativa de movimiento reducido. Mantener contraste de texto normal de 4,5:1 en temas admitidos.
- Conservar contenido en caché durante el refresco y distinguir carga inicial, vacío, falta de red y error recuperable. Reservar en la carga el espacio de listas e imágenes para que no salten. Medir fotogramas, memoria y solicitudes durante scroll largo, escritura y apertura de menús antes de ampliar efectos.
- En el editor, mantener Publicar arriba a la derecha. Dejar al lienzo y a la vista previa el alto disponible. Usar una sola fila desplazable de iconos con nombres para lector de pantalla. El formato de texto, las hojas acotadas y el selector de color se abren a demanda. La acción + ofrece empezar desde una plantilla sin pasar por la Biblioteca.
- En chat, conservar texto, cita, adjunto y posición al abrir las herramientas. Al ampliar el compositor, preservar el mismo campo y su foco. Paginar por cursor conservando el anclaje al anteponer historial y mostrar «Ir al final» cuando corresponda. Virtualizar solo tras medir dónde se pierde fluidez.

### B. Roles, etiquetas y solicitudes

| Concepto | Contrato de producto |
| --- | --- |
| Rol de Entorno | Se asigna a una persona con pertenencia vigente. Tiene nombre, distintivo, orden y capacidades explícitas. La propiedad es una responsabilidad aparte. Un administrador solo delega capacidades que posee y en el ámbito que administra. |
| Etiqueta de Canal | Clasifica, colorea y filtra Canales. Una etiqueta nunca concede lectura, escritura, invitación ni moderación. |
| Regla de Canal | Puede exigir pertenencia, aprobación o un rol del mismo Entorno para una acción. La expulsión y el bloqueo se aplican antes que una concesión. Una denegación explícita del Canal prevalece sobre permisos heredados, con invariantes de propiedad documentados. |
| Invitación | Distinguir «solicitar entrar» de «conceder acceso». Una solicitud indica destino, estado, caducidad y revisión. La aprobación y el consumo del cupo son una transacción. Revocar el código y revocar un acceso concedido son acciones distintas. |
| Mensajes directos | «Personas a las que sigo» significa que el receptor sigue al emisor. «Con solicitud» abre una bandeja de aceptar o rechazar, sin entregar mensajes ni archivos antes de la aceptación. El bloqueo en cualquier sentido suspende entrega y solicitud. |

Construir primero un decisor de capacidades en PostgreSQL y pruebas de pertenencia, roles y reglas por Canal. Reutilizarlo en lectura, escritura, moderación, búsqueda, enlaces y medios. Añadir auditoría para cambios de privilegios y aprobaciones, con revisión tras salida, expulsión o baja del propietario. La demo usa sus reglas actuales hasta que exista migración y contrato remoto. Las respuestas a clientes antiguos son aditivas porque su validador de política de DM solo acepta tres valores. Los nuevos controles se aplican en servidor también cuando escribe un cliente antiguo.

Para invitaciones y DMs se prueban dos decisiones simultáneas, reintento del mismo ID, supresión de duplicados, caducidad, rechazo, bloqueo y una cuenta ajena. Definir por separado el permiso de leer el historial ya recibido y el de seguir enviando tras dejar de seguir, rechazar o bloquear. La revocación retira los datos locales del ámbito al volver a sincronizar. [Modelo offline](OFFLINE_FIRST_STRATEGY.md) · [Backend](BACKEND.md).

### C. Enlaces, lectura y búsqueda

- El primer paso cubre Entornos públicos y Canales abiertos con las rutas actuales. El enlace abre una ficha y conserva el acceso existente. Un Canal abierto puede exigir unirse al Entorno antes de mostrar el chat. El acceso por contraseña conserva el destino. Los retornos OAuth y el alta necesitan ese mismo comportamiento. El servidor de vista previa sirve `+not-found.html` con HTTP 404 y mantiene la distinción entre documento y recurso estático. Configurar la misma regla en el hospedaje web de producción.
- Para perfiles, Entradas, mensajes, invitaciones y anclas de comentarios o secciones, definir destinos tipados con IDs estables. Resolver cada destino en servidor por ID y permiso, con paginación por cursor para alcanzar un mensaje antiguo. La apertura en frío conserva el destino mientras se inicia sesión. El resultado externo es uniforme para recursos privados, retirados o inexistentes. Un enlace nunca es una invitación implícita.
- En producción, publicar enlaces HTTPS con dominio verificado, asociación de Android e iOS y fallback web. El esquema `nhur://` sirve a la app instalada durante pruebas. Evitar propagar parámetros de sesión, códigos de invitación o contenido de un directo como parte de una URL pública.
- Búsqueda e indexación remotas validan el ámbito antes de devolver título, extracto, miniatura o coincidencia. Una referencia a Entrada o mensaje almacena tipo, ID y contexto autorizado. Bio, chat, historia, comentario y Entrada vuelven a resolver la referencia al mostrarla. El índice de enlaces entrantes aplica el mismo permiso y no incluye borradores ni conversaciones directas en resultados públicos.

### D. Perfiles, Entradas e interacción

- Editar nombre, alias, avatar y bio con vista previa, estado de guardado y recuperación ante conflicto. Una tarjeta de perfil por ID devuelve solo los campos publicados y puede mostrar la identidad contextual del Entorno. Añadir enlaces seguros, Entradas fijadas y referencias que desaparecen si el destino deja de estar disponible.
- Dar a cada Entrada su hilo paginado con respuestas de un nivel, edición, moderación y orden explícito. Separar comentarios de las conversaciones del Canal. Guardar reacciones y votos sobre cada recurso de forma idempotente y reconciliar el estado optimista al recibir el acuse. Animar el cambio local con opacidad o escala breve y flechas de voto distinguibles también en modo reducido.
- Las historias tienen audiencia y caducidad de servidor. Responder a una historia desde el chat crea una referencia al destino, comprueba consentimiento de DM y caducidad al enviar y al abrir. Para una historia retirada o expirada se muestra un estado neutro sin la cita privada.

### E. Temas, stickers, plantillas y archivos

- Constructor de temas con color de acento, fondo, superficies, bordes, profundidad, familia tipográfica y variantes de burbujas. Previsualizar contraste en chat y lectura, deshacer antes de guardar y conservar un tema legible si falla un recurso. El tema personal es la base y el Entorno y Canal aportan tokens contextualizados. Accesibilidad, tamaño, contraste y movimiento de la cuenta receptora prevalecen sobre los efectos.
- Editor de stickers y packs de emotes con recorte, nombres accesibles, colección propia, guardados, recientes y vista previa. Los packs publicados tienen propietario, versión, visibilidad y herramientas de reporte. El catálogo y los recursos que ya existen en demo sirven para prototipos antes de habilitar compra o distribución.
- Plantillas de Entradas y de Smart Blocks con copia editable y atribución. La primera tabla ordenable permite probar los datos en vista previa y lectura. Los packs posteriores usan acciones declarativas versionadas (ordenar, filtrar, plegar y saltar a sección) con funcionamiento local. Los formularios compartidos requieren permisos de envío y lectura, moderación y exportación. Los niveles de Glow pueden ofrecer diseños adicionales con una vista previa legible para cualquiera que acceda a la Entrada.
- Compartir el selector de colores con el editor, burbujas y ajustes. Mantener HEX de seis dígitos como valor persistente. El mezclador usa tono, saturación y luminosidad. La paleta admite favoritos y un color medio de una imagen elegido en el dispositivo. Fondo y borde de texto usan el mismo selector, con contraste automático en lectura. Componer fondos, bordes y efectos como capas de presentación limitadas y reutilizables. Los diseños de dos o tres columnas se apilan cuando no hay ancho suficiente. Mantener orden lógico de lectura, escala de texto y margen para cambiar contraste y reducir animaciones.
- Medios privados por recurso con límites de tamaño, formato y dimensiones. Comprimir en dispositivo, subir con reintento y cancelación, servir miniaturas y URLs breves, y limpiar objetos huérfanos según una política de retención. Medir tamaño real, egress y latencia sobre Staging antes de abrir uploads a un piloto amplio. [Cuotas y latencia](BACKEND.md#peticiones-cuotas-y-latencia).

### F. Glow, Glow Up y tienda

- Diferenciar los dos planes en una vista de comparación accesible y en previsualizaciones de marcos, burbujas, fondos y recursos. Los pulsos y reflejos se reservan para elementos visibles y se detienen fuera de pantalla. El diseño de Glow y Glow Up funciona también con marco estático y contraste alto.
- Ordenar tienda y recursos por biblioteca propia, catálogo y packs. Mantener `VisualMode` separado de la suscripción. Para cobrar, usar derechos validados, restauración, caducidad y un registro transaccional. Probar de extremo a extremo antes de mostrar compra real. [Suscripciones](SUBSCRIPTIONS.md) · [Creación y LX](CREATION_AND_LX.md).

Orden de ejecución. A y el recorte público de C pueden avanzar en paralelo. B desbloquea los enlaces protegidos de C y las interacciones compartidas de D y E. E puede empezar con experiencias locales sobre el editor actual. La facturación de F requiere validar distribución y restauración. Google y correo de Staging, galería física, permisos y dos cuentas siguen siendo condiciones del piloto.

## 1. Reconstrucción de la interfaz

Implementado: base editorial compacta, acceso, bienvenida, Global, búsqueda, Entornos/Canales, chat, lectura, editor, perfil/identidades, actividad, ajustes y propuestas Glow. Navegación inferior contextual, modales secundarios, movimiento reducido y estados de fallo. [Mapa completo](EXPERIENCE_MAP.md).

El chat integra texto, citas, burbujas, emojis, stickers, imagen/archivo y grabación/reproducción local de audio. El editor permite formato de texto, tablas, listas, imágenes ajustables, vídeos y apoyos; biblioteca de borradores, plantillas y Smart Blocks. Incluye visibilidad local, roles, invitaciones, cola de revisión y tienda/monedero LX de demostración. [Alcance y contratos](CREATION_AND_LX.md).

Aceptación: revisar escritorio y móvil con controles útiles visibles; comprobar navegar → unirse → conversar → crear → guardar/reabrir → publicar. Registrar resultados en [QA](UI_QA.md). Exportar Android/iOS no equivale a probar el dispositivo.

La siguiente prueba de beta se centra en un recorrido completo con comunidades de temas distintos, por ejemplo una de estudio, una de anime y una de rol. La persona recién llegada encuentra un Entorno, entiende sus reglas, se une y envía un primer mensaje. Quien vuelve debe poder retomar el hilo y encontrar una Entrada anterior. Los criterios de salida incluyen probar el recorrido en móvil y escritorio con el servicio alojado y comprobar que las acciones de moderación y los cambios de pertenencia se reflejan en ambas cuentas.

El editor pasó las pruebas web de altura reducida, zoom, regreso a la posición de edición y publicación. En Android físico se probaron el teclado, la reapertura del borrador y la publicación en la demo al 160 %. Quedan la galería y repetir el recorrido con dos cuentas en un proyecto alojado. [QA del editor](UI_QA.md#editor-móvil-del-29-de-noviembre-de-2026).

## 2. Recorrido remoto fiable

Base existente: Auth, almacenamiento por cuenta, outbox transaccional y RPCs probados localmente. Un proyecto alojado de pruebas tiene el esquema, retornos web/nativos y una prueba de dos cuentas por API con Entradas, bloqueo y baja. Antes del piloto quedan el registro por correo con entrega, OAuth, el operador inicial, reconexión y cierre forzado en dispositivos, retención de caché y capacidad bajo tráfico representativo. El coste de los snapshots depende del volumen de contenido. [Backend](BACKEND.md) · [Offline first](OFFLINE_FIRST_STRATEGY.md).

## 3. Comunicación y archivos compartidos

Pendiente: upload remoto con cancelación/reintento y control de visibilidad, limpieza de medios, medios en mensajes directos, paginación de servidor y presencia. Los [avisos con la app cerrada](PUSH.md) están escritos y esperan sus credenciales. La UI local no implica que estos servicios existan. Voz multiusuario requiere WebRTC/SFU y flujo de permisos independiente.

## 4. Comunidades operativas

El propietario puede crear el Entorno y sus Canales, emitir invitaciones y revocarlas. Los miembros pueden intercambiar directos de texto según sus preferencias de privacidad. La consola de reportes permite decidir sobre Entradas dentro del ámbito autorizado y registra cada decisión. La baja de cuenta exige autenticación reciente y conserva las aportaciones ajenas. Las pruebas de entrega incluyen visibilidad tras revocar la pertenencia. [Contrato y límites](BACKEND.md).

Un Entorno tiene además roles propios, medidas graduadas con recurso, normas que se aceptan, filtros, votaciones, traspaso, herencia y cierre. [Gobierno](GOVERNANCE.md). Las edades y los avisos se aplican en toda la app. [Edad](AGE.md).

Quedan límites para las lecturas del servidor, pedir permiso antes de cargar una imagen de otro sitio, una comprobación de edad de verdad, su revisión legal y la política operativa de retención.

## 5. Contenido colaborativo

Hay estructuras de guía, ficha de rol y crónica, índice de secciones, fuentes, importación de formato clásico y borradores locales largos. Desde diciembre hay también comentarios, votos, cuestionarios, wiki por Entorno con revisión, estudio de aspecto y packs para reutilizar. Quedan la edición a la vez entre varias personas y un catálogo público de packs. La publicación de Entradas largas depende del contrato de paginación y del presupuesto de transferencia. [Cobertura de la referencia histórica](REFERENCES.md#amino-como-referencia-funcional).

## 6. Distribución y suscripciones

Arranque, editor y chat de la demostración comprobados en un teléfono con Android 17 y texto al 160 %. El [registro de QA](UI_QA.md) especifica el alcance de cada prueba. Pendiente: pruebas físicas de iOS y del recorrido remoto, firma/distribución EAS y publicación. Glow y Glow Up tienen estilos y simulación local de beneficios; las compras reales siguen deshabilitadas. Facturación, derechos en servidor y restauración deben validarse antes de activarlas.

El código es abierto, con AGPL-3.0. [Qué se publica y qué no](OPEN_SOURCE.md). Queda sumar las librerías nativas a la pantalla de licencias antes de distribuir la app.

## Integración de la maqueta ampliada

La navegación, catálogos, contenido LX, límites de apertura, moderación, privacidad y configuración de bots ya tienen flujos locales. Para producción se necesitan contratos de servidor con autorización por recurso, ledger transaccional, subida privada, coedición, recibos/presencia, WebRTC y bóveda de credenciales. La creación y operación de bots permanecerá reservada al propietario de Nhur. Detalles en [Conversaciones y bots](COMMUNICATION_AND_BOTS.md) y [Creación y LX](CREATION_AND_LX.md).
