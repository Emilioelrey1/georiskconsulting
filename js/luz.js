// Los colores del mapa y el paso de las horas. El color se guarda para el riesgo, de ámbar de alumbrado a rojo de luz de freno.
export const RIESGO_BAJO = [255, 178, 62], RIESGO_ALTO = [238, 40, 30], RUTA = [255, 255, 255], FARO = [255, 214, 150];

// El dato por hora trae cuatro franjas de seis horas. Esas son las cifras que se escriben en la página.
export const turno = (h) => Math.floor((((h % 24) + 24) % 24) / 6);
export const factorHora = (h, franja) => franja[turno(h)];

// Para dibujar, una curva continua que en cada franja promedia justo lo que dice el dato. Así la luz sube y baja sin escalones.
export function factorSuave(h, [a, b, c, d]) {
  const w = (h * Math.PI) / 12, k = Math.PI / 8;
  return (a + b + c + d) / 4 + k * ((a - b - c + d) * Math.cos(w) + (a + b - c - d) * Math.sin(w) + (a - b + c - d) * Math.sin(2 * w));
}

// Hacia dónde queda el sol, visto desde un punto del país. La hora es la del centro de México.
export function sol(h, lon, lat) {
  const g = Math.PI / 180, d = (-99 + (12 - h) * 15) * g - lon, f = lat;
  return [Math.sin(d), -Math.sin(f) * Math.cos(d), Math.cos(f) * Math.cos(d)];
}
