# Glow y Glow Up

## Decisión confirmada

Nhur tendrá **dos suscripciones: Glow y Glow Up**, junto a una experiencia gratuita. Gratis es el estado sin suscripción; no es una tercera suscripción. Los planes no cambian la pertenencia, los roles ni los permisos de un Entorno.

## Propuesta de valor inicial

**Nhur gratis:** descubrir Entornos, unirse, conversar, crear Entradas básicas, usar identidades contextuales y acceder a privacidad, seguridad y accesibilidad.

**Glow:** personalización adicional de perfil e identidad: temas guardados, marcos, estilos de conversación y una selección ampliada de recursos visuales.

**Glow Up:** incluye Glow y añade creación visual avanzada: efectos, composiciones, más herramientas del futuro Studio y recursos de expresión más elaborados.

Esta distribución es una propuesta de trabajo. Precios, periodicidad, límites de almacenamiento, catálogo, pruebas y disponibilidad regional están pendientes de definición. No prometer uso ilimitado.

## Reglas de producto

- Nunca cobrar por bloquear, reportar, controlar privacidad o reducir movimiento.
- Las identidades contextuales básicas forman parte de Nhur.
- Comprar no concede moderación ni promoción automática en Global.
- Leer contenido creado con cosméticos no exige suscripción.
- Al expirar, conservar contenido y borradores; aplicar una presentación gratuita cuando corresponda. No borrar creaciones.
- El modo visual se elige por preferencia, accesibilidad y capacidad del dispositivo, con independencia del plan.

## Contrato técnico inicial

`SubscriptionPlan` contiene `free`, `glow` y `glow_up` en [el dominio](../packages/domain/src/entities/subscription.ts). Los dos últimos son planes de pago. `VisualMode` vive en la UI y contiene `reduced`, `balanced` e `immersive`. Ninguno representa permisos.

El cliente nunca convierte una selección de UI o un valor en almacenamiento local en una compra validada. Cuando se implemente el cobro, un servicio de backend verificará derechos de acceso, expiración, reembolsos y restauración. Las capacidades gratuitas seguirán disponibles ante errores.

## Antes de activar compras

Definir proveedor, catálogo y precios; modelar estados de compra y renovación; validar eventos repetidos e idempotencia; probar restauración, cancelación, expiración y cambios de cuenta; publicar condiciones y soporte; revisar las reglas vigentes de las tiendas en ese momento.

No existe integración de facturación, validación de recibos ni paywall funcional en esta base.


## Prototipo visual y economía local

Glow enciende el borde de lo que escribe su autor, en burbujas y Entradas, y da más estilos de nombre, marco y aura. Glow Up añade luz en movimiento y los estilos exclusivos. Ambos pueden probarse localmente, sin constituir compra. La tienda incluye una selección explícita de plan de demostración para verse con él. Un plan solo cambia el aspecto: lo que se gana, la comisión y poder recibir apoyos son iguales para todo el mundo. Los parámetros de ensayo y sus fronteras se documentan en [Creación y LX](CREATION_AND_LX.md). No hay catálogo/precio de dinero real aprobado ni verificación de recibos. Las herramientas básicas de escritura siguen disponibles sin plan.
