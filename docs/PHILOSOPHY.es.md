# Por qué existe Nhur

[English](PHILOSOPHY.md)

Aprendí a escribir haciendo rol en Amino. Montaba mundos, redactaba normas, llevaba comunidades y contestaba turnos largos con gente que se tomaba sus personajes tan en serio como yo. Todavía hablo con personas que conocí allí.

En diciembre de 2025 Amino cerró. No tuvimos una forma decente de sacar lo que habíamos escrito: wikis, fichas, historias, conversaciones de años. Dependía todo de una empresa y la empresa apagó los servidores.

Amino también tenía problemas serios. Había moderación arbitraria, rincones muy mal llevados y gente muy joven con poca protección. No quiero reconstruir eso. Quiero que una comunidad vuelva a tener casa propia y que esta vez se pueda llevar sus cosas si la casa falla. Que alguien pueda fallar me incluye a mí, y por eso el código es abierto.

Yo venía del rol, pero Nhur es para cualquier comunidad. El rol tiene sus herramientas, y quien quiera montar un sitio para estudiar, hablar de música o enseñar lo que dibuja tiene que poder hacerlo sin sentir que ha entrado en la app de otra gente.

Abajo está lo que promete Nhur, dónde se comprueba y qué no se cumple todavía. Revisado el 24 de diciembre de 2026. Si el código contradice esta página, es un fallo y se puede denunciar como tal. «Hoy» significa que está en el repositorio: las reglas más recientes del servidor tienen pruebas automáticas y se han usado en un servicio alojado con cuentas de prueba, pero todavía no con personas reales.

## Tu comunidad es tuya

Quien construye un Entorno tiene que poder irse con él: wiki, Entradas, normas, roles y aspecto, en un formato que otra herramienta pueda leer. Cada persona, además, con lo suyo.

**Hoy:** puedes guardar una copia de un Entorno, un Canal, un chat, una Entrada, una wiki, una Máscara o tu cuenta. Sale en dos versiones: una para leer, que se abre sin conexión, y otra como datos, en un [formato documentado](ARCHIVE_FORMAT.md) que cualquier herramienta puede leer. Con esa copia se levanta otro Entorno, aquí o en [tu propia instancia](SELF_HOSTING.md). Un Canal se puede mudar o convertir en Entorno. La propiedad se traspasa, se nombra a quien hereda y no se puede borrar una cuenta que dejaría un Entorno sin nadie ([reglas](../packages/domain/src/governance/ownership.ts)).

**Falta:** probar copias muy grandes en un teléfono modesto. El registro no se abre hasta que cualquiera pueda llevarse lo suyo entero.

## Un personaje no esconde a quien lo lleva

Puedes ser una persona en Global, otra en un Entorno de dibujo y un mercenario retirado en un Canal de rol. Las Máscaras son para jugar. Quien responde es siempre la cuenta.

**Hoy:** cada mensaje con Máscara conserva la cuenta que lo envió, y al tocar el avatar se abre su perfil en ese Entorno. Las sanciones y los bloqueos caen sobre la cuenta. Cambiar de Máscara no da permisos ([permisos en el servidor](../supabase/migrations/202612230013_community_permissions.sql)).

**Límite:** esto no es anonimato. Quien comparte Entorno contigo puede ver qué cuenta hay detrás de una Máscara.

## Personalizar no es pagar por existir

Tener una cara propia no puede costar dinero. Tampoco leer, escribir, crear un Entorno o cambiar su aspecto.

**Hoy:** los 24 temas de Entorno, las Máscaras y sus fichas no dependen de ningún plan. En el perfil hay estilos de nombre, marcos y auras gratis; otros piden Glow o Glow Up ([la lista completa](../packages/domain/src/identity/cosmetics.ts)). El nivel de efectos visuales es una preferencia aparte y reducir el movimiento está al alcance de cualquiera.

**Sin decidir:** el reparto entre lo gratuito y lo de pago puede cambiar antes de que haya compras. No cambiará lo del párrafo de arriba.

## Sabes por qué ves lo que ves

Un orden recomendado es útil si se puede leer y se puede apagar.

**Hoy:** «Para ti» suma seis cosas: lo reciente, a quién sigues, dónde participas, las etiquetas que te gustan, los sitios donde comentas y lo que ha gustado a otras personas. En el menú de cada Entrada pone por qué te ha salido, y desde ahí puedes pedir menos de esa persona o de esa etiqueta. Los pesos están escritos en [un solo fichero](../packages/domain/src/content/feed.ts) y la cuenta se hace en tu dispositivo. Al lado hay «Siguiendo» y «Recientes», que van por fecha.

## Lo que se paga es cosmético

Glow y Glow Up son para quien quiera más brillo. Pagar no da poder sobre nadie: ni permisos, ni moderación, ni mejor sitio en Global. Bloquear, denunciar, la privacidad y la accesibilidad no se cobran.

**Hoy:** no hay ningún cobro real. El orden de Global no mira el plan y los permisos tampoco. La economía de prueba con LX tiene las mismas reglas para todo el mundo: lo que se gana, la comisión y poder recibir apoyos no dependen del plan ([reglas](../packages/domain/src/social/economy.ts)).

## Moderar es dar un motivo

Si te retiran algo, tienes que saber por qué y poder pedir que otra persona lo revise.

**Hoy:** toda medida lleva la norma, el motivo y hasta cuándo dura, y la persona afectada lo lee, también si se retira un mensaje de chat. No ve quién lo decidió, para evitar represalias. Puede recurrir una vez, y contesta alguien distinto de quien actuó. Si se retira la medida, todo vuelve a su sitio. Nadie decide sobre lo suyo ni sobre alguien de su rango o superior. Los miembros ven en un registro qué medidas se toman, sin nombres. Los filtros automáticos retienen o avisan, nunca expulsan ([cómo funciona](GOVERNANCE.md)).

**Falta:** decidir quién atiende los recursos contra la propiedad de un Entorno.

## Privacidad sin tener que buscarla

La opción que protege debería ser la que viene puesta.

**Hoy:** en una cuenta conectada solo puede escribirte por directo quien ya tiene una conversación contigo, hasta que tú lo abras. En una cuenta nueva, estar en línea y haber leído un mensaje solo se ven en los directos ([valores iniciales](../packages/domain/src/safety/privacy.ts)). Un bloqueo corta en los dos sentidos. La analítica y el envío de fallos vienen apagados, y una compilación de producción se niega a construirse con ellos encendidos ([comprobación](../apps/expo/app.config.js)). Los archivos son privados y se ven con enlaces que caducan. Puedes borrar tu cuenta desde la app.

**Límites:** un Entorno nuevo empieza abierto a cualquiera, y eso se elige en la misma pantalla en la que se crea. Los mensajes no van cifrados de extremo a extremo: quien administra la base de datos puede leerlos, y si algún día cambia lo diré aquí. Si enciendes los avisos con la app cerrada, su texto pasa por Expo y por Google o Apple. Vienen apagados y lo que está tapado no viaja ([detalle](PUSH.md)).

## Cuidado con la gente joven

A Amino entré siendo un crío. A Nhur también querrán entrar menores, y hacer como que no pasa sería la peor respuesta.

**Hoy:** la edad mínima es 14 años y se pregunta la fecha de nacimiento sin decir qué hace falta contestar. Nadie más la ve. Decir que eres mayor no abre nada para adultos: para eso hay que comprobarlo. Un menor empieza con el perfil, los directos y la presencia cerrados a desconocidos, sin compras y sin avisos de noche. Cualquier cosa se puede marcar con su edad y su motivo, y lo que no te toca ni aparece ni deja pistas. Las denuncias urgentes van primero y enseñan a quién llamar ([edad y avisos](AGE.md), [seguridad infantil](CHILD_SAFETY.md)).

**Falta:** no hay una forma real de comprobar la edad, así que lo de adultos está cerrado para todas las cuentas. Falta la revisión legal, y saber quién contesta cuando se pide corregir una fecha. El contenido sexual explícito no se admite. Nhur no se abre al público hasta que esto esté resuelto.

## Lo que no voy a hacer

- Cobrar por bloquear, denunciar, tener privacidad o reducir el movimiento.
- Vender permisos de moderación o posiciones en Global.
- Borrar lo que has creado porque se te acabe una suscripción.
- Dejar que un bot sancione a alguien sin que lo revise una persona.
- Llamar terminada a una función que solo es una maqueta. El estado real está en [PROGRESS](../PROGRESS.md).

## Si no te fías

Haces bien. El código es [AGPL](../LICENSE): puedes leerlo, cambiarlo y montar tu instancia, y quien ofrezca una versión modificada por red tiene que enseñar la suya. Lo que se queda privado y el motivo están en [Código abierto](OPEN_SOURCE.md).
