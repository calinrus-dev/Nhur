# Avisos con la app cerrada

Qué avisa, a quién, qué dice y qué falta para encenderlo. Escrito el 24 de diciembre de 2026.

**Estado:** la decisión, el envío y la app están hechos y probados con PostgreSQL embebido. En el proyecto alojado de pruebas la migración está aplicada, y un ensayo dejó el aviso en la cola de `pg_net` sin llegar a enviarlo. La app ya tiene su proyecto de Expo y las cuentas ven el interruptor. Todavía no ha llegado ninguno a un teléfono: falta terminar las [credenciales de Android](#android) y [probarlo](#probarlo).

## Qué avisa

Solo que alguien te habla a ti. Las novedades siguen siendo un punto dentro de la app.

| Qué pasa | Título | Adónde lleva |
| --- | --- | --- |
| Mensaje directo | Ana | Al mensaje |
| Mención en un Canal o en un grupo | Ana te mencionó en General · Faro | Al mensaje |
| Respuesta a un mensaje tuyo | Ana te respondió en General · Faro | Al mensaje |
| Respuesta a un comentario tuyo | Ana respondió a tu comentario | A la Entrada, la página o el muro |
| Te añaden a un grupo | Ana te ha añadido a un grupo | Al grupo |
| Mudan un Canal y te invitan a su Entorno nuevo | Ana te invita a un Entorno | Al Canal antiguo, donde está el botón de entrar |
| Medida del equipo | Faro te ha dado un aviso | Al motivo, con el botón para pedir una revisión |
| Respuesta a tu recurso | Han respondido a tu recurso en Faro | A la respuesta |

La invitación a un Entorno que se manda desde un perfil es un mensaje directo y llega como tal. Lo que se dice en un grupo sin nombrarte ni responderte no avisa, igual que dentro de la app.

## Cuándo no llega

- **Silenciado.** Un Canal o un chat silenciado no avisa ni con una mención. Se silencia en cada aparato, así que cada uno manda su lista.
- **Bloqueo**, en cualquiera de los dos sentidos, y sitios que la cuenta no puede abrir.
- **De 22 a 8, si es menor**, con la hora de su aparato. Lo que un teléfono sin conexión no haya recogido antes de las 22 caduca, y no llega de madrugada.
- **Sin sesión.** El registro va atado a la sesión: cerrarla en el aparato, o cerrarlas todas desde otro, corta los avisos.
- **Retenido por un filtro.** Avisa cuando el equipo lo publica.
- **Con la app delante.** Ahí siguen los avisos flotantes. En la web no hay avisos con la pestaña cerrada.

## Qué dice

Una línea de hasta 180 caracteres, con las palabras de la bandeja. Una pantalla bloqueada la ve cualquiera, así que es más estricto que la app:

- Lo que lleva una marca, o está en un Canal, una Entrada o un Entorno que la lleva, dice `Mensaje tapado` y el motivo. También si ese aparato eligió enseñarlo.
- Lo que no es para la edad de la cuenta no se anuncia.
- Un `||fragmento oculto||` va tapado. El servidor no interpreta el formato: tapa desde la primera marca hasta la última, así que puede tapar de más y nunca de menos.
- Una medida no cuenta su motivo. Se lee dentro.

Lo que ya ha salido no se puede recoger: borrar un mensaje, o marcarlo después, no quita el aviso de un teléfono que ya lo enseña.

## Cómo funciona

`pushFor` en [`packages/domain/src/activity`](../packages/domain/src/activity/push.ts) es la regla. El servidor la aplica por su cuenta en [`202612240020_push`](../supabase/migrations/202612240020_push.sql), y las dos partes comparten la tabla de textos `push-lines.json` en sus pruebas.

1. Un mensaje, un comentario, un miembro de un grupo, una mudanza o una medida dispara su función, que decide los destinatarios.
2. `push_to` prepara un aviso por aparato y se lo da a `pg_net`, que lo envía cuando la escritura ya está confirmada. Escribir no espera a nadie.
3. El servicio push de Expo lo entrega por Google (FCM) o Apple (APNs).

Cada persona va en su propia petición: Expo rechaza una petición entera si un identificador es de otro proyecto, y así solo se pierde la suya.

En Android, el último aviso de una conversación sustituye al anterior (`tag`). En iOS se apilan (`threadId`). Al leer la conversación en la app, o marcarla como leída, se van del teléfono.

El permiso se pide al salir de la primera conversación en la que alguien te ha hablado. Primero pregunta Nhur y, solo si dices que sí, el sistema. Después se cambia en Ajustes, en «Avisos y sonido».

Si Expo no responde, ese aviso se pierde y el mensaje no. No hay reintentos: exigirían guardar una copia de lo que dice. Cuando Expo contesta que la app ya no está instalada, el aparato se olvida. Eso lo mira `do_chores`, con el resto de [tareas que nadie pide](BACKEND.md#aplicar-migraciones-a-un-proyecto-alojado).

## Encenderlo

Todo esto lo crea la persona que lleva la instalación. En el repositorio solo están el `owner` y el `projectId` del proyecto de Expo de Nhur, que no son secretos. Otra instalación pone los suyos: con los de Nhur, sus avisos no salen. Las claves nunca van aquí.

| Qué | Dónde se crea | Coste | Dónde va | ¿Secreto? |
| --- | --- | --- | --- | --- |
| Proyecto de Expo | `eas init` | Gratis | `expo.owner` y `expo.extra.eas.projectId` en [app.json](../apps/expo/app.json) | No |
| `google-services.json` | Firebase, app Android `com.calinrus.nhur` | Gratis | `apps/expo/google-services.json`, que Git ignora | No, pero es de cada instalación |
| Clave de cuenta de servicio (FCM V1) | Firebase, Service accounts | Gratis | En Expo, con `eas credentials` | **Sí** |
| Clave de APNs (`.p8`) | La crea EAS, o developer.apple.com | Apple Developer Program, 99 USD al año | En Expo, con `eas credentials` | **Sí** |

Android funciona sin lo de Apple. La cuenta de pago puede esperar al primer iPhone. Sin ella, la app de iOS solo se compila para el simulador, porque el derecho a recibir avisos va en la firma.

### Android

1. En `apps/expo`, `eas login` y `eas init`. Los dos valores van en `app.json`. EAS los escribe, pero cambia de paso otras líneas del archivo: conviene mirar el diff y dejar solo esos dos.
2. En la [consola de Firebase](https://console.firebase.google.com), crear un proyecto. No hace falta activar la facturación.
3. Añadirle una app Android con el paquete `com.calinrus.nhur`, descargar `google-services.json` y dejarlo en `apps/expo/`. Con EAS Build, subirlo como variable de tipo archivo con el nombre `GOOGLE_SERVICES_JSON`.
4. En Settings, Service accounts, pulsar «Generate new private key». Descarga otro JSON, con una clave privada. **No va en el repositorio.**
5. `eas credentials` → Android → production → Google Service Account → «Manage your Google Service Account Key for Push Notifications (FCM V1)» → subir ese JSON. Después se puede borrar del disco.

### iOS

1. Darse de alta en el [Apple Developer Program](https://developer.apple.com/programs/).
2. Registrar el iPhone de prueba con `eas device:create`.
3. En la primera compilación con `eas build`, contestar que sí a preparar los avisos y a generar la clave de APNs. Con una clave ya hecha, `eas credentials` → iOS la sube. Apple deja descargar cada `.p8` una sola vez.

### Servidor y app

1. Aplicar `202612240020_push` [como las demás](BACKEND.md#aplicar-migraciones-a-un-proyecto-alojado). Activa `pg_net` si el proyecto la ofrece.
2. Comprobar que está: `select extname from pg_extension where extname = 'pg_net';`
3. Añadir `"push"` a `onServer` en [areas.ts](../apps/expo/src/features/social/areas.ts).
4. Volver a generar el proyecto nativo y compilar. El icono, el color y el servicio de avisos van dentro del binario, y un APK anterior no los tiene.

No activar «Enhanced Security for Push Notifications» en Expo: exige un token de acceso que el servidor no manda, y rechazaría todos los envíos.

### Probarlo

Con dos cuentas, y la que recibe en un teléfono de verdad:

1. Escribirle un directo, que lo abra y salga: Nhur pregunta. Decir que sí, dos veces.
2. Cerrar la app y mandar dos directos seguidos: queda un solo aviso en Android, o dos apilados en iOS. Al tocarlo se abre el mensaje.
3. Repetir con el chat silenciado, con la sesión cerrada y con una cuenta menor que tenga el reloj a las 23.
4. Mandar un mensaje con marca: el texto no aparece.

Si no llega nada, la respuesta de Expo se guarda unas horas:

```sql
select created, status_code, error_msg, content from net._http_response order by created desc limit 20;
```

`InvalidCredentials` pide volver a subir la clave a Expo. `MismatchSenderId` dice que la clave y `google-services.json` son de proyectos distintos. `DeviceNotRegistered` es un aparato sin la app. Un aviso aceptado que no aparece suele tener su motivo en el recibo, que se pide pasado un cuarto de hora y queda en la misma tabla.

## Privacidad

El texto del aviso sale de la instalación: pasa por Expo y por Google o Apple. Expo dice que lo conserva solo hasta entregarlo ([FAQ](https://docs.expo.dev/push-notifications/faq/)). Ajustes lo cuenta junto al interruptor. Quien no lo quiera, lo deja apagado, que es como viene.

De cada aparato se guardan su identificador, el sistema, la zona horaria y lo silenciado. Nadie más lo recibe, y se borra con la sesión o con la cuenta.

## Fuentes

[expo-notifications](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/), [envío con Expo](https://docs.expo.dev/push-notifications/sending-notifications/), [credenciales de FCM](https://docs.expo.dev/push-notifications/fcm-credentials/), [puesta en marcha](https://docs.expo.dev/push-notifications/push-notifications-setup/), [pg_net](https://github.com/supabase/pg_net), [precios de Firebase](https://firebase.google.com/pricing) y [de Apple](https://developer.apple.com/programs/whats-included/).
