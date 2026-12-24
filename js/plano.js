// Mapa plano de una ruta para la muestra de empresas. Norte arriba, sin relieve. El color de la ruta es el riesgo del estado que cruza.
import { RIESGO_BAJO, RIESGO_ALTO } from "./luz.js";
const mezcla = (t) => `rgb(${RIESGO_BAJO.map((a, i) => Math.round(a + (RIESGO_ALTO[i] - a) * t)).join(" ")})`;
export const colorDe = (corregido) => mezcla(Math.max(0, Math.min(1, (corregido - 4) / 40)) ** .7);

export function plano(lienzo, { estados, poligonos, red, tramos, desvio = null, lugares, puntas, letra = "Archivo, sans-serif" }) {
  const W = lienzo.clientWidth, H = lienzo.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), g = lienzo.getContext("2d"); lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr); g.scale(dpr, dpr); g.lineJoin = g.lineCap = "round";
  // La ruta cabe con aire para los letreros
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const ve = (c) => { for (let i = 0; i < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); } };
  for (const e of tramos) ve(red[e][2]); if (desvio) ve(desvio); const mx = Math.min(96, W * .16), my = 58, k = Math.min((W - 2 * mx) / Math.max(1, x1 - x0), (H - 2 * my) / Math.max(1, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = (x) => W / 2 + (x - cx) * k, Y = (y) => H / 2 - (y - cy) * k, traza = (c) => { g.moveTo(X(c[0]), Y(c[1])); for (let i = 2; i < c.length; i += 2) g.lineTo(X(c[i]), Y(c[i + 1])); };
  g.fillStyle = "#0a0d12"; g.fillRect(0, 0, W, H);
  // Tierra y estados
  g.beginPath(); for (const [, c] of poligonos) { traza(c); g.closePath(); } g.fillStyle = "#1b2029"; g.fill();   // Carreteras, más gruesas donde pasan más camiones
  for (const [min, max, ancho, color] of [[0, 1500, .7, "#29303b"], [1500, 5000, 1.2, "#384150"], [5000, 1e9, 2.1, "#525d70"]]) { g.beginPath(); for (const [, cam, c] of red) if (cam >= min && cam < max) { const a = X(c[0]), b = Y(c[1]); if (a < -60 || a > W + 60 || b < -60 || b > H + 60) continue; traza(c); } g.lineWidth = ancho; g.strokeStyle = color; g.stroke(); }
  g.beginPath(); for (const [, c] of poligonos) { traza(c); g.closePath(); } g.setLineDash([7, 4]); g.strokeStyle = "#6d7788"; g.lineWidth = .9; g.stroke(); g.setLineDash([]);
  // Nombre de cada estado que se alcanza a ver
  const puestas = [{ x: W - 272, y: H - 46, w: 272, h: 46 }], choca = (x, y, w, h) => puestas.some((p) => x < p.x + p.w + 6 && x + w + 6 > p.x && y < p.y + p.h + 3 && y + h + 3 > p.y);
  const cerca = []; for (const e of tramos) { const c = red[e][2]; for (let i = 0; i < c.length; i += 2) cerca.push(X(c[i]), Y(c[i + 1])); } const toca = (x, y, w, h) => { for (let i = 0; i < cerca.length; i += 2) if (cerca[i] > x - 7 && cerca[i] < x + w + 7 && cerca[i + 1] > y - 6 && cerca[i + 1] < y + h + 6) return true; return false; };
  // La ruta
  if (desvio) { g.beginPath(); traza(desvio); g.setLineDash([2, 7]); g.lineWidth = 3; g.strokeStyle = "#e6e9ef"; g.stroke(); g.setLineDash([]); }
  g.beginPath(); for (const e of tramos) traza(red[e][2]); g.lineWidth = 10; g.strokeStyle = "#0a0d12"; g.stroke();
  for (const e of tramos) { g.beginPath(); traza(red[e][2]); g.lineWidth = 5.5; g.strokeStyle = colorDe(estados[red[e][0]].corregido); g.stroke(); }
  // Puntas
  g.textBaseline = "middle"; puntas.forEach((p, i) => {
    const x = X(p.p[0]), y = Y(p.p[1]); g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 3; g.strokeStyle = "#0a0d12"; g.stroke();
    g.font = `600 15px ${letra}`; const w = g.measureText(p.n).width + 18, h = 28, o = puntas[1 - i].p, L = [[x + 14, y - h / 2], [x - w - 14, y - h / 2], [x - w / 2, y - h - 13], [x - w / 2, y + 13]].filter(([a, b]) => a > 6 && a + w < W - 6 && b > 6 && b + h < H - 6), [a, b] = L.find(([a, b]) => !toca(a, b, w, h) && !choca(a, b, w, h)) ?? L[0] ?? [Math.max(6, Math.min(W - w - 6, x + 14)), Math.max(6, y - h / 2)];
    g.beginPath(); g.roundRect ? g.roundRect(a, b, w, h, 7) : g.rect(a, b, w, h); g.fillStyle = "#fff"; g.fill(); g.fillStyle = "#000"; g.fillText(p.n, a + 9, b + h / 2 + 1); puestas.push({ x: a, y: b, w, h }, { x: x - 8, y: y - 8, w: 16, h: 16 });
  });
  // Ciudades del camino
  g.font = `500 13.5px ${letra}`; let n = 0; const cand = lugares.filter((c) => c.hab >= 60 && !puntas.some((p) => p.n === c.n)).map((c) => { const x = X(c.p[0]), y = Y(c.p[1]); let d = 1e9; for (let i = 0; i < cerca.length; i += 2) d = Math.min(d, Math.hypot(cerca[i] - x, cerca[i + 1] - y)); return { c, x, y, d }; }).filter((z) => z.d < 30 && z.d / k < (z.c.hab >= 400 ? 330 : z.c.hab >= 100 ? 210 : 130) && z.x > 0 && z.x < W && z.y > 0 && z.y < H).sort((a, b) => b.c.hab - a.c.hab);
  for (const { c, x, y } of cand) {
    if (n >= 6) break; const w = g.measureText(c.n).width, h = 16, q = [[x + 11, y - h / 2], [x - w - 11, y - h / 2], [x - w / 2, y - h - 9], [x - w / 2, y + 9]].find(([a, b]) => a > 6 && a + w < W - 6 && b > 4 && b + h < H - 4 && !choca(a, b, w, h) && !toca(a, b, w, h)); if (!q || choca(x - 5, y - 5, 10, 10)) continue;
    g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#0a0d12"; g.stroke(); g.lineWidth = 4; g.strokeStyle = "#1b2029"; g.strokeText(c.n, q[0], q[1] + h / 2); g.fillStyle = "#e3e7ee"; g.fillText(c.n, q[0], q[1] + h / 2); puestas.push({ x: q[0], y: q[1], w, h }, { x: x - 5, y: y - 5, w: 10, h: 10 }); n++;
  }
  g.font = `500 12.5px ${letra}`; g.fillStyle = "#8790a0"; const vistos = new Set();
  for (const [e, c] of [...poligonos].sort((a, b) => b[1].length - a[1].length)) { // el punto del estado más lejos de la ruta y dentro del cuadro
    if (vistos.has(e)) continue; const nombre = estados[e].n, w = g.measureText(nombre).width, h = 14; let m = null, d = 0;
    for (let i = 1; i < 14; i++) for (let j = 1; j < 9; j++) { const x = (W * i) / 14, y = (H * j) / 9; if (x - w / 2 < 8 || x + w / 2 > W - 8 || y > H - 40 || choca(x - w / 2, y - h / 2, w, h) || toca(x - w / 2, y - h / 2, w, h)) continue; if (![[x - w / 2, y], [x, y], [x + w / 2, y]].every(([a, b]) => dentro(c, a, b))) continue; let l = 1e9; for (let t = 0; t < c.length; t += 2) l = Math.min(l, Math.hypot(X(c[t]) - x, Y(c[t + 1]) - y)); if (l > d) { d = l; m = [x, y]; } }
    if (!m || d < 11) continue; vistos.add(e); g.textAlign = "center"; g.fillText(nombre, ...m); g.textAlign = "left"; puestas.push({ x: m[0] - w / 2, y: m[1] - h / 2, w, h });
  }
  function dentro(c, a, b) { let s = false; for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) { const xi = X(c[i]), yi = Y(c[i + 1]), xj = X(c[j]), yj = Y(c[j + 1]); if (yi > b !== yj > b && a < ((xj - xi) * (b - yi)) / (yj - yi) + xi) s = !s; } return s; }
}
