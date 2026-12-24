# GeoRisk

Página de GeoRisk, riesgo de robo a transportista en México por ruta y por hora. Es un sitio estático, sin dependencias ni paso de compilación.

Para verla en tu computadora corre `python3 -m http.server` en esta carpeta y abre `http://localhost:8000`.

| Archivo | Qué hace |
|---|---|
| `index.html`, `css/estilo.css` | Textos y diseño |
| `js/luz.js` | La luz de la página a cada hora |
| `js/mapa.js` | Mapa 3D de carreteras en WebGL2 |
| `js/consulta.js` | Entiende la pregunta escrita o dictada y calcula la respuesta |
| `js/app.js` | Une todo |
| `datos/mapa.json` | Riesgo por estado y trazo de carreteras |
| `datos/rutas.json` | 26 ciudades y 325 rutas ya calculadas, de ida y de vuelta |
| `datos/aciertos.json` | Pronóstico de cada mes y dato oficial |

El modelo que genera los datos y el detalle por municipio no están aquí.

## Cada mes

1. Bajar el dato nuevo del Secretariado Ejecutivo y volver a generar `datos/` con el modelo.
2. Publicar el pronóstico del mes siguiente antes de que salga el dato oficial, aunque el anterior haya fallado.

La tipografía es Overpass, con licencia SIL OFL 1.1.
