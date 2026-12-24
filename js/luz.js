// Cuatro turnos, uno por cada franja que trae el dato público de robo de carga.
// Los colores salen de la carretera: asfalto y cinta reflejante, señal preventiva, cal, señal de destino.
const TURNOS = [
  { nombre: "madrugada", mar: "#0c0c0b", suelo: "#20201e", carretera: "#5f5d56", linea: "#8d8a80", tinta: "#ffffff", tinta2: "#c9c6bc", panel: "#2a2a27", bajo: "#d9d6cc", alto: "#ff4326", luces: "#ffffff", ruta: "#ffffff", boton: "#ff4326", enboton: "#0c0c0b", senal: "#006b4a", ensenal: "#ffffff" },
  { nombre: "mañana", mar: "#ffc20e", suelo: "#ffd451", carretera: "#c08c00", linea: "#7a5800", tinta: "#17150e", tinta2: "#443900", panel: "#ffe08a", bajo: "#17150e", alto: "#c31400", luces: "#17150e", ruta: "#17150e", boton: "#17150e", enboton: "#ffd451", senal: "#00573f", ensenal: "#ffffff" },
  { nombre: "tarde", mar: "#e6e9e3", suelo: "#fbfcfa", carretera: "#b4bab2", linea: "#737b71", tinta: "#141614", tinta2: "#454b45", panel: "#ffffff", bajo: "#00664a", alto: "#d11a08", luces: "#141614", ruta: "#141614", boton: "#141614", enboton: "#ffffff", senal: "#00664a", ensenal: "#ffffff" },
  { nombre: "noche", mar: "#00553d", suelo: "#004430", carretera: "#2f8063", linea: "#7db9a3", tinta: "#ffffff", tinta2: "#cfe6dc", panel: "#003827", bajo: "#86cdb1", alto: "#ffd100", luces: "#ffffff", ruta: "#ffffff", boton: "#ffd100", enboton: "#17150e", senal: "#ffd100", ensenal: "#17150e" },
];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const RGB = TURNOS.map((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v[0] === "#").map(([k, v]) => [k, rgb(v)])));

export const turno = (h) => Math.floor((((h % 24) + 24) % 24) / 6);
export const colores = (h) => TURNOS[turno(h)];            // en hexadecimal, para la hoja de estilo
export const luz = (h) => RGB[turno(h)];                    // en [r, g, b], para el mapa
export const factorHora = (h, franja) => franja[turno(h)];  // el dato tiene cuatro valores y no se inventan los de en medio
