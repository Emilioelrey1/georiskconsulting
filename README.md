# GeoRisk

Página de GeoRisk, riesgo de robo a transportista por ruta y por hora en México, con datos públicos y los errores a la vista.

No necesita compilarse. Para verla en tu computadora, abre una terminal en esta carpeta y corre

    python3 -m http.server 8000

y entra a http://localhost:8000

## Qué hay

- `index.html` y `css/estilo.css`, el texto y la cara de la página.
- `js/luz.js`, los cuatro turnos del día. Cada franja horaria del dato público lleva el color de una señal mexicana (el rojo del ALTO en la madrugada, el amarillo de la preventiva, el blanco de la restrictiva y el verde de la de destino).
- `js/mapa.js`, el mapa en WebGL2. Cada raya sale de un punto de carretera y su altura es el riesgo por camión que pasa.
- `js/consulta.js`, entiende la ruta escrita o dictada y hace la cuenta.
- `js/la57.js`, la autopista México–Querétaro con una raya por cada robo registrado y por cada vehículo asegurado robado.
- `js/lista.js`, ordena una lista de rutas pegada desde Excel. Nada sale del navegador.
- `pruebas/lista.test.mjs`, prueba la lectura de listas de Excel. Se corre con `node pruebas/lista.test.mjs`.
- `datos/`, lo que exporta el modelo. `ruta57.json` trae solo cifras municipales que ya son públicas (Secretariado Ejecutivo y AMIS, 2023 a 2025) y los kilómetros de autopista dentro de cada municipio.

El detalle fino por municipio y hora no va en este repositorio.

Las tipografías Overpass y Overpass Mono son libres, con licencia SIL Open Font License.

## Cambios del 24 de diciembre de 2026

- El riesgo por hora usa el tránsito de camiones del IMT de 2023 y cuatro reportes de Overhaul. Antes usaba una tabla de 1991 y dos reportes. La madrugada queda igual (1.44 veces el promedio) y la tarde sube de 0.55 a 0.65, así que mover la salida ahorra un poco menos de lo que decía la versión anterior.
- Los ceros de Querétaro se explican, hasta donde alcanza el dato, por la fiscalía federal, que no publica por municipio.
