# 0006. Cada función en su sitio

Fecha: 24 de diciembre de 2026. Estado: aprobada sobre una maqueta navegable con todas las funciones. En la app está hecha la navegación de la [decisión 0005](0005-adaptive-navigation.md); el resto se construye según el [Roadmap](../ROADMAP.md#orden-de-trabajo).

## Contexto

La app hace unas 185 cosas y varias se repetían o quedaban escondidas. Se leyó el código entero, se apuntó [cada función con su sitio](../FEATURES.md) y se llenó la maqueta con todas.

## Decisión

- En la interfaz se dice Comunidad, y Community en inglés. Entorno deja de usarse. En el código sigue siendo Space.
- No se cobra por abrir un mensaje, una Entrada ni un bloque. Las Monedas sirven para dar las gracias, hacer regalos y conseguir adornos.
- La voz, el vídeo, los bots y contratar un plan no se enseñan hasta que funcionen, tampoco en la demostración.
- Los adornos van por ambientes. Cada uno trae a juego paleta, letra, fondo vivo, marco, aura, estilo de nombre, burbuja y separadores, y se puede poner entero o por piezas. Los de serie son gratis, el resto se consigue con Monedas, y Glow y Glow Up añaden sus versiones animadas.
- No hay historias de 24 horas por ahora.
- Lo visual de la app se conserva: fondos, marcos, auras, burbujas, nombres, escudos, llama, dados y portadas. Se junta en ambientes, no se quita.

## Lo que se repetía

| Antes | Queda |
| --- | --- |
| Color propio en tres sitios, y uno de ellos borra tu segundo color | Un solo sitio: Tú, Aspecto |
| Cristal, brillos y movimiento en cinco sitios | Solo en Ajustes. Los demás llevan ahí |
| El estado se cambia en tres sitios, y en Tú sale dos veces seguidas | Una línea bajo tu nombre |
| Foto, nombre y biografía se editan de dos maneras | Se tocan en el propio perfil, y «Editar» abre lo mismo |
| Dos editores: uno para Entradas y otro, más pobre, para la wiki | Uno. Una página de wiki es una Entrada con su ficha |
| Cinco formas de guardar para reutilizar: biblioteca, plantilla, pack, estilo y publicar como plantilla | Una: «Guardar en mi colección». Los packs trabajan por debajo |
| Guardadas y Biblioteca, separadas | Guardadas pasa a ser una pestaña de Biblioteca |
| Normas, roles y votaciones, en Más y en Equipo | Leer, en Más y en Miembros. Cambiar, solo en Equipo |
| Dos pantallas distintas del equipo | Una mesa con todo |
| Fichar en cuatro sitios | En «Te esperan» y en la portada |
| Lo pendiente de enviar, en Avisos y en Ajustes | Solo en Avisos |
| Invitar desde cuatro sitios | Se queda: es cómodo y abre siempre la misma hoja |

## Lo que sale de la app

| Qué | Por qué |
| --- | --- |
| El Laboratorio de temas, dentro de Ajustes | Fuera de la app de la gente. Es una herramienta nuestra |
| El monedero de mentira: recargas y visitas simuladas | Fuera. Quedan saldo y movimientos |
| La moderación antigua | Se borra: ya no se puede llegar a ella |
| Las cuatro plantillas de ahora | Se cambian por las nuevas, dos por tipo de comunidad |
| Las opciones de probar otra edad | Fuera de la app de la gente |

## Consecuencias

- Quien ya tenía un marco, un aura, un nombre o una burbuja puestos los conserva.
- Los mensajes y Entradas de la demostración con precio se abren sin pagar. Los campos de precio dejan de escribirse y se siguen leyendo, para no romper copias antiguas.
- Una página de wiki pasa a ser una Entrada con ficha. Las que existen se convierten sin perder nada ni cambiar de dirección.
- La maqueta es una referencia de aspecto y comportamiento. Sus textos y personas son de muestra.
