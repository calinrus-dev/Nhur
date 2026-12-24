# Creación, personalización y LX

Revisión: 2026-11-29. La economía y las suscripciones siguen en demostración local.

## Personalización

Nueve acentos: piedra, cian, violeta, rosa, ámbar, menta, azul, coral y lima. El acento del Canal prevalece sobre el del Entorno y este sobre el global. La base usa grafito y blanco roto. Chats ofrece nueve diseños de burbuja, cuatro fuentes y vista previa entrante y saliente en Ajustes. La elección se guarda por cuenta en el dispositivo.

Glow usa un marco vectorial y un halo suave. Glow Up ofrece Prisma con doble trazo y reflejo en el modo Inmersivo. Los avatares pequeños usan un borde estático. Reducir movimiento en el sistema o en Nhur conserva el marco y apaga la iluminación animada. La selección visual queda disponible como vista previa de perfil y sigue sin validar derechos de suscripción.

## Borradores y plantillas

El editor conserva el guardado automático y añade guardar borrador explícitamente. La biblioteca permite buscar, continuar, duplicar, archivar y restaurar. Los borradores archivados no aparecen como trabajo activo. Plantillas personales: crear vacía, guardar desde el editor o una Entrada propia, editar y usar como copia independiente. Una Entrada ajena solo ofrece reutilización cuando su autor la publica como plantilla y el lector tiene acceso y, si procede, la ha desbloqueado.

Los Smart Blocks pueden guardarse individualmente. La biblioteca incluye nota, checklist, tabla y encuesta iniciales. El chat permite adjuntar bloques y plantillas completos y ligeros, con hasta diez bloques y el presupuesto existente de 2.000 caracteres por mensaje. Los apoyos permanecen en Entradas para conservar un receptor identificable.

## Formato

Texto con tamaño, negrita, cursiva, subrayado, tachado, color y cuatro alineaciones. Las selecciones admiten marcas de negrita/cursiva/subrayado/tachado; los cambios de tamaño y alineación afectan al párrafo. El campo de edición mantiene una vista de las selecciones con formato, además de la vista previa completa. Listas, checklist, tablas de hasta 20 × 8, citas, encuestas, avisos, código, separadores, imagen HTTPS con ancho/proporción y vídeo YouTube/Vimeo. En web el vídeo se carga al pulsar; en nativo abre el proveedor. No se ha verificado reproducción en un dispositivo físico.

El chat ofrece negrita/cursiva del mensaje, tamaños 14/18/22 y listas. Los mensajes anteriores siguen siendo legibles.

Las Entradas admiten estilos de párrafo, entradilla, sección, subsección y pie, fuentes Outfit, sistema, serif y monoespaciada, y color por selección. Las estructuras Guía, Ficha de rol y Crónica son bloques editables. Una lectura con varias secciones contiene un índice. Pegar formato convierte indicadores al inicio de línea como `[BC]` en formato editable y conserva los códigos desconocidos como texto. Un borrador admite 100.000 caracteres serializados y la publicación mantiene 12.000. El editor avisa cuando se exceden los límites.

En móvil, Texto e Imagen están al alcance del pulgar. Más bloques agrupa texto y estructura, medios y enlaces, y participación, con objetivos táctiles de al menos 44 px. Una imagen puede venir de la galería y quedar en el borrador del dispositivo, con tirador de ancho, cuatro proporciones, encuadre completo o de relleno, texto alternativo y pie de foto. El selector limita la foto a 10 MB y 24 megapíxeles. Para publicar se requiere un enlace HTTPS y se conserva el encuadre ya elegido. La subida compartida a un almacén de archivos sigue pendiente.

## Visibilidad y gestión

Antes de publicar se revisan destino, tipo Entrada/plantilla, audiencia y precio opcional LX. Audiencias: Global, miembros del Entorno y Canal. Promocionar contenido de un Entorno público en Global requiere propiedad, moderación o un rol con permiso explícito. Un Entorno privado no se promociona y un Canal con invitación mantiene su contenido dentro del Canal. El acceso se comprueba también al abrir la Entrada directamente.

Gestión local: icono, portada, acento, disposición de Entradas, bienvenida, reglas, roles/asignaciones, moderadores, visibilidad, acceso del Canal y coste por imagen. Los roles no proceden de la suscripción. Solo el propietario modifica la lista de moderadores. El modo lento y el filtro de enlaces se aplican a participantes; la revisión previa crea una cola y mantiene el contenido pendiente fuera del feed público. Moderadores pueden aprobar u ocultar.

Las invitaciones locales tienen código, destino Entorno/Canal, caducidad, límite de usos, revocación y registro de incorporaciones. El canje es idempotente por cuenta y comprueba caducidad/capacidad/acceso. En cuentas conectadas las invitaciones se emiten para el Entorno y se verifican en servidor. Los códigos locales pertenecen a la demostración. [Invitaciones de Entorno](BACKEND.md).

## Economía LX

**LX** es el nombre y símbolo. No es un criptoactivo ni una moneda de una red blockchain. La apariencia de ficha metálica es visual. Cada almacén de demostración comienza con 100 LX.

Tienda local: burbujas Órbita/Cristal/Brasa, packs Nocturno/Gestos y plantillas de personaje/proyecto. Comprar añade a la colección y registra el gasto en la misma actualización; equipar una burbuja requiere poseerla. Cada mensaje conserva la burbuja con la que se envió, y la ven los demás. Los packs aparecen en el selector del chat y las plantillas compradas en la biblioteca. Recargas 100/550/1.200 LX tienen simulación separada; la compra real permanece deshabilitada sin proveedor/precio.

| Regla de prueba | Igual para todo el mundo |
| --- | --- |
| Publicación única | 5 LX |
| Visitante único simulado | 1 LX |
| Recibir apoyos mediante bloque | Sí, desde los 18 años |
| Comisión de desbloqueo y de imagen con coste | 10 % |

Desde el 24 de diciembre de 2026 el plan no cambia ninguna de estas reglas: lo que se paga es cosmético. Las cuentas de menores no compran, no venden y no reciben apoyos.

Estos valores sirven para probar la experiencia, no son precios ni promesas de rentabilidad. No se acreditan visitas reales: el monedero permite simular un visitante fijo y un recibo impide volver a contarlo. Publicaciones pendientes de revisión no generan la recompensa automática. Los servicios reales deberán verificar eventos y prevenir abuso antes de otorgar saldo.

Desbloquear una Entrada conserva sus restricciones de Entorno/Canal. El precio incluye la comisión; esta se registra como retirada de circulación, sin añadirla al cobro. Los cálculos usan enteros de centésimas de LX. El débito de imágenes y el mensaje se guardan juntos; si falta saldo no se conserva el envío. Los reintentos no vuelven a cobrar. Los apoyos derivan el receptor del autor, rechazan autoapoyos y tienen referencia idempotente.

El monedero reúne apoyos, compras, recargas, recompensas y comisiones. El perfil propio y la navegación muestran el contador. Las señales de Entrada son «Me inspira», «Me sirve» y «Quiero explorar», persistidas por cuenta local; no se inventan contadores de otras personas.

## Límites y contrato remoto

Plantillas, preferencias, inventario, saldo, invitaciones de demostración y políticas avanzadas están en el almacenamiento local por cuenta. Los nuevos campos son opcionales en el esquema existente: se conservan cachés, borradores y outbox previos. El refresco remoto no puede sobrescribir campos propiedad del dispositivo.

El contrato remoto transporta audiencia, categoría, etiquetas, formato y portada. No transporta plantillas compartidas, colaboraciones, precio o suscripción. La cola rechaza esos metadatos para cuentas conectadas en vez de publicar con una visibilidad distinta. El control visual de desbloqueo es una demostración: la protección real del cuerpo debe ocurrir al leer desde servidor. Tampoco se presenta una selección local de Glow como compra validada.

Pendiente de servicio: catálogo/precios aprobados, cobros/recibos/restauración, ledger de doble entrada y saldos autoritativos, derechos de plan, transacciones entre cuentas, recompensas verificadas, contenido protegido entregado tras autorización, permisos avanzados por Canal, auditoría de sanciones a miembros y uploads. No existen retirada, conversión monetaria ni rendimiento económico prometido.

## Mensajes, acceso y edición

La maqueta local permite precio por mensaje, límite de 1–100 aperturas por persona y caducidad desde el envío. Se aplica al contenedor completo, incluidos texto, imágenes, audios y Smart Blocks. Cerrar el contenido consume una apertura; al recargar se conserva el contador. Los autores conservan acceso a su propio contenido. Las vistas de archivos y las previsualizaciones respetan esos mismos controles. No es protección contra capturas, extracción de la caché ni copia por parte del receptor; un servicio real necesita entrega autorizada y objetos privados en servidor.

Los mensajes propios se editan conservando ID y hora de envío y mostrando la hora de edición. La eliminación manual permite restaurar; la caducidad limpia el cuerpo y la copia de restauración local. Moderación puede retirar mensajes inferiores en jerarquía con motivo. Respuestas, seis reacciones y detalles de lectura están disponibles. Solo se generan recibos de la cuenta actual para mensajes visibles, libres y no limitados; los limitados generan recibo al revelarse. No se inventan lectores ni horas de otras cuentas.

## Catálogo y colaboración

Cada Entorno puede definir hasta veinte categorías y destacar Entradas. Las Entradas incluyen categoría, etiquetas, marco de portada y hasta doce colaboradores, con papel de editor o revisor. Los editores pueden cambiar contenido, conservando autor, audiencia, precio y colaboradores del original. Las revisiones usan una versión esperada y rechazan actualizaciones obsoletas. La interfaz prepara esa configuración local; la coedición simultánea, la aceptación de invitaciones y la sincronización entre cuentas siguen pendientes.

El buscador filtra por Entorno, categoría, fecha y orden, con vistas de Entradas, personas, imágenes y Entornos. Las menciones y etiquetas enlazan a búsquedas. El índice local excluye contenido de bloques y Entradas sin desbloquear, y respeta la visibilidad de los originales.
