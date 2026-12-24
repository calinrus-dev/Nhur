# Edad y contenido con aviso

Qué puede abrir cada cuenta, quién lo decide y qué falta. El código está en `packages/domain/src/safety` y las piezas de pantalla en `apps/expo/src/features/safety`. Decidido el 24 de diciembre de 2026.

## La edad

- **Mínimo, 14 años.** Se pregunta la fecha al crear la cuenta, sin decir qué edad hace falta. A quien ya tenía cuenta, la primera vez que hace falta. Con menos de 14 la cuenta no se puede usar, no se guarda la fecha y probar con otra no cambia nada.
- **Es privada.** Ni las demás personas ni los equipos la ven. Corregirla necesita que alguien la revise, y mientras tanto cuenta la anterior.
- **Declarar la edad cierra puertas, no las abre.** Una fecha declarada basta para lo +16. Para lo +18 hace falta, además, una comprobación.

| Tramo | Para todos | +16 | +18 |
| --- | --- | --- | --- |
| Sin saber | Sí | No | No |
| Menor de 16 | Sí | No | No |
| 16 y 17 | Sí | Sí | No |
| Adulto sin comprobar | Sí | Sí | No |
| Adulto comprobado | Sí | Sí | Sí |

Quien crea un Entorno +18 y ha dicho que es adulto puede seguir llevándolo aunque no haya forma de comprobarlo.

### Comprobarla

`AgeVerifier` es el hueco para conectar una cartera europea, un proveedor o la señal del sistema. De cada comprobación se guardan el umbral, el método y la fecha, nunca el documento.

**Hoy no hay ninguno.** La demostración trae uno simulado, y lo dice. Con una cuenta, lo +18 está cerrado y el servidor rechaza `age_prove`: una prueba real la escribe la respuesta del verificador. La señal del sistema no basta sola, porque algunos dispositivos contestan «18 o más» cuando no lo saben. Un «no se sabe» nunca cuenta como adulto.

## Las marcas

Una marca (`ContentRating`) dice para quién es algo (para todos, +16 o +18) y por qué. La llevan los Entornos, Canales, Entradas, páginas de wiki, Máscaras, mensajes e imágenes sueltas.

- **Lo de dentro es, como mínimo, lo de fuera.** Una Entrada de un Canal +16 es +16.
- **La pone quien crea o el equipo.** Lo que sube el equipo solo lo baja el equipo. La autoría puede ser más estricta.
- **Nadie publica por encima de su edad.**
- **El sexo explícito no tiene marca:** no se permite.

### Qué ve cada quien

- **Si no llega a la edad,** no aparece en Global, al buscar ni en el directorio. Un enlace directo responde «No está disponible para tu cuenta».
- **Si llega,** ve un velo con el motivo. Un toque lo abre y otro lo cierra. Debajo del velo no se dibuja ni se descarga nada, y la bandeja, los avisos y las citas solo dicen que está tapado.
- **En Ajustes** elige por motivo si lo quiere enseñado, tapado u oculto. Esa elección se queda en el dispositivo.
- Dentro de un Entorno no se repite su aviso en cada cosa: quien ha entrado ya lo ha aceptado.

La decisión está en las funciones de acceso del dominio (`canReadEntry`, `canAccessChannel`, `canReadChannel`, `canReadConversation`, `opensWiki`, `visibleSpace`). Las pantallas no deciden.

## Por defecto

**Todo el mundo:** estar en línea y lo leído empiezan en «Solo en directos». Quien ya eligió otra cosa la conserva.

**Menores:** pueden cerrar más, pero no abrirlo todo.

| Protección | Dónde se aplica |
| --- | --- |
| Solo les escribe quien aceptan | Aplicación y servidor |
| Ninguna persona adulta desconocida puede abrirles un directo | Servidor: `canSend` llega en falso, sin decir por qué |
| En línea y lo leído, solo entre quienes se siguen | Aplicación (`ownPrivacy`) y servidor |
| Perfil y muro para gente con la que comparten Entorno | Servidor |
| Sin compras ni apoyos | Aplicación (`canTrade`) y servidor |
| Avisos en silencio de 22 a 8, y ninguno con la app cerrada | Aplicación (`quietHour`) y servidor (`push_to`) |

## Qué falta

- En el servidor, las compras, que aún no existen. El resto de la tabla lo aplica desde `202612240003_care`, y los [avisos con la app cerrada](PUSH.md) desde `202612240020_push`.
- Un verificador real y quien revise las correcciones de fecha.
- Revisión legal. Este documento explica lo que hace el producto, no es un dictamen.
