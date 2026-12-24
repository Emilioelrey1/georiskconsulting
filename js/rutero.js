// Rutas entre casi cualquier par de lugares del país. Módulo sin dependencias, sirve en el navegador y en node.
// Lo que baja trae solo el riesgo total de cada ruta y cómo se reparte en las horas de viaje. El trazo se vuelve a calcular aquí con la red pública.
//
//   await iniciar({ base: "datos/rutas/", red: mapa.red });     red es la lista `red` de mapa.json, en el mismo orden
//   lugares()            [{ i, n, e, estado, p, hab, alias }]
//   buscar("san juan del rio")   candidatos de mejor a peor, { i, n, estado, hab, km, cerca, exacto }, y .dudoso si hay que preguntar cuál
//   await ruta(i, j)     { a, b? } con la misma forma que rutas.json. p es de menor a mayor índice y q es el regreso. null si los dos son el mismo punto
//   probabilidad(ruta.a.perfil, 22.5, [[5, .5]])   a cualquier hora de salida y con pausas [horas manejadas, horas de descanso]
let D = null, V = null, T = null, base = "", leer = null, LUG = [], IND = [], ady = null;
const archivos = new Map(), arboles = new Map();
const deRed = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`No se pudo cargar ${u}`); return u.endsWith(".bin") ? r.arrayBuffer() : r.json(); };
const norma = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ, ]+/g, " ").replace(/\s+/g, " ").trim();

export async function iniciar({ base: b = "datos/rutas/", red, traer = deRed }) {
  base = b; leer = traer; const [l, r] = await Promise.all([leer(`${b}lugares.json`), leer(`${b}red.json`)]);
  if (red.length !== r.v.length) throw new Error("La red del mapa y la de las rutas no son la misma.");
  D = l; T = red; const E = r.v.length, s = l.supuestos, u = new Int32Array(E), v = new Int32Array(E), h = new Float64Array(E), w = new Float64Array(E), c = new Float64Array(E); let a = 0, N = 0;
  for (const [i, x] of r.caseta) c[i] = x;
  for (let i = 0; i < E; i++) {
    a += r.u[i]; u[i] = a; v[i] = a + r.v[i]; N = Math.max(N, u[i] + 1, v[i] + 1); const cam = red[i][1], t = r.tipo[i];
    h[i] = r.m[i] / 1000 / (t === "1" ? s.cuota : t === "2" ? s.ciudad : s.libre[cam > 2000 ? 0 : cam > 500 ? 1 : 2]); w[i] = Math.floor(1e6 * h[i] * (1 + .6 * Math.exp(-cam / 3000)) + .5);
  }
  const ini = new Int32Array(N + 1); for (let i = 0; i < E; i++) { ini[u[i] + 1]++; ini[v[i] + 1]++; } for (let i = 0; i < N; i++) ini[i + 1] += ini[i];
  const p = ini.slice(), vec = new Int32Array(2 * E), ar = new Int32Array(2 * E); for (let i = 0; i < E; i++) { vec[p[u[i]]] = v[i]; ar[p[u[i]]++] = i; vec[p[v[i]]] = u[i]; ar[p[v[i]]++] = i; }
  V = { u, v, h, w, c, m: r.m, of: r.oficial, sen: r.sentido, N }; ady = { ini, vec, ar };
  LUG = l.lugares.map(([n, e, x, y, hab, nodo, ...alias], i) => ({ i, n, e, estado: l.estados[e], p: [x, y], hab, alias, nodo }));
  IND = [...LUG.map((g) => ({ i: g.i, n: g.n, e: g.e, hab: g.i ? g.hab : 9000, km: 0, k: [g.n, ...g.alias].map(norma) })), ...l.otros.map(([n, e, i, km, hab, al]) => ({ i, n, e, hab, km, k: [n, al].filter(Boolean).map(norma) }))];
  return LUG;
}
export const lugares = () => LUG;

// ---------- nombres ----------
const EDOS = { 1: "ags", 2: "bc,baja california norte", 3: "bcs", 4: "camp", 5: "coah,coahuila de zaragoza", 6: "col", 7: "chis", 8: "chih", 9: "cdmx,df,distrito federal", 10: "dgo", 11: "gto", 12: "gro", 13: "hgo", 14: "jal", 15: "edomex,edo mex,mexico,edo de mexico", 16: "mich", 17: "mor", 18: "nay", 19: "nl,n l", 20: "oax", 21: "pue", 22: "qro", 23: "q roo,qroo", 24: "slp", 25: "sin", 26: "son", 27: "tab", 28: "tamps", 29: "tlax", 30: "ver", 31: "yuc", 32: "zac" };
function letras(a, b, tope) { // diferencias entre dos palabras, con tope para no gastar de más
  if (Math.abs(a.length - b.length) > tope) return 9; let q = [...Array(b.length + 1).keys()], o = [];
  for (let i = 1; i <= a.length; i++) { const f = [i]; for (let j = 1; j <= b.length; j++) { f[j] = Math.min(q[j] + 1, f[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) f[j] = Math.min(f[j], o[j - 2] + 1); } o = q; q = f; }
  return q[b.length];
}
const nota = (k, q) => (k === q ? 0 : k.replace(/^(ciudad|cd|san|santa|santiago) (de )?/, "") === q || k === `ciudad ${q}` ? 1 : k.startsWith(`${q} `) ? 1 : ` ${k} `.includes(` ${q} `) ? 2 : q.length > 2 && k.startsWith(q) ? 3 : q.length > 4 && k[0] === q[0] && letras(k, q, q.length > 8 ? 2 : 1) <= (q.length > 8 ? 2 : 1) ? 4 : 9);
export function buscar(texto, max = 8) {
  let q = norma(texto).replace(/^cd /, "ciudad "), edo = 0; if (/^(cdmx|df|d f|mexico|ciudad de mexico|distrito federal)$/.test(q)) q = "ciudad de mexico"; const sin = (s) => s.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const prueba = (q, edo) => IND.flatMap((x) => { if (edo && x.e !== edo) return []; const r = Math.min(...x.k.map((k) => nota(k, q))); return r < 9 ? [{ x, r }] : []; });
  let c = prueba(sin(q), 0);
  if (!c.some((o) => o.r < 2)) for (const [e, a] of Object.entries(D.estados).flatMap(([e, n]) => [n, ...(EDOS[e] ?? "").split(",")].map((a) => [+e, norma(a)])).sort((a, b) => b[1].length - a[1].length)) { // "Juárez, Nuevo León"
    const z = sin(q); if (!z.endsWith(` ${a}`)) continue; const k = prueba(z.slice(0, -a.length - 1).trim(), e); if (k.length) { c = k; edo = e; break; }
  }
  c.sort((a, b) => a.r - b.r || (a.r < 2 ? 0 : (a.x.km > 0) - (b.x.km > 0)) || b.x.hab - a.x.hab);
  const s = c.slice(0, max).map(({ x, r }) => ({ i: x.i, n: x.n, estado: D.estados[x.e], hab: x.hab, km: x.km, cerca: x.km ? LUG[x.i].n : null, exacto: r < 2 }));
  const m = c.filter((o) => o.r === c[0].r); s.dudoso = !edo && m.length > 1 && (c[0].r > 1 || m[1].x.hab > .15 * m[0].x.hab); return s;
}

// ---------- trazo ----------
function arbol(s) {
  let a = arboles.get(s); if (a) return a; const { ini, vec, ar } = ady, d = new Float64Array(V.N).fill(Infinity), pv = new Int32Array(V.N).fill(-1), q = [];
  const menor = (x, y) => x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  const mete = (x) => { let i = q.length; q.push(x); while (i) { const p = (i - 1) >> 1; if (!menor(x, q[p])) break; q[i] = q[p]; i = p; } q[i] = x; };
  const saca = () => { const r = q[0], x = q.pop(); if (q.length) { let i = 0; for (;;) { let h = 2 * i + 1; if (h >= q.length) break; if (h + 1 < q.length && menor(q[h + 1], q[h])) h++; if (!menor(q[h], x)) break; q[i] = q[h]; i = h; } q[i] = x; } return r; };
  d[s] = 0; mete([0, s]);
  while (q.length) { const [x, n] = saca(); if (x > d[n]) continue; for (let k = ini[n]; k < ini[n + 1]; k++) { const y = x + V.w[ar[k]], m = vec[k]; if (y < d[m]) { d[m] = y; pv[m] = ar[k]; mete([y, m]); } } }
  if (arboles.size > 80) arboles.delete(arboles.keys().next().value); arboles.set(s, pv); return pv;
}
const otro = (e, n) => (V.u[e] === n ? V.v[e] : V.u[e]);
function trazar(a, b, paso) {
  const t = [], hasta = (z) => { const pv = arbol(a), s = []; let n = z; while (n !== a) { const e = pv[n]; s.push(e); n = otro(e, n); } for (let i = s.length - 1; i >= 0; i--) t.push(s[i]); a = z; };
  for (const w of paso) if (w >= 32768) { t.push(w - 32768); a = otro(w - 32768, a); } else hasta(w); hasta(b); return t;
}
function linea(t, a) { // une los tramos en el sentido en que se recorren
  const g = []; for (const e of t) { const c = T[e][2], va = (V.u[e] === a) === (V.sen[e] === "1"); a = otro(e, a); for (let i = 0; i < c.length; i += 2) { const k = va ? i : c.length - 2 - i; if (g.length && g.at(-2) === c[k] && g.at(-1) === c[k + 1]) continue; g.push(c[k], c[k + 1]); } } return g;
}

// ---------- riesgo ----------
// Suma el perfil a partir de una hora de salida. Cada pausa corre el reloj de lo que falta.
export function probabilidad(perfil, salida, pausas = []) {
  const F = D.franja; let d = 0;
  for (let k = 0; k < perfil.length; k++) {
    let t = salida + k / 2; for (const [a, dura] of pausas) if (a <= k / 2) t += dura; t = ((t % 24) + 24) % 24; const b = Math.floor(t / 6), falta = (b + 1) * 6 - t;
    d += perfil[k] * (falta >= .5 ? F[b] : 2 * (falta * F[b] + (.5 - falta) * F[(b + 1) % 4]));
  }
  return 1 - Math.exp(-d);
}
const diez = (x) => Math.round(x / 10) * 10, cent = (x) => Math.round(x * 100) / 100;
function abrir(B, p, i, j) {
  const K = B.getUint8(p), K2 = B.getUint8(p + 1), d = Math.exp(B.getUint16(p + 2, true) / 65535 * 20 - 20), [bajo, alto, mal, sin, nw, hay] = [4, 5, 6, 7, 8, 9].map((o) => B.getUint8(p + o)), paso = []; p += 10;
  for (let k = 0; k < nw; k++, p += 2) paso.push(B.getUint16(p, true));
  const saca = (n) => { const s = []; let S = 0; for (let k = 0; k < n; k++) S += s[k] = B.getUint8(p++); return s.map((x) => d * x / S); }, perfil = saca(K), vuelta = saca(K2);
  const t = trazar(LUG[i].nodo, LUG[j].nodo, paso), s = D.supuestos; let m = 0, h = 0, c = 0, est = 0; for (const e of t) { m += V.m[e]; h += V.h[e]; c += V.c[e]; if (V.of[e] === "0") est += V.c[e]; }
  const km = m / 1000, horas = [...Array(24).keys()], ppm = (f) => horas.map((x) => Math.round(1e7 * probabilidad(f, x)) / 10);
  return [{ km: Math.round(km), h: Math.round(10 * h) / 10, die: diez(km / s.rendimiento * s.diesel), cas: diez(c), tie: diez(h * s.hora), p: ppm(perfil), q: ppm(vuelta), cest: c ? cent(est / c) : 0, bajo: bajo / 100, alto: alto / 100, mal: mal / 100, sin: sin / 100, geo: linea(t, LUG[i].nodo), perfil, vuelta, tramos: t }, p, hay];
}
function largo(B, p) { // bytes que ocupa un par
  const uno = (p) => 10 + 2 * B.getUint8(p + 8) + B.getUint8(p) + B.getUint8(p + 1); if (!B.getUint8(p)) return 1; const a = uno(p); return a + (B.getUint8(p + 9) ? uno(p + a) : 0);
}
export async function ruta(x, y) {
  const i = Math.min(x, y), j = Math.max(x, y); if (!(i >= 0) || i === j || !LUG[j]) return null; const o = (i + j) % 2 ? j : i, z = o === i ? j : i, k = D.porArchivo, f = Math.floor(o / k);
  if (!archivos.has(f)) { archivos.set(f, leer(`${base}${String(f).padStart(3, "0")}.bin`)); archivos.get(f).catch(() => archivos.delete(f)); }
  const B = new DataView(await archivos.get(f)); let p = 4 * k; for (let q = 0; q < o % k; q++) p += B.getUint32(4 * q, true);
  for (let q = 0; q < z; q++) { const a = Math.min(o, q), b = Math.max(o, q); if (q !== o && ((a + b) % 2 ? b : a) === o) p += largo(B, p); }
  if (!B.getUint8(p)) return null; const [a, sigue, hay] = abrir(B, p, i, j); return hay ? { a, b: abrir(B, sigue, i, j)[0] } : { a };
}
