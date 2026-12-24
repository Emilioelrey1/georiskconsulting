// La luz de la página a cada hora. El mapa y la interfaz toman de aquí todos sus colores.
// Cada color es [r, g, b] de 0 a 255.
const T = [
  // hora, suelo, mar, vecino (tierra fuera de foco), carretera, luces, tinta, tinta2, panel
  [0,    [21, 33, 56],    [12, 21, 40],    [17, 27, 47],    [58, 78, 112],   [255, 214, 150], [238, 242, 248], [164, 178, 202], [27, 42, 70]],
  [5,    [27, 40, 66],    [16, 27, 49],    [22, 33, 56],    [66, 86, 120],   [255, 214, 150], [238, 242, 248], [170, 183, 206], [33, 49, 79]],
  [6.8,  [172, 148, 148], [120, 124, 152], [150, 134, 144], [104, 90, 102],  [255, 236, 200], [34, 28, 40],    [74, 62, 78],    [214, 196, 192]],
  [9,    [213, 214, 206], [168, 190, 200], [193, 199, 196], [112, 116, 116], [255, 255, 255], [28, 32, 36],    [74, 80, 86],    [236, 236, 230]],
  [15,   [219, 217, 205], [172, 194, 202], [198, 201, 195], [116, 118, 114], [255, 255, 255], [28, 32, 36],    [74, 80, 86],    [240, 238, 230]],
  [18.2, [196, 152, 124], [130, 122, 148], [164, 136, 130], [110, 84, 84],   [255, 226, 176], [40, 26, 30],    [82, 58, 58],    [228, 192, 168]],
  [19.8, [44, 46, 78],    [26, 32, 60],    [36, 40, 70],    [78, 88, 124],   [255, 214, 150], [238, 242, 248], [172, 180, 206], [54, 58, 94]],
  [22,   [21, 33, 56],    [12, 21, 40],    [17, 27, 47],    [58, 78, 112],   [255, 214, 150], [238, 242, 248], [164, 178, 202], [27, 42, 70]],
  [24,   [21, 33, 56],    [12, 21, 40],    [17, 27, 47],    [58, 78, 112],   [255, 214, 150], [238, 242, 248], [164, 178, 202], [27, 42, 70]],
];
const NOMBRES = ["suelo", "mar", "vecino", "carretera", "luces", "tinta", "tinta2", "panel"];
export const SENAL = [0, 98, 65];          // verde de señal de destino
export const RIESGO_BAJO = [255, 178, 62]; // ámbar de alumbrado
export const RIESGO_ALTO = [232, 44, 34];  // rojo de luz de freno

export function luz(h) {
  h = ((h % 24) + 24) % 24;
  let i = 0; while (i < T.length - 2 && T[i + 1][0] <= h) i++;
  const [a, b] = [T[i], T[i + 1]], u = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u);
  const o = {}; NOMBRES.forEach((n, k) => { o[n] = a[k + 1].map((v, c) => v + (b[k + 1][c] - v) * s); });
  // La tinta no se mezcla: pasa de clara a oscura de golpe donde el fondo ya da contraste.
  const claro = (o.suelo[0] * 299 + o.suelo[1] * 587 + o.suelo[2] * 114) / 1000 > 118;
  o.tinta = claro ? [28, 30, 36] : [240, 243, 248]; o.tinta2 = claro ? [66, 68, 76] : [190, 200, 218];
  o.noche = Math.min(1, Math.max(0, (118 - (o.suelo[0] * 299 + o.suelo[1] * 587 + o.suelo[2] * 114) / 1000) / 80)); o.claro = claro;
  return o;
}
export const css = (c) => `rgb(${c.map(Math.round).join(" ")})`;

// Riesgo por camión que circula en cada franja de seis horas, suavizado para que la barra no salte.
export function factorHora(h, franja) {
  h = ((h % 24) + 24) % 24; const c = [3, 9, 15, 21], x = (h - 3) / 6, i = Math.floor(x), u = x - i, s = u * u * (3 - 2 * u), f = (k) => franja[((k % 4) + 4) % 4];
  return f(i) + (f(i + 1) - f(i)) * s;
}
