# GeoRisk

Página de GeoRisk, riesgo de robo a transportista por ruta y por hora en México, con datos públicos y los errores a la vista.

No necesita compilarse. Para verla en tu computadora, abre una terminal en esta carpeta y corre

    python3 -m http.server 8000

y entra a http://localhost:8000

## Qué hay

- `index.html` y `css/estilo.css`, el texto y la cara de la página.
- `js/luz.js`, los cuatro turnos del día. Cada franja horaria del dato público tiene sus colores, sacados de la carretera (asfalto y cinta reflejante, señal preventiva, cal, señal de destino).
- `js/mapa.js`, el mapa en WebGL2. Cada raya sale de un punto de carretera y su altura es el riesgo por camión que pasa.
- `js/consulta.js`, entiende la ruta escrita o dictada y hace la cuenta.
- `js/la57.js`, la autopista México–Querétaro con una raya por cada robo registrado y por cada vehículo asegurado robado.
- `js/lista.js`, ordena una lista de rutas pegada desde Excel. Nada sale del navegador.
- `datos/`, lo que exporta el modelo. `ruta57.json` trae solo cifras municipales que ya son públicas (Secretariado Ejecutivo y AMIS, 2023 a 2025) y los kilómetros de autopista dentro de cada municipio.

El detalle fino por municipio y hora no va en este repositorio.

Las tipografías Overpass y Overpass Mono son libres, con licencia SIL Open Font License.
