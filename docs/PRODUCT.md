# Producto

## La promesa

**Nhur da un lugar a lo que te apasiona y a las personas con quienes quieres compartirlo.**

Es una red social de código abierto para comunidades de cualquier tema. Quien monta una decide cómo es y puede llevarse una copia de lo que ha construido.

Una conversación puede iniciar una amistad; una Entrada puede convertirse en la guía que todo un Entorno consulta. Nhur conecta ambos momentos y permite que cada comunidad construya su propia cultura.

## Para quién

Para comunidades que ya tienen algo que compartir, sea lo que sea. Un grupo de estudio puede reunir apuntes y contestar dudas. Un club de anime puede comentar episodios y ordenar sus teorías. Gente que dibuja puede enseñar procesos y proponer retos. Un grupo de rol puede separar la conversación, las escenas y las fichas. Una afición pequeña puede guardar recursos que se perderían en un chat general. Cada Entorno decide sus reglas y su manera de recibir a quien llega.

El rol es uno de esos usos y tiene herramientas propias: Máscaras, narración, acciones y dados. Son opciones de un Canal. Quien monta otra cosa no tiene que encontrárselas ni entenderlas para usar Nhur.

Al diseñar una función compartida, pruébala con dos comunidades muy distintas, por ejemplo una de estudio y una de rol. Si solo tiene sentido en una, es una opción de esa comunidad.

## Primera prueba

La primera prueba de producto será con pocos Entornos activos. Una persona nueva debe poder entender de qué va cada uno, leer sus reglas, encontrar un Canal y participar con la identidad que ha elegido. Una persona que regresa debe poder encontrar una conversación o una Entrada útil sin volver a preguntar dónde estaba.

## Global → Entornos → Canales

**Global** es la puerta de entrada. Permite descubrir Entornos y Entradas públicas y volver a los temas que sigues. Para la beta, el nombre, la descripción y unas reglas legibles deben explicar por qué entrar. Las recomendaciones personalizadas quedan para una etapa posterior.

**Entornos** son los lugares que las comunidades hacen suyos: portada, descripción, reglas, identidad visual, miembros, roles y Canales. Un Entorno público es descubrible; uno no listado requiere enlace; uno privado requiere acceso. No listado no equivale a privado.

**Canales** organizan la conversación. Al abrir uno, el chat debe dar prioridad a los mensajes, al contexto y al compositor. Las citas, las Máscaras y los recursos ayudan a entender quién habla y a qué responde. Un Canal de ilustración puede reunir conversaciones sobre técnicas y un Canal narrativo puede reunir escenas y fichas. La voz multiusuario está pendiente.

**Entradas** conservan lo que se crea. Se componen de **Smart Blocks**: primero texto, imágenes, separadores y contenedores; después plantillas y elementos interactivos controlados. Los mensajes de chat siguen siendo mensajes. Las Entradas tienen borrador, autor, contexto y visibilidad.

## Identidad contextual

Una cuenta mantiene un perfil global. En cada Entorno puede adoptar una identidad local. Dentro de un Canal, una **Máscara** permite un nombre y avatar contextual. La usan sobre todo los Canales de rol.

La interfaz debe mostrar con qué identidad se participa antes de enviar o publicar. Una Máscara no cambia los permisos de la cuenta ni promete anonimato frente a moderación. El diseño de investigación y acceso a datos de moderación debe limitarse por rol y auditarse.

## Visibilidad y confianza

La pertenencia y las capacidades se comprueban en el backend. Los roles de moderación son independientes de las suscripciones.

El contenido de un Canal privado nunca se expone en Global por cambiar una etiqueta. Compartir hacia un contexto más amplio requiere permiso, consentimiento explícito y revisión de identidad, adjuntos y menciones. Bloqueo, silencio, reporte y herramientas básicas de moderación pertenecen al MVP.

Las sesiones y cachés se aíslan por cuenta. La experiencia offline solo ofrece contenido previamente disponible y permitido; las revocaciones se aplican al reconectar. El roadmap exige definir y probar la política de retención antes de una beta privada.

## Primer recorrido que debe funcionar

1. Entrar con una cuenta y elegir nombre y avatar globales.
2. Descubrir un Entorno público en Global.
3. Leer sus reglas, unirse y elegir una identidad local.
4. Entrar en un Canal, leer una Entrada y conversar.
5. Crear un borrador, cerrar la app y recuperarlo sin conexión.
6. Publicar al reconectar y ver la confirmación del servidor.
7. Reportar contenido o bloquear a otra cuenta.

## Alcance por etapas

El MVP valida pertenencia, conversación y contenido persistente. Incluye sesión, Entornos, Canales de texto, Entradas básicas, identidades locales, moderación y sincronización observable.

La demostración local permite recorrer la interfaz sin servicios alojados. Las pruebas locales con backend cubren el alta, la pertenencia, la publicación y los directos de texto con consentimiento. Para hablar de beta conectada aún faltan la validación en un entorno alojado, una prueba con participantes reales y la distribución en dispositivos. Los adjuntos compartidos, la voz multiusuario, las notificaciones push y los cobros siguen pendientes. [Estado y validación](../PROGRESS.md)

## Lenguaje canónico

La interfaz inicial y el contenido comercial se escriben en español. El código conserva nombres de dominio en inglés:

- **Global** → `Global`.
- **Entorno / Entornos** → `Space / Spaces`.
- **Canal / Canales** → `Channel / Channels`.
- **Entrada / Entradas** → `Entry / Entries`.
- **Máscara / Máscaras** → `ChannelMask / Masks`.
- **Smart Blocks** → `Block`.

“Comunidad” describe a las personas; “Entorno” nombra el lugar en la interfaz. Evitar “servidores” o “grupos” como nombres de Entornos y “posts” como nombre de Entradas. No traducir identificadores, tablas o contratos existentes por motivos de marketing.

## Señales de que funciona

Observar activación (unirse y participar), retorno a un mismo Entorno, conversaciones con respuesta, creación y consulta de Entradas, tiempo de resolución de reportes y éxito de sincronización. Son hipótesis de medición; no hay analítica de producción integrada ni objetivos numéricos inventados.
