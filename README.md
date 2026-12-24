# GeoRisk

Página de GeoRisk. Tiene una portada con dos puertas. Carga calcula el riesgo de robo a transportista por ruta y por hora. Elecciones reparte un resultado nacional entre los 32 estados. Las dos usan datos públicos de México y enseñan cuánto fallan.

No necesita compilarse. Para verla en tu computadora, abre una terminal en esta carpeta y corre

    python3 -m http.server 8000

y entra a http://localhost:8000

## Qué hay

- `index.html` y `css/estilo.css`, el texto y la cara de la página.
- Las tres vistas viven en `index.html`. El navegador muestra una según lo que va después del gato, `#portada`, `#carga` o `#elecciones`. Los enlaces de ruta `#q=` abren carga.
- `js/elecciones.js`, pinta los 32 estados sobre el planeta y reparte el resultado nacional que se elija. `datos/elecciones.json` trae lo que aprendió el modelo y la prueba con ocho elecciones. Los resultados electorales son los que compila Eric Magar (ITAM) en https://github.com/emagar/elecRetrns, con licencia MIT.
- `js/luz.js`, los colores del mapa, el sol de cada hora y el factor por hora. El dato viene en cuatro turnos y para dibujar se usa una curva continua que en cada turno promedia justo lo mismo.
- `js/mapa.js`, el mapa en WebGL2 sobre una Tierra esférica con foto de satélite. Cada carretera levanta una cortina de luz, más alta y más roja donde hay más robos por camión que pasa. Se arrastra, y se acerca con los botones, doble clic, pellizco o Ctrl y rueda.
- `js/consulta.js`, entiende la ruta escrita o dictada, con los 2,470 municipios del país, hace la cuenta y reparte los descansos de la NOM-087.
- `js/rutero.js`, baja la ruta que se pide y vuelve a trazarla con la red pública. `datos/rutas/` trae 156,512 rutas entre 560 lugares, solo con totales. El riesgo por tramo no viene en ningún archivo.
- `js/la57.js`, la autopista México–Querétaro con una raya por cada robo registrado y por cada vehículo asegurado robado.
- `js/plano.js`, el mapa plano de la muestra para empresas.
- `js/lista.js`, ordena una lista de rutas pegada desde Excel. Nada sale del navegador.
- `pruebas/lista.test.mjs`, prueba la lectura de listas de Excel con las 26 ciudades de `rutas26.json`. Se corre con `node pruebas/lista.test.mjs`.
- `datos/`, lo que exporta el modelo. `ruta57.json` trae solo cifras municipales que ya son públicas (Secretariado Ejecutivo y AMIS, 2023 a 2025) y los kilómetros de autopista dentro de cada municipio.

El detalle fino por municipio y hora no va en este repositorio.

## De dónde salen las imágenes

- `img/tierra.webp`, `img/mundo.webp` y `img/luces.webp`, Blue Marble y luces nocturnas de NASA Earth Observatory, con relieve de Natural Earth.
- `img/camion.webp`, `img/camion-barra.webp` y `img/carretera.webp`, modelo y asfalto hechos para esta página.
- La tipografía Archivo, de Omnibus-Type, es libre, con licencia SIL Open Font License.

## Cambios del 24 de diciembre de 2026

- La página abre con una portada y dos puertas, y se agregó la parte de elecciones. No publica un pronóstico de 2027.
- El cierre de la 57 pone frente a frente las dos cuentas de San Juan del Río y Querétaro.
- Las casetas usan la tarifa vigente de la SICT para cinco ejes, desde el 30 de noviembre de 2026, en las autopistas por donde pasa 91 % de la carga que usa cuota. Antes era 40 %. Contra el trazador de la SICT, en 59 rutas comparables, el error mediano baja de 34 % a 8 %.
- Se puede preguntar por casi cualquier ruta del país. Antes eran 325 pares entre 26 ciudades.
- La respuesta dice a qué hora se llega con los descansos de la norma y cerca de dónde toca parar.
- El mapa marca 15 puertos de carga. Se comparó el robo por camión en rutas de puerto con otras parecidas y no sale más alto.

- El riesgo por hora usa el tránsito de camiones del IMT de 2023 y cuatro reportes de Overhaul. Antes usaba una tabla de 1991 y dos reportes. La madrugada queda igual (1.44 veces el promedio) y la tarde sube de 0.55 a 0.65, así que mover la salida ahorra un poco menos de lo que decía la versión anterior.
- Los ceros de Querétaro se explican, hasta donde alcanza el dato, por la fiscalía federal, que no publica por municipio.
- El pronóstico mensual ahora toma en cuenta los días y los días hábiles de cada mes. El error medio de 35 meses baja de 8.2 % a 7.2 %. La mejora es probable y no está demostrada, porque su intervalo incluye el cero.
- El cierre de la página muestra el planeta completo y arma el correo con la ruta.
- El mapa dibuja toda la red del modelo, 86,773 kilómetros. Antes dejaba fuera los tramos urbanos y los de menos de 700 camiones al día, y por eso en Tijuana faltaban carreteras.
