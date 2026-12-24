// La 57 contada vehículo por vehículo. Cada tramo mide lo que mide la autopista dentro del municipio
// y cada raya es un robo registrado (izquierda) o un vehículo asegurado robado (derecha).
const suma = (a) => (a || []).reduce((x, y) => x + y, 0), n = (v) => v.toLocaleString("es-MX");
const CAMION = `<svg viewBox="0 0 44 150" width="44" height="150" aria-hidden="true"><path fill="#fff" d="M5 2h34v104H5z"/><path stroke="#c9c6bc" stroke-width="1.5" d="M5 36h34M5 70h34"/><path fill="#17150e" d="M17 106h10v8H17z"/><path fill="#d11a08" d="M7 114h30v26l-4 7H11l-4-7z"/><path fill="#17150e" d="M10 131h24l-3 7H13zM2 126h5v7H2zM37 126h5v7h-5z"/></svg>`;

export function la57(d, { calzada, fiscalia, aseguradoras, tabla }) {
  const T = d.tramos.map((t) => ({ ...t, sf: suma(t.f), sa: t.a ? suma(t.a) : null }));
  let ancho = 0, topes = [], pasa = null;
  tabla.innerHTML = `<table><thead><tr><th scope="col">Municipio</th><th scope="col">Km de autopista</th><th scope="col">Robos en la fiscalía</th><th scope="col">Vehículos asegurados</th></tr></thead><tbody>${T.map((t) => `<tr><td>${t.n}, ${t.e}</td><td>${t.km}</td><td>${n(t.sf)}</td><td>${t.sa === null ? "no se publica" : n(t.sa) + (t.dn ? " *" : "")}</td></tr>`).join("")}</tbody></table><p>* De diciembre de 2022 a noviembre de 2025, porque AMIS solo publicó esos meses para estos municipios.</p>`;

  function armar() {
    const W = calzada.clientWidth; if (!W || W === ancho) return; ancho = W;
    const chico = innerWidth <= 900, KM = chico ? 19 : 15, via = chico ? 58 : 84, cabeza = chico ? 30 : 0, fila = chico ? 8 : 11, alto = chico ? 5.5 : 7.5, cx = W / 2;
    const filasDe = (t) => Math.max(1, Math.floor((Math.round(t.km * KM) - 8) / fila)), columnas = Math.max(...T.map((t) => Math.ceil(Math.max(t.sf, t.sa || 0) / filasDe(t)))), paso = Math.min(chico ? 2.9 : 3.8, (cx - via / 2 - 9 - (chico ? 14 : 170)) / columnas); // que la mancha más ancha siempre quepa
    let y = 0, edo = null; const izq = [], der = [], rot = []; topes = [];
    for (const t of T) {
      if (edo !== t.e) {
        if (edo) { const h = chico ? 118 : 150; rot.push(`<div class="limite" style="top:${y}px;height:${h}px"><p><small>Límite de estados</small>${t.e}</p></div>`); y += h; }
        edo = t.e;
      }
      const h = Math.round(t.km * KM) + cabeza, filas = filasDe(t), y0 = y + cabeza + 4;
      const poner = (o, total, s) => { for (let i = 0; i < total; i++) { const f = i % filas, c = Math.floor(i / filas); o.push(`M${(cx + s * (via / 2 + 9 + c * paso)).toFixed(1)} ${(y0 + f * fila).toFixed(1)}v${alto}`); } };
      const a = izq.length, b = der.length; poner(izq, t.sf, -1); poner(der, t.sa || 0, 1);
      topes.push({ y, h, f0: a, a0: b, f: t.sf, a: t.sa || 0 });
      rot.push(`<div class="mun" style="top:${y}px;height:${h}px"><p class="i"><b>${t.n}</b><span>${n(t.sf)}</span></p><p class="d">${t.sa === null ? "AMIS no lo publica" : `<b>${n(t.sa)}</b>`}</p></div>`);
      y += h;
    }
    const q = topes[10], fin = topes[13], svg = (c) => `<svg class="${c}" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}" aria-hidden="true"><path class="f" d="${izq.join("")}"/><path class="a" d="${der.join("")}"/></svg>`;
    calzada.style.height = y + "px"; calzada.style.setProperty("--via", via + "px");
    calzada.innerHTML = `<div class="asfalto"></div>${svg("lejos")}${svg("pasado")}${rot.join("")}<div class="vacio" style="top:${q.y + cabeza + 40}px;height:${fin.y - q.y - 80}px"><p>La página cargó bien. Es que la fiscalía de Querétaro no anotó un solo robo a transportista en estos tres años.</p></div><div class="camion" aria-hidden="true">${CAMION}</div>`;
    pasa = calzada.querySelector(".pasado"); mover();
  }
  function mover() {
    if (!pasa) return; const r = calzada.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return;
    const y = Math.max(0, Math.min(r.height, innerHeight * 0.55 - r.top)); pasa.style.clipPath = `inset(0 0 ${Math.max(0, r.height - y).toFixed(0)}px 0)`;
    let f = 0, a = 0; for (const t of topes) { const u = Math.max(0, Math.min(1, (y - t.y) / t.h)); f += t.f * u; a += t.a * u; }
    fiscalia.textContent = n(Math.round(f)); aseguradoras.textContent = n(Math.round(a));
  }
  armar(); let pide = 0; const al = () => { if (!pide) pide = requestAnimationFrame(() => { pide = 0; mover(); }); };
  addEventListener("scroll", al, { passive: true }); new ResizeObserver(armar).observe(calzada);
}
