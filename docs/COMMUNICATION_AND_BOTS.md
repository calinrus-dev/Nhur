# Conversaciones, llamadas y bots

## Directorios

Un Canal organiza Entradas, miembros, chats y llamadas. Su chat principal conserva el identificador histórico; los chats adicionales usan `SocialConversation`, con Canal opcional, Entorno opcional, acceso abierto o privado y participantes explícitos. Los directos históricos conservan el prefijo `dm:`. La navegación inferior mantiene Global, Entornos, Crear, Chats y Perfil; una conversación reemplaza la barra por su compositor. Canal tiene detalle propio y las llamadas vuelven a su directorio.

Las conversaciones privadas no se abren por conocer su identificador. Se comprueba participante, pertenencia al Entorno, acceso al Canal y restricciones. Las llamadas de Entorno requieren permiso para gestionar Canales. Las conversaciones adicionales no se envían al contrato remoto antiguo.

## Voz y vídeo

`/call` ofrece sala previa, tarjeta del participante con portada, lista de miembros, entrada/salida y controles de micrófono, cámara y compartir pantalla. Es una previsualización local explícita: no solicita permisos, captura dispositivos ni conecta participantes. No hay WebRTC, señalización, TURN, distribución de vídeo ni audio remoto integrados.

## Presencia, privacidad y sonidos

En una cuenta conectada, Ajustes → Privacidad define quién puede escribirte por directo. Para iniciar el contacto, el destinatario debe admitir miembros de sus Entornos y compartir uno contigo. Por defecto se permiten conversaciones existentes. «Nadie» impide mensajes nuevos. Un bloqueo en cualquier sentido oculta el hilo e impide enviar. La presencia y los recibos de lectura siguen siendo preferencias locales. El directorio muestra miembros conocidos en los datos, sin convertirlos en un censo completo, y presenta contadores remotos no disponibles como «—».

Los cuatro tonos WAV originales cubren navegación, envío, notificación y llamada. Son opcionales, desactivados por defecto y con volumen configurable. Las alertas usan medidas reales registradas localmente. No hay notificaciones push conectadas.

## Bots reservados al propietario

El estudio `/bots` permite preparar identidad, Entorno, instrucciones del sistema, proveedor, identificador de modelo, participación en texto/voz y herramientas permitidas. Los bots se guardan desconectados. La configuración no acepta claves de API ni contiene un mecanismo para ejecutar herramientas.

En demostración local se muestra al operador de la maqueta. En cuenta remota la visibilidad de la pantalla se restringe mediante `EXPO_PUBLIC_BOT_OWNER_ID`, un identificador público; **ese filtro de interfaz no constituye autorización de servidor**. No habilitar edición remota ni ejecución hasta disponer de una comprobación de propietario en servidor. Actualmente guardar está deshabilitado fuera de la demostración.

Antes de activar el servicio: bóveda cifrada de claves, autorización de propietario en servidor, modelos/proveedores permitidos, cuotas de gasto, aislamiento por Entorno, autorización por herramienta y registro de operaciones. Las instrucciones del sistema nunca conceden permisos. Las herramientas de escritura deben requerir revisión humana; las propuestas de moderación no aplican sanciones automáticamente. No añadir credenciales de IA a `EXPO_PUBLIC_`, AsyncStorage, borradores ni configuración exportable.
