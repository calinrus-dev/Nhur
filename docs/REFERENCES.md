# Referencias de origen

Nhur parte de dos prototipos propios en Flutter, Glow y Glow Design, que no son públicos. Son referencias de intención y diseño: Nhur se implementa en Expo y no depende de sus paquetes.

- **De Glow** se conservan Global, los Entornos, los Canales, las Entradas, los Smart Blocks y la identidad según el sitio. La promesa de funcionar entera sin conexión se cambió por un contrato claro de caché, borradores y sincronización.
- **De Glow Design** se conserva la separación entre tema, efectos e interfaz, los colores por función, la herencia por contexto y ajustar los efectos a lo que aguanta el dispositivo.
- **Se redefinen los nombres.** Glow y Glow Up son las dos suscripciones. Los niveles de luz se llaman Calma, Equilibrio e Inmersivo y son gratis.

## Decisiones de Nhur

[Producto](PRODUCT.md), [Suscripciones](SUBSCRIPTIONS.md) y [Diseño](DESIGN_SYSTEM.md) son la fuente de verdad actual.

## Amino como referencia funcional

Comparativa del 29 de noviembre de 2026. El menú histórico documentado incluía blog, wiki, pregunta, imagen, enlace, encuesta, quiz, chat público y borrador. La ficha publicada por el desarrollador añadía vídeo y directos. El estudio de una comunidad documentó categorías, destacados, interacción, reputación y dificultades con tipografía y organización del texto. El equipo de Amino describió también chat de voz y vídeo, salas para ver vídeo juntos y configuración por comunidad. [Capturas del menú histórico](https://d6f80df0f74c009464c9-d6b060a1abde071202f580faafb27b4b.ssl.cf2.rackcdn.com/uploaded/a/0e7500922_1530107229_amino-apps-content.pdf) · [Ficha histórica de la app](https://appshunter.io/ios/app/1115565187) · [Estudio de uso](https://pdf.blucher.com.br/designproceedings/9cidi/1.0047.pdf) · [Entrevista al equipo](https://techcrunch.com/2018/06/12/amino-series-c/).

| Área | Cobertura comprobable en Nhur | Trabajo por cerrar |
| --- | --- | --- |
| Blog, borradores, imágenes y enlaces | Editor por bloques con formato de selección, fuentes, tablas, medios, separadores, vistas previas y borradores locales. Publicación de Entradas disponible con backend conectado. | Subida de medios a almacenamiento privado, edición remota y un presupuesto de publicación adecuado para Entradas extensas. |
| Wikis, guías y fichas | Estructuras editables, plantillas, secciones con índice en lectura y colaboradores en la experiencia local. | Biblioteca wiki por Entorno, relaciones entre fichas, propuesta de revisión, historial compartido y exportación de contenido propio. |
| Preguntas, respuestas, encuestas y quizzes | Una Entrada puede enlazar al chat del Canal y puede incorporar una encuesta con voto local. | Hilos por Entrada, pregunta con respuesta marcada, votos persistentes, quizzes con puntuación y resultados accesibles. |
| Descubrir, categorías y destacados | Global, búsqueda, pertenencias, catálogo e invitaciones privadas. Ajustes de categorías y destacados disponibles localmente. | Editar catálogo y orden en servidor, paginar feed e historial, recomendaciones y directorio temático. |
| Chats, mensajes directos y personalización | Canales de texto, directos con consentimiento, bloqueos, burbujas, tipografías y stickers locales. | Reacciones, edición, multimedia y recibos compartidos, presencia, notificaciones, canales con permisos propios y burbujas personalizadas por contexto visibles para otros. |
| Voz, vídeo, salas de proyección, historias y directos | Vídeos enlazados en Entradas y grabación de audio local. | Voz y vídeo entre personas, reproducción sincronizada, historias y streaming con controles de privacidad y moderación. |
| Identidad, roles y herramientas de gestión | Perfil, Máscaras, reglas, invitaciones, propietarios y revisión de reportes. Varias opciones de rol y personalización tienen flujo local. | Roles y sanciones con permisos remotos, traspaso de propiedad, revisión de wikis y apelaciones. |
| Comunidad, check-ins y economía | Guardados y biblioteca locales. LX, Glow y Glow Up tienen experiencia de demostración. | Eventos y retos con participación compartida, reputación y check-ins verificables, colección de marcos y stickers, cobros y derechos de suscripción. |

El primer bloque de trabajo es publicación y conversación con dos cuentas reales. El segundo es convertir las fichas y guías en una biblioteca compartida, con hilos, encuestas y quizzes persistentes. Los medios, la voz y los directos dependen de tener permisos por recurso y herramientas para moderarlos. Cada fila se cierra con una prueba de uso en web y móvil y, cuando comparte datos, con dos cuentas. [Roadmap](ROADMAP.md) · [Alcance de creación](CREATION_AND_LX.md) · [Backend](BACKEND.md).
