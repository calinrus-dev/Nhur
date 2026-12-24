# 0003. Edad mínima y contenido para adultos

Fecha: 24 de diciembre de 2026. Estado: aplicada en la app y en el servidor. La revisión legal está pendiente.

## Contexto

Nhur es una red de comunidades y rol: entrarán menores y habrá temas duros. Hace falta poder cerrar un Entorno, una Entrada o una imagen a quien no tenga la edad.

- Una declaración de edad no se considera adecuada para dar acceso a contenido adulto, según las [directrices europeas sobre menores](https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-protection-minors).
- En España, el consentimiento para tratar datos propios es posible [desde los 14 años](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673).
- Las tiendas exigen filtros, denuncia, bloqueo, contacto y [normas públicas de seguridad infantil](https://support.google.com/googleplay/android-developer/answer/14747720). El contenido sexual de usuarios solo se tolera de forma incidental y oculto.
- La [aplicación europea de verificación](https://ageverification.dev/) está en pilotos. No hemos confirmado que un tercero pueda integrarla ya en producción.

## Decisión

1. Edad mínima de 14 años, con una pregunta neutra. La fecha es privada.
2. **Declarar la edad cierra puertas y nunca abre lo de adultos.** +16 admite la fecha declarada; +18 exige una comprobación.
3. Cualquier cosa se puede marcar como +16 o +18, con su motivo. Lo de dentro es, como mínimo, lo de fuera.
4. El contenido sexual explícito no se admite en ningún sitio, tampoco marcado.
5. La comprobación es una pieza intercambiable. Se guardan umbral, método y fecha, nunca un documento.
6. Hasta que haya una comprobación real, lo +18 está cerrado para todas las cuentas. La demostración trae una simulada, y lo dice.

## Consecuencias

- Las comunidades de rol con temas adultos no podrán abrir su parte +18 en el primer lanzamiento.
- Quien crea algo +18 y ha declarado ser adulto puede prepararlo.
- El módulo `expo-age-range` contesta «18 o más» en web y en versiones antiguas de iOS. «No se sabe» nunca cuenta como adulto, así que esa señal no basta sola.
- Falta que un abogado revise la obligación de verificar, el consentimiento por debajo de la edad mínima y el trato del chat privado.

Detalle en [Edad y contenido con aviso](../AGE.md) y [Seguridad infantil](../CHILD_SAFETY.md).
