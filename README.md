# GeoRisk

Página de GeoRisk, riesgo de robo a transportista por ruta y por hora en México, con datos públicos y los errores a la vista.

No necesita compilarse. Para verla en tu computadora, abre una terminal en esta carpeta y corre

    python3 -m http.server 8000

y entra a http://localhost:8000

## Qué hay

- `index.html` y `css/estilo.css`, el texto y la cara de la página.
- `js/luz.js`, los colores del mapa, el sol de cada hora y el factor por hora. El dato viene en cuatro turnos y para dibujar se usa una curva continua que en cada turno promedia justo lo mismo.
- `js/mapa.js`, el mapa en WebGL2 sobre una Tierra esférica con foto de satélite. Cada carretera levanta una cortina de luz, más alta y más roja donde hay más robos por camión que pasa. Se arrastra, y se acerca con los botones, doble clic, pellizco o Ctrl y rueda.
- `js/consulta.js`, entiende la ruta escrita o dictada y hace la cuenta.
- `js/la57.js`, la autopista México–Querétaro con una raya por cada robo registrado y por cada vehículo asegurado robado.
- `js/lista.js`, ordena una lista de rutas pegada desde Excel. Nada sale del navegador.
- `pruebas/lista.test.mjs`, prueba la lectura de listas de Excel. Se corre con `node pruebas/lista.test.mjs`.
- `datos/`, lo que exporta el modelo. `ruta57.json` trae solo cifras municipales que ya son públicas (Secretariado Ejecutivo y AMIS, 2023 a 2025) y los kilómetros de autopista dentro de cada municipio.

El detalle fino por municipio y hora no va en este repositorio.

## De dónde salen las imágenes

- `img/tierra.webp`, `img/mundo.webp` y `img/luces.webp`, Blue Marble y luces nocturnas de NASA Earth Observatory, con relieve de Natural Earth.
- `img/camion.webp`, `img/camion-barra.webp` y `img/carretera.webp`, modelo y asfalto hechos para esta página.
- La tipografía Archivo, de Omnibus-Type, es libre, con licencia SIL Open Font License.

## Cambios del 24 de diciembre de 2026

- El riesgo por hora usa el tránsito de camiones del IMT de 2023 y cuatro reportes de Overhaul. Antes usaba una tabla de 1991 y dos reportes. La madrugada queda igual (1.44 veces el promedio) y la tarde sube de 0.55 a 0.65, así que mover la salida ahorra un poco menos de lo que decía la versión anterior.
- Los ceros de Querétaro se explican, hasta donde alcanza el dato, por la fiscalía federal, que no publica por municipio.
- El pronóstico mensual ahora toma en cuenta los días y los días hábiles de cada mes. El error medio de 35 meses baja de 8.2 % a 7.2 %. La mejora es probable y no está demostrada, porque su intervalo incluye el cero.
- El cierre de la página muestra el planeta completo y arma el correo con la ruta.
- El mapa dibuja toda la red del modelo, 86,773 kilómetros. Antes dejaba fuera los tramos urbanos y los de menos de 700 camiones al día, y por eso en Tijuana faltaban carreteras.
