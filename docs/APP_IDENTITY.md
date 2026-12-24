# Identidad de la aplicación

Nombre visible: **Nhur**. Slug y esquema de enlaces: `nhur`. Identificador elegido para Android e iOS: `com.calinrus.nhur`. Es una decisión del proyecto, no una afirmación de que exista una ficha registrada en las tiendas. Validarlo antes de la primera publicación; después forma parte de la identidad permanente de la app.

## Recursos propios

La fuente editable del símbolo y sus exportaciones están en [assets/brand](../apps/expo/assets/brand). La marca editorial usa una N geométrica con una diagonal recortada. El wordmark de interfaz usa `nhur.` y Outfit; el nombre de instalación sigue siendo Nhur.

- [Icono](../apps/expo/assets/brand/nhur-icon.png): 1024 × 1024, fondo opaco, sin esquinas precortadas; Android clásico e iOS.
- [Primer plano adaptativo](../apps/expo/assets/brand/nhur-adaptive.png): 1024 × 1024 con transparencia y margen para las máscaras de Android.
- [Monocromo](../apps/expo/assets/brand/nhur-monochrome.png): silueta blanca con alfa para iconos temáticos de Android.
- [Avisos](../apps/expo/assets/brand/nhur-notice.png): la misma silueta, 96 × 96. Android la pinta de un solo color.
- [Splash](../apps/expo/assets/brand/nhur-splash.png): símbolo transparente de 512 × 512, fondo nativo grafito, ancho configurado de 148.
- [Favicon](../apps/expo/assets/brand/nhur-favicon.png): 64 × 64.
- Portadas: ilustraciones generadas, en `apps/expo/assets/covers/`. [Origen](../apps/expo/assets/brand/ARTWORK.md).
- Audio de muestra: `apps/expo/assets/audio/preview.wav`, tres tonos sintetizados para probar la nota de voz; no contiene grabaciones de personas.

`npm run brand:generate` exporta los recursos vectoriales de forma reproducible con Sharp. El script es la fuente de geometría y paleta; genera también SVG editables. No modifica la ilustración generada. La generación no necesita cuentas ni secretos.

## Android

[app.json](../apps/expo/app.json) configura paquete, versión inicial 1, nombre, icono adaptativo/monocromo, modo oscuro, esquema `nhur://`, teclado en resize y gesto predictivo de volver. No se fuerzan versiones SDK: Expo 57 define sus niveles compatibles. Los permisos antiguos de almacenamiento siguen bloqueados. El micrófono se solicita al iniciar una nota de voz; no se habilita grabación en segundo plano. La selección de imágenes usa el selector del sistema. La cámara se pide al elegir «Cámara» en el chat. El permiso de avisos, al salir de la primera conversación en la que alguien te habla ([cuáles](PUSH.md)).

El splash y los iconos se verifican en una build instalada, no solo en Expo Go. Los recursos nuevos requieren reconstruir la app; reiniciar Metro no cambia el lanzador del dispositivo.

## iOS y web

iOS usa el icono PNG propio, bundle ID elegido, buildNumber 1 y soporte de iPad. Web usa favicon propio, título y metadatos Nhur, idioma español, fondo oscuro y rutas estáticas. No hay una app de escritorio instalable.

## Qué falta para distribución

Vincular cuenta/proyecto EAS reales, firmar, probar launcher/splash/teclado/back en dispositivos, completar ficha de tienda y publicar. La exportación de bundles y la inspección de configuración nativa no sustituyen esas pruebas. [Configuración EAS](CI_CD.md).

## Referencias

- [Configuración Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/config/app/)
- [Splash screen SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/splash-screen/)
- [HTML estático de Expo Router](https://docs.expo.dev/router/web/static-rendering/)

Outfit se distribuye a través de `@expo-google-fonts/outfit` bajo SIL Open Font License 1.1; su licencia acompaña al paquete. Solo se empaquetan los pesos usados, sin cargar fuentes desde un servicio externo.

## Privacidad de Android

El manifiesto desactiva la copia automática de datos de la aplicación para que las cachés por cuenta y los adjuntos locales queden fuera de Android Auto Backup. Los borradores que solo existen en ese dispositivo se pierden al desinstalar. La compilación también excluye el permiso de superposición de ventanas.
