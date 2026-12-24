// Reparte un resultado nacional entre los 32 estados y lo pinta sobre el planeta.
// Los números salen de datos/elecciones.json, que hace el modelo en Python (reparto.py). Aquí solo se corre a todos los estados lo mismo hasta que el promedio da el nacional.
const $ = (s) => document.querySelector(s), una = (v) => v.toLocaleString("es-MX", { maximumFractionDigits: 1 }), il = (z) => 100 / (1 + Math.exp(-z));
const BLOQUE = { 2003: "el PAN", 2006: "el PAN", 2009: "el PAN", 2012: "el PAN", 2015: "el PRI con el PVEM", 2018: "el PRI con el PVEM y Nueva Alianza", 2021: "Morena con el PT y el PVEM", 2024: "Morena con el PT y el PVEM" };

export function repartir(E, N) {
  const L = Object.values(E), t = L.reduce((s, e) => s + e.w, 0); let a = -8, b = 8;
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (L.reduce((s, e) => s + e.w * il(e.z + m), 0) / t < N) a = m; else b = m; }
  return Object.fromEntries(Object.entries(E).map(([k, e]) => [k, il(e.z + (a + b) / 2)]));
}

export function elecciones(d, { mapa, poligonos, pais, nombres, chico }) {
  const lienzo = $("#estados"), g = lienzo.getContext("2d"), barra = $("#nacional"), sel = $("#e-estado"), E = d.estados, orden = Object.keys(E).sort((a, b) => nombres[a].localeCompare(nombres[b], "es"));
  let N = d.n24, R = repartir(E, N), elegido = "30", encima = null, W = 0, H = 0, dibujo = [];
  sel.innerHTML = orden.map((k) => `<option value="${k}"${k === elegido ? " selected" : ""}>${nombres[k]}</option>`).join("");

  // El lugar del número de cada estado es el punto de adentro que queda más lejos de sus orillas
  const dentro = (c, x, y) => { let s = false; for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) if (c[i + 1] > y !== c[j + 1] > y && x < ((c[j] - c[i]) * (y - c[i + 1])) / (c[j + 1] - c[i + 1]) + c[i]) s = !s; return s; };
  const orilla = (c, x, y) => { let m = 1e9; for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) { const dx = c[i] - c[j], dy = c[i + 1] - c[j + 1], t = Math.max(0, Math.min(1, ((x - c[j]) * dx + (y - c[j + 1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(c[j] + t * dx - x, c[j + 1] + t * dy - y)); } return m; };
  const centro = {}; for (const [e, c] of poligonos) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < c.length; i += 2) { x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]); }
    for (let i = 1; i < 26; i++) for (let j = 1; j < 26; j++) { const x = x0 + (x1 - x0) * i / 26, y = y0 + (y1 - y0) * j / 26; if (!dentro(c, x, y)) continue; const r = orilla(c, x, y); if (r > (centro[e]?.r ?? 0)) centro[e] = { x, y, r }; }
  }

  // Más claro es más voto. Es una sola escala de gris para no usar el color de ningún partido
  const tono = (v) => Math.max(0, Math.min(1, (v - 20) / 62)), gris = (v) => { const t = tono(v); return [22 + 226 * t, 25 + 225 * t, 32 + 221 * t].map(Math.round); };
  function medir() { const r = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; lienzo.width = Math.round(W * r); lienzo.height = Math.round(H * r); g.setTransform(r, 0, 0, r, 0, 0); if (lienzo.classList.contains("ve")) encuadrar(0); }
  function pintar() {
    if (!mapa) return; const q = mapa.proyector(); g.clearRect(0, 0, W, H); g.lineJoin = "round";
    dibujo = poligonos.map(([e, c]) => { const p = new Float32Array(c.length); for (let i = 0; i < c.length; i += 2) { const [x, y] = q(c[i], c[i + 1]); p[i] = x; p[i + 1] = y; } return [String(e), p]; });
    const traza = (p) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); };
    for (const [e, p] of dibujo) { g.beginPath(); traza(p); g.fillStyle = `rgb(${gris(R[e]).join(" ")} / .9)`; g.fill(); g.lineWidth = 1.1; g.strokeStyle = "rgb(0 0 0 / .85)"; g.stroke(); }
    for (const k of [encima, elegido]) if (k) { g.beginPath(); for (const [e, p] of dibujo) if (e === k) traza(p); g.lineWidth = 5; g.strokeStyle = "#000"; g.stroke(); g.lineWidth = k === elegido ? 2.6 : 1.8; g.strokeStyle = "#ff5230"; g.stroke(); }
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const [e, c] of Object.entries(centro)) { const [x, y] = q(c.x, c.y), [x2] = q(c.x + c.r, c.y), r = Math.abs(x2 - x); if (r < 9.5) continue; const t = Math.min(19, Math.max(12.5, r * .82)); g.font = `600 ${t}px Archivo, sans-serif`; g.fillStyle = tono(R[e]) > .42 ? "#000" : "#fff"; g.fillText(Math.round(R[e]), x, y + 1); }
  }
  function decir() {
    const e = E[elegido], v = R[elegido], m = d.margen, bajo = Math.max(0, v - m), alto = Math.min(100, v + m); sel.value = elegido;
    $("#e-queda").innerHTML = `<b>${Math.round(v)}<small>%</small></b> <span>y 8 de cada 10 veces entre ${Math.round(bajo)} y ${Math.round(alto)}</span>`;
    $("#e-contexto").textContent = `En 2024 sacaron ${Math.round(e.v24)} % y en 2021, ${Math.round(e.v21)} %.${e.g ? " Elige gubernatura en 2027." : ""}`;
    const n = Object.values(R).filter((x) => x > 50).length, dice = `${n === 0 ? "En ningún estado pasarían" : n === 32 ? "En los 32 estados pasarían" : `En ${n} ${n === 1 ? "estado" : "estados"} pasarían`} de la mitad`;
    document.querySelectorAll("[data-nac]").forEach((x) => { x.textContent = una(N); }); $("[data-nac-largo]").innerHTML = `${una(N)} % <i>en el país</i>`; $("#e-mitad").textContent = dice; barra.setAttribute("aria-valuetext", `${una(N)} por ciento. ${dice}`); $("#e-vuelve").disabled = N === d.n24;
  }
  function poner(n) { N = Math.round(n * 10) / 10; if (+barra.value !== N) barra.value = N; R = repartir(E, N); decir(); pintar(); }
  function elegir(k) { elegido = k; decir(); pintar(); }
  function encuadrar(ms = 1600) {
    if (!W) return medir(); const p = $(".e-inicio .mando").getBoundingClientRect(), v = $("#barra-e").offsetHeight || 118;
    const alto = chico() && H > 500; // en el teléfono de lado, el mapa va a la derecha como en la computadora
    mapa.encuadrar(pais, alto ? { arriba: 74, derecha: 12, abajo: Math.max(H * .5, H - (p.top + scrollY) + 6), izquierda: 12 } : { arriba: H > 500 ? 92 : 64, derecha: H > 500 ? 40 : 16, abajo: v + (H > 500 ? 26 : 8), izquierda: H > 500 ? Math.min(W * .36, 640) : W * .5 }, { ms, giro: 0, cabeceo: alto ? 6 : 16 }); pintar();
  }

  barra.min = 30; barra.max = 70; barra.step = .1; barra.oninput = () => poner(+barra.value); $("#e-vuelve").onclick = () => poner(d.n24); sel.onchange = () => elegir(sel.value);
  $("#e-marcas").innerHTML = [[30, "30 %"], [d.n21, "2021"], [d.n24, "2024"], [70, "70 %"]].map(([v, t]) => `<span style="--p:${(v - 30) / 40}">${t}</span>`).join("");
  const cual = (e) => { const r = lienzo.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return dibujo.find(([, p]) => dentro(p, x, y))?.[0] ?? null; };
  lienzo.onpointermove = (e) => { if (e.pointerType !== "mouse") return; const k = cual(e); if (k === encima) return; encima = k; lienzo.style.cursor = k ? "pointer" : ""; pintar(); };
  lienzo.onpointerleave = () => { if (encima) { encima = null; pintar(); } }; lienzo.onclick = (e) => { const k = cual(e); if (k) elegir(k); };

  // ---------- la prueba ----------
  $("#e-errores").innerHTML = `<h3>Puntos de error por estado, ocho elecciones</h3>${[["El modelo", d.media, 1], ["Mover a todos lo mismo que al país", d.parejo], ["Repetir la elección anterior", d.repetir]].map(([t, v, y]) => `<div class="falla${y ? " suyo" : ""}"><span>${t}</span><b>${v.toFixed(1)}</b><i style="--n:${(100 * v / d.repetir).toFixed(1)}%" aria-hidden="true"></i></div>`).join("")}`;
  const anio = $("#e-anio"); anio.innerHTML = [...d.pruebas].reverse().map((p) => `<option>${p.y}</option>`).join("");
  function prueba() {
    const p = d.pruebas.find((x) => x.y === +anio.value), F = [...p.f].sort((a, b) => b[2] - a[2]), T = F.flatMap((f) => f.slice(1)), alto = Math.ceil(Math.max(...T) / 10) * 10, bajo = Math.floor(Math.min(...T) / 10) * 10, peor = F.reduce((a, b) => (Math.abs(b[1] - b[2]) > Math.abs(a[1] - a[2]) ? b : a)), X = (v) => (100 * (v - bajo) / (alto - bajo)).toFixed(1);
    $("#e-grafica").innerHTML = F.map(([k, m, v]) => `<div class="fila"><span>${nombres[k]}</span><i style="--m:${X(m)}%;--v:${X(v)}%;--a:${X(Math.min(m, v))}%;--b:${(100 * Math.abs(m - v) / (alto - bajo)).toFixed(1)}%" aria-hidden="true"></i><em>${Math.round(v)}<small> dijo ${Math.round(m)}</small></em></div>`).join("");
    $("#e-nota").textContent = `En ${p.y} gobernaba ${BLOQUE[p.y]}, que sacó ${una(p.N)} % en el país. El modelo falló ${una(p.e)} puntos por estado en promedio, mover a todos lo mismo habría fallado ${una(p.u)} y repetir el resultado anterior, ${una(p.r)}. Lo peor fue ${nombres[peor[0]]}, por ${Math.round(Math.abs(peor[1] - peor[2]))} puntos.`;
  }
  anio.onchange = prueba; prueba(); medir(); poner(d.n24);
  return { encuadrar, pintar, medir, poner, elegir, quedan: () => R };
}
