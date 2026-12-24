// La 57 contada vehículo por vehículo. Cada tramo mide lo que mide la autopista dentro del municipio
// y cada raya es un robo registrado (izquierda) o un vehículo asegurado robado (derecha).
const suma = (a) => (a || []).reduce((x, y) => x + y, 0), n = (v) => v.toLocaleString("es-MX");
const CAMION = `<div class="marcha"><div class="haz"></div><img src="img/camion.webp" width="264" height="1145" alt="" decoding="async"></div>`;

export function la57(d, { calzada, fiscalia, aseguradoras, estado, tabla }) {
  const T = d.tramos.map((t) => ({ ...t, sf: suma(t.f), sa: t.a ? suma(t.a) : null }));
  let ancho = 0, largo = 0, tramos = [], camion = 0, marcha = null, haz = null;
  tabla.innerHTML = `<table><thead><tr><th scope="col">Municipio</th><th scope="col">Km de autopista</th><th scope="col">Robos en la fiscalía estatal</th><th scope="col">Vehículos asegurados robados</th></tr></thead><tbody>${T.map((t) => `<tr><td>${t.n}, ${t.e}</td><td>${t.km}</td><td>${n(t.sf)}</td><td>${t.sa === null ? "fuera de los 15" : n(t.sa) + ["", " *", " **"][t.dn || 0]}</td></tr>`).join("")}</tbody></table><p>AMIS publica solo los 15 municipios con más robos de cada corte. * De diciembre de 2022 a noviembre de 2025. ** De agosto de 2022 a julio de 2025.</p>`;

  function armar() {
    const W = calzada.clientWidth; if (!W || W === ancho) return; ancho = W;
    const chico = innerWidth <= 900, KM = chico ? 19 : 15, via = chico ? 104 : 226, cabeza = chico ? 46 : 0, fila = chico ? 8 : 11, alto = chico ? 5.5 : 7.5, cx = W / 2;
    const filasDe = (t) => Math.max(1, Math.floor((Math.round(t.km * KM) - 8) / fila)), columnas = Math.max(...T.map((t) => Math.ceil(Math.max(t.sf, t.sa || 0) / filasDe(t)))), paso = Math.min(chico ? 2.9 : 3.8, (cx - via / 2 - 9 - (chico ? 14 : 170)) / columnas); // que la mancha más ancha siempre quepa
    let y = 0, edo = null, html = ""; tramos = [];
    for (const t of T) {
      if (edo !== t.e) { if (edo) { const h = chico ? 130 : 170; html += `<div class="limite" style="top:${y}px;height:${h}px"><p><small>Límite de estados</small>${t.e}</p></div>`; y += h; } edo = t.e; }
      const h = Math.round(t.km * KM) + cabeza, filas = filasDe(t);
      const rayas = (total, s) => { let o = ""; for (let i = 0; i < total; i++) o += `M${(cx + s * (via / 2 + 9 + Math.floor(i / filas) * paso)).toFixed(1)} ${cabeza + 4 + (i % filas) * fila}v${alto}`; return o; };
      const dibujo = `<path class="f" d="${rayas(t.sf, -1)}"/><path class="a" d="${rayas(t.sa || 0, 1)}"/>`, svg = (c) => `<svg class="${c}" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${dibujo}</svg>`;
      html += `<div class="mun" style="top:${y}px;height:${h}px">${svg("lejos")}${svg("pasado")}<p class="i"><b>${t.n}</b> <span>${n(t.sf)}</span></p><p class="d">${t.sa === null ? "Fuera de los 15 de AMIS" : `<b>${n(t.sa)}</b>`}</p></div>`;
      tramos.push({ y, h, e: t.e, f: t.sf, a: t.sa }); y += h;
    }
    const q = tramos[10], fin = tramos[13], cola = chico ? 250 : 380; largo = y; calzada.style.setProperty("--cola", cola + "px"); // la carretera sigue un tramo más y se pierde en lo oscuro, así el tráiler frena antes del texto
    calzada.style.height = y + cola + "px"; calzada.style.setProperty("--via", via + "px"); calzada.style.setProperty("--ancho", (chico ? via : 292) + "px");
    calzada.innerHTML = `<div class="asfalto"></div>${html}<div class="vacio" style="top:${q.y + cabeza + 40}px;height:${fin.y - q.y - 80}px"><p>La página cargó bien. La fiscalía de Querétaro no anotó un solo robo a transportista en estos tres años. Todo indica que los lleva la federal.</p></div><div class="camion">${CAMION}</div>`;
    calzada.querySelectorAll(".pasado").forEach((e, i) => { tramos[i].s = e; }); marcha = calzada.querySelector(".marcha"); haz = calzada.querySelector(".haz"); camion = -1; mover();
  }
  // Cada estado abre su propia cuenta, así Querétaro cierra con la suya. Solo suman los municipios que tienen las dos cifras.
  function mover() {
    if (!tramos.length) return; const r = calzada.getBoundingClientRect(); if (r.bottom < -300 || r.top > innerHeight + 300) return;
    const y = Math.round(Math.max(0, Math.min(largo, innerHeight * 0.62 - r.top))); if (y === camion) return; camion = y; haz.style.setProperty("--corre", `${-(marcha.offsetTop + haz.offsetTop)}px`); // el asfalto alumbrado es el mismo que pisa
   
    let i = 0; tramos.forEach((t, k) => { if (y >= t.y) i = k; }); const aqui = tramos[i].e; let j = i; while (j > 0 && tramos[j - 1].e === aqui) j--;
    let f = 0, a = 0, hay = false;
    tramos.forEach((t, k) => {
      const u = Math.max(0, Math.min(1, (y - t.y) / t.h)); if (t.u !== u) { t.u = u; t.s.style.visibility = u ? "visible" : "hidden"; t.s.style.clipPath = u < 1 ? `inset(0 0 ${Math.round(t.h * (1 - u))}px 0)` : "none"; }
      if (k >= j && k <= i && t.a !== null) { f += t.f * u; a += t.a * u; hay = true; }
    });
    fiscalia.textContent = n(Math.round(f)); aseguradoras.textContent = hay ? n(Math.round(a)) : "0"; if (estado.textContent !== aqui) estado.textContent = aqui;
  }
  armar(); let pide = 0; const al = () => { if (!pide) pide = requestAnimationFrame(() => { pide = 0; mover(); }); };
  addEventListener("scroll", al, { passive: true }); new ResizeObserver(armar).observe(calzada);
  return { avance: () => (largo ? Math.max(0, Math.min(1, (innerHeight * 0.62 - calzada.getBoundingClientRect().top) / largo)) : 0) };
}
