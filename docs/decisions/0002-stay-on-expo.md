# 0002. Seguir en Expo y rehacer datos, chat e interfaz

Fecha: 23 de diciembre de 2026. Estado: aceptada.

## Contexto

Nhur se sentía pesada y plana. Se valoró empezar de cero en Rust, animados por el anuncio de Discord de noviembre de 2026: [clientes nuevos en Rust](https://www.infoq.com/news/2026/11/discord-rust-rewrite-gpui-zed/), con GPUI en escritorio y pantallas nativas sobre un núcleo común en móvil.

## Decisión

Seguir con Expo y TypeScript. Rehacer el almacén local, el chat y la interfaz.

- La lentitud venía del diseño. Todo el estado era un JSON en una fila que se leía, validaba y reescribía entero en cada cambio: 28,6 ms con 5.000 mensajes en el equipo de desarrollo. Con una fila por entidad son 0,75 ms.
- Ninguna interfaz en Rust cubre hoy Android, iOS y web. GPUI no admite Android y en iOS es experimental. Reescribir en Rust obligaría a mantener tres.
- El dominio, los permisos y las pruebas ya existían y seguían siendo válidos.

## Cuándo revisarla

Rust puede entrar como núcleo, sin cambiar las pantallas, si una medida en un teléfono señala al almacén, la sincronización o el cifrado. El almacén está detrás de `SocialLocalStore` y [uniffi-bindgen-react-native](https://github.com/jhugman/uniffi-bindgen-react-native) genera el puente para Android, iOS y web. Si lo que falla es el desplazamiento del chat, el primer paso es una lista nativa.
