// Una sola luz para toda la página, la de la carretera de noche. Negro, blanco y nada más.
// El color se reserva para el riesgo, de ámbar de alumbrado a rojo de luz de freno.
// Los colores de la interfaz están en css/estilo.css. Aquí van los del mapa.
export const RIESGO_BAJO = [255, 178, 62], RIESGO_ALTO = [238, 40, 30], RUTA = [255, 255, 255];
const NOCHE = { // para el mapa, en [r, g, b]
  suelo: [27, 27, 29], mar: [0, 0, 0], vecino: [0, 0, 0], carretera: [78, 78, 84], luces: [255, 214, 150], tinta: [255, 255, 255], tinta2: [185, 185, 191], panel: [27, 27, 29], noche: 1, claro: false,
};
export const luz = () => NOCHE;

// El dato por hora trae cuatro franjas de seis horas y no se inventan los valores de en medio.
export const turno = (h) => Math.floor((((h % 24) + 24) % 24) / 6);
export const factorHora = (h, franja) => franja[turno(h)];
