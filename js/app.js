import { colores, factorHora } from "./luz.js";
import { crearMapa } from "./mapa.js";
import { entender, responder, redondo } from "./consulta.js";
import { la57 } from "./la57.js";
import { leer, ordenar } from "./lista.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const raiz = document.documentElement, quieto = matchMedia("(prefers-reduced-motion: reduce)");
const pesos = (n) => Math.round(n).toLocaleString("es-MX"), hh = (h) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const corto = (n) => n >= 1e6 ? `${(n / 1e6).toLocaleString("es-MX", { maximumFractionDigits: 1 })} ${n === 1e6 ? "millón" : "millones"}` : pesos(n);
const tarda = (h) => { const m = Math.round(h * 60 / 5) * 5; return Math.abs(m) < 5 ? "lo mismo" : `${Math.abs(m) < 90 ? Math.abs(m) + " minutos" : Math.abs(h).toFixed(1) + " horas"} ${m > 0 ? "más" : "menos"}`; };
const traer = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
const estado = { hora: 22, q: null, r: null, modo: "corregido", voz: false };
let turnoVisto = null, PAIS = [], mapa = null, franja = [1, 1, 1, 1], rutas = null, ciudades = [], letreros = [], escena = "inicio", parcial = null, pendiente = null;

// ---------- hora y luz ----------
function ponerHora(h, { desde = "barra" } = {}) {
  estado.hora = h; const p = colores(h);
  if (p !== turnoVisto) { turnoVisto = p; for (const k in p) if (k !== "nombre") raiz.style.setProperty("--" + k, p[k]); raiz.dataset.turno = p.nombre; $("#color-alto").textContent = p.nombre === "noche" || p.nombre === "madrugada" ? "amarillo" : "rojo"; $('meta[name="theme-color"]').content = p.mar; }
  $$("[data-hora]").forEach((e) => { e.textContent = hh(h); });
  const f = factorHora(h, franja); const c = innerWidth <= 460, dia_ = c ? "" : " del día", F = f > 1.08 ? `${c ? "" : "Riesgo "}${f.toFixed(1)} veces el promedio${dia_}` : f < .92 ? `${c ? "" : "Riesgo "}${Math.round(100 * (1 - f))} % bajo el promedio${dia_}` : `${c ? "Cerca del" : "Riesgo cerca del"} promedio${dia_}`;
  const b = $("#hora"); if (desde !== "barra") b.value = h; decirHora(F);
  mapa?.hora(h, { suave: desde !== "dia" });
  if (estado.q && desde !== "consulta") { estado.q.hora = h % 24; pintar(false); } else peine();
}
const decirHora = (t) => { $("#factor").textContent = t; $("#hora").setAttribute("aria-valuetext", `${hh(estado.hora)}, ${t}`); };
// Un peine de 96 rayas, una cada cuarto de hora. Sin ruta muestra el país y con ruta muestra esa ruta.
function peine() {
  const r = estado.r, c = r ? curvaDe(estado.q, r) : null, v = Array.from({ length: 96 }, (_, i) => { const x = i / 4; return c ? c[Math.floor(x)] * (1 - (x % 1)) + c[(Math.floor(x) + 1) % 24] * (x % 1) : factorHora(x, franja); }), M = Math.max(...v);
  const aqui = Math.round((estado.hora % 24) * 4) % 96, g = ["", ""]; v.forEach((y, i) => { g[i === aqui ? 1 : 0] += `M${(i * 960 / 95).toFixed(1)} 50V${(50 - 46 * y / M).toFixed(1)}`; });
  $("#peine").innerHTML = `<path d="${g[0]}"/><path class="aqui" d="${g[1]}"/>`;
}
const curvaDe = (q, r) => { const R = rutas.rutas[`${Math.min(q.origen, q.destino)}-${Math.max(q.origen, q.destino)}`], x = r.conviene === "desvio" ? R.b : R.a; return q.origen < q.destino ? x.p : x.q ?? x.p; };
let dia = 0;
function verDia() {
  const b = $("#dia"); if (dia) { cancelAnimationFrame(dia); dia = 0; b.textContent = "Ver un día completo"; guardarEnlace(); return; }
  b.textContent = "Detener"; const h0 = estado.hora, t0 = performance.now(), D = quieto.matches ? 24000 : 14000; let paso = -1;
  const f = (t) => { const u = Math.min(1, (t - t0) / D), h = (h0 + 24 * u) % 24, k = quieto.matches ? Math.floor(h) : h; if (k !== paso) { paso = k; ponerHora(k, { desde: "dia" }); } if (u < 1) dia = requestAnimationFrame(f); else { dia = 0; b.textContent = "Ver un día completo"; ponerHora(h0, { desde: "dia" }); } };
  dia = requestAnimationFrame(f);
}

// ---------- respuesta ----------
function pintar(mover = true) {
  const { q } = estado, r = responder(q, rutas); estado.r = r; if (!r) return;
  const A = r.conviene === "desvio" ? r.desvio : r.principal, na = ciudades[q.origen].n, nb = ciudades[q.destino].n, li = [];
  $("#r-ruta").textContent = `${na} a ${nb}`;
  $("#r-cifra").innerHTML = `<span>1 de cada</span> <b>${redondo(A.unoEn)}</b> <small>viajes termina en robo ${r.conviene === "desvio" ? "por el desvío, " : ""}si sale a las ${hh(q.hora)}</small>`;
  if (A.horas < 12 && Math.abs(r.mejorHora - q.hora) >= 1 && r.unoEnMejor > 1.15 * A.unoEn) li.push(`Salir a las ${hh(r.mejorHora)} lo baja a 1 de cada ${redondo(r.unoEnMejor)}${r.ahorroHora >= 50 ? ` y quita ${pesos(redondoN(r.ahorroHora))} pesos de pérdida esperada por viaje` : ""}. <button type="button" data-ir="${r.mejorHora}">Probar esa hora</button>`);
  else if (A.horas < 12) li.push("Ya estás en una de las mejores horas para salir.");
  else li.push("El viaje pasa de 12 horas y el cálculo no incluye descansos, así que no proponemos hora de salida.");
  const R0 = rutas.rutas[`${Math.min(q.origen, q.destino)}-${Math.max(q.origen, q.destino)}`], via = R0.b?.via && (q.origen < q.destino ? R0.b.via : [...R0.b.via].reverse()), por = via ? `por ${via.length > 1 ? `${via.slice(0, -1).join(", ")} y ${via[via.length - 1]}` : via[0]}` : "por el desvío";
  const caseta = r.ahorroCasetas > 100 ? ` Además ahorraría cerca de ${redondo(r.ahorroCasetas)} pesos en casetas, según tarifas en parte estimadas.` : "";
  if (r.conviene === "desvio") li.push(`Este cálculo va ${por}. Baja el riesgo ${Math.round(100 * r.bajaRiesgo)} % y tarda ${tarda(r.desvio.horas - r.principal.horas)} que la ruta principal, que va en 1 de ${redondo(r.principal.unoEn)}.${caseta}`);
  else if (r.desvio && r.valorDeCorte) li.push(`Hay un desvío ${por} con ${Math.round(100 * r.bajaRiesgo)} % menos riesgo. Solo por el robo que evita, se paga con cargas de más de ${corto(Math.ceil(r.valorDeCorte / 1e5) * 1e5)}.${caseta}${r.desvio.operacion < r.principal.operacion ? " Contando esas casetas ya sale más barato que la ruta principal." : ""}`);
  else li.push("No hay un desvío que valga la pena. Tendría que bajar el riesgo 20 % sin alargar mucho el viaje.");
  $("#r-consejos").innerHTML = li.map((x) => `<li>${x}</li>`).join("");
  $("#r-cuenta").innerHTML = [["Distancia y tiempo", `${pesos(A.km)} km, ${A.horas.toFixed(1)} h`], ["Llegada, sin paradas", `${hh((q.hora + A.horas) % 24)}${q.hora + A.horas >= 24 ? `, +${Math.floor((q.hora + A.horas) / 24)} d` : ""}`], ["Diésel", pesos(A.diesel)], [A.casetaEstimada > .1 ? "Casetas, parte estimada" : "Casetas", pesos(A.casetas)], ["Tiempo de la unidad", pesos(A.tiempo)], ["Pérdida esperada por robo", pesos(A.perdida)], ["Total por viaje, en pesos", pesos(A.operacion + A.perdida), "suma"], ["Solo de robo al año, con 100 viajes al mes", pesos(Math.round(A.perdida * 12) * 100)]].map(([a, b, c]) => `<dt${c ? ' class="suma"' : ""}>${a}</dt><dd${c ? ' class="suma"' : ""}>${b}</dd>`).join("");
  $("#r-nota").textContent = `${estado.cerca ? `Usamos ${estado.cerca[1]} porque queda junto a ${estado.cerca[0]}. ` : ""}Es una estimación con datos públicos, todavía sin probar contra viajes reales.${A.mal >= .4 ? ` El ${Math.round(100 * A.mal)} % de este riesgo viene de zonas mal registradas por la fiscalía.` : ""}${A.sinDato >= .2 ? ` El ${Math.round(100 * A.sinDato)} % del camino cruza estados sin cifra propia de las aseguradoras, así que el riesgo real puede ser mayor.` : ""}`;
  const liga = location.host.includes("claude") ? "" : `\n${location.origin}${location.pathname}#q=${encodeURIComponent(frase(q))}`;
  const baja = A.horas < 12 && Math.abs(r.mejorHora - q.hora) >= 1 && r.unoEnMejor > 1.15 * A.unoEn, malo = A.sinDato >= .2 ? " Parte del camino cruza estados sin cifra propia de las aseguradoras, así que el riesgo puede ser mayor." : "";
  const recado = [`*${na} a ${nb}*, sale ${hh(q.hora)}, carga de ${pesos(q.valor)} pesos`, r.conviene === "desvio" ? `1 de cada ${redondo(A.unoEn)} viajes termina en robo si va ${por}. Por la ruta principal es 1 de cada ${redondo(r.principal.unoEn)}` : `1 de cada ${redondo(A.unoEn)} viajes termina en robo`, baja && `Si sale a las ${hh(r.mejorHora)} baja a 1 de cada ${redondo(r.unoEnMejor)}`, `El viaje cuesta ${pesos(A.operacion + A.perdida)} pesos contando la pérdida esperada por robo`, `Estimación de GeoRisk con datos públicos, sin probar todavía contra viajes reales.${malo}`].filter(Boolean).join("\n");
  $("#whats").href = `https://wa.me/?text=${encodeURIComponent(recado + liga)}`;
  $("#r-total").innerHTML = `El viaje cuesta <b>${pesos(A.operacion + A.perdida)} pesos</b>, y ${pesos(A.perdida)} son de robo esperado. <button type="button" id="ver-cuenta">Ver la cuenta</button>`;
  $("#ver-cuenta").onclick = () => $("#boleto").scrollIntoView({ block: "start", behavior: quieto.matches ? "auto" : "smooth" });
  const curva = curvaDe(q, r), medio = curva.reduce((x, y) => x + y, 0) / 24, veces = 1e6 / A.unoEn / medio; $("#respuesta").classList.toggle("alta", veces > 1.08);
  $("#r-rango").textContent = `${veces > 1.08 ? `Es ${veces.toFixed(1)} veces el promedio del día en esta ruta.` : veces < .92 ? `Es ${Math.round(100 * (1 - veces))} % menos que el promedio del día en esta ruta.` : "Está cerca del promedio del día en esta ruta."} Con otros supuestos, de 1 en ${redondo(A.unoEnBajo)} a 1 en ${redondo(A.unoEnAlto)}.`;
  const nueva = $("#respuesta").hidden || mover; $("#respuesta").hidden = false; peine(); decirHora(`1 de cada ${redondo(A.unoEn)} en esta ruta`); if (nueva) { const b = $("#boleto"); b.classList.remove("imprime"); void b.offsetWidth; b.classList.add("imprime"); } $("#inicio").classList.add("con-respuesta");
  const tr = `${na} a ${nb}, salida ${hh(q.hora)}, carga de ${pesos(q.valor)} pesos`;
  $("#correo").href = `mailto:georisk.latam@gmail.com?subject=${encodeURIComponent("Prueba GeoRisk, " + na + " a " + nb)}&body=${encodeURIComponent("Hola. Me interesa esta ruta.\n\n" + tr + "\n\nEmpresa y número de unidades\n")}`;
  if (mover) {
    const g = (x) => x && (q.origen < q.destino ? x.geo : voltear(x.geo));
    mapa?.ruta({ geo: g(r.principal), desvio: r.desvio ? g(r.desvio) : null, principal: r.conviene === "desvio" ? "desvio" : "geo" }); encuadre(); marcarCiudades();
    guardarEnlace();
  }
}
const voltear = (g) => { const o = []; for (let i = g.length - 2; i >= 0; i -= 2) o.push(g[i], g[i + 1]); return o; };
function encuadre() {
  if (!estado.r || !mapa) return; const a = innerWidth <= 900, caja = $("#respuesta").getBoundingClientRect(), izq = $("#inicio .mando").getBoundingClientRect();
  mapa.encuadrar([...estado.r.principal.geo, ...(estado.r.desvio?.geo ?? [])], a ? { arriba: 84, derecha: 40, abajo: innerHeight * .64, izquierda: 40 } : { arriba: 110, derecha: Math.max(40, innerWidth - caja.left + 70), abajo: Math.min(innerHeight - izq.top + 34, innerHeight - 370), izquierda: 90 });
}
const punto = (n) => ciudades.find((c) => c.n === n).p, chico = () => innerWidth <= 900;
const frase = (q) => `${ciudades[q.origen].n} a ${ciudades[q.destino].n}, ${hh(q.hora)}, ${q.valor >= 1e6 && q.valor % 1e5 === 0 ? corto(q.valor) : `${pesos(q.valor)} pesos`}`;
function guardarEnlace() { if (!estado.q) return; const t = frase(estado.q); $("#texto").value = t; try { history.replaceState(null, "", `${location.pathname}#q=${encodeURIComponent(t)}`); } catch {} }
function verPais() { // el país a la derecha, para que el texto quede sobre el Pacífico
  if (chico()) mapa?.encuadrar(PAIS, { arriba: 76, derecha: 14, abajo: Math.max(innerHeight * .5, innerHeight - $("#inicio .mando").getBoundingClientRect().top - scrollY + 2), izquierda: 14 }); else mapa?.encuadrar(PAIS, { arriba: 84, derecha: 34, abajo: 118, izquierda: Math.min(innerWidth * .29, 470) });
}
function verCorredor() { const p = ["Ciudad de México", "Toluca", "Pachuca", "Querétaro", "San Luis Potosí"].flatMap(punto); mapa?.encuadrar(chico() ? p.slice(0, 2).concat(p.slice(6, 8)) : p, chico() ? { arriba: 50, derecha: 60, abajo: Math.min(innerHeight - 190, $("#cero .mando").offsetHeight + 150), izquierda: 60 } : { arriba: 130, derecha: 90, abajo: 190, izquierda: Math.min(innerWidth * .53, 820) }); }
function cerrar() {
  estado.q = estado.r = null; $("#respuesta").hidden = true; ponerHora(estado.hora, { desde: "cerrar" }); $("#inicio").classList.remove("con-respuesta"); mapa?.ruta(null); verPais(); marcarCiudades(); $("#aviso").textContent = "";
  $("#correo").href = "mailto:georisk.latam@gmail.com?subject=Prueba%20GeoRisk"; try { history.replaceState(null, "", location.pathname); } catch {} $("#texto").focus({ preventScroll: true });
}
const VECINOS = [[/\b(atizap[aá]n|naucalpan|cuautitl[aá]n(?: izcalli)?|tultitl[aá]n|tepotzotl[aá]n|lecher[ií]a)(?!\p{L})/iu, "Tlalnepantla"], [/\b(coacalco|tec[aá]mac)(?!\p{L})/iu, "Ecatepec"]], titulo = (t) => t.toLowerCase().replace(/(^|\s)\p{L}/gu, (x) => x.toUpperCase());
const llano = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function preguntar(texto, { hablado = false } = {}) {
  const av = $("#aviso"), q0 = estado.q; if (!texto.trim()) { av.textContent = "Escribe de dónde sale y a dónde va, por ejemplo «de Puebla a Veracruz»."; return; }
  const e = entender(texto, ciudades, { previo: q0 ?? parcial });
  const solo = entender(texto, ciudades), igual = q0 && e.origen === q0.origen && e.destino === q0.destino && (e.hora ?? q0.hora) === q0.hora && (e.valor ?? q0.valor) === q0.valor;
  if (igual && !e.desconocido && [solo.origen, solo.destino, solo.hora, solo.valor].every((x) => x === null)) { av.textContent = "No entendimos qué cambiar. Prueba con «¿y al mediodía?» o «¿y con 8 millones?»."; return; }
  if (!q0) { e.hora ??= parcial?.hora ?? null; e.valor ??= parcial?.valor ?? null; }
  if (e.desconocido) { av.textContent = `Todavía no tenemos «${e.desconocido}» en esta página. Prueba con ${ciudades.slice(0, 5).map((c) => c.n).join(", ")} u otra de las ${ciudades.length} ciudades del mapa.`; return; }
  if ((e.origen !== null && e.origen === e.destino) || (e.origen !== null && e.destino === null && llano(texto).split(llano(ciudades[e.origen].n)).length > 2)) { av.textContent = "El origen y el destino son la misma ciudad. Cambia uno de los dos."; return; }
  if (e.faltan.length) { if (!q0) parcial = { origen: e.origen, destino: e.destino, hora: e.hora, valor: e.valor }; av.textContent = e.faltan.length === 2 ? "Escribe de dónde sale y a dónde va, por ejemplo «de Puebla a Veracruz»." : e.faltan[0] === "destino" ? `¿A dónde va desde ${ciudades[e.origen].n}?` : `¿De dónde sale hacia ${ciudades[e.destino].n}?`; return; }
  if (dia) verDia(); parcial = null;
  estado.q = { origen: e.origen, destino: e.destino, hora: e.hora ?? estado.q?.hora ?? estado.hora % 24, valor: e.valor ?? estado.q?.valor ?? 1e6 };
  av.textContent = e.valor || estado.q.valor !== 1e6 ? "" : "Usamos una carga de un millón de pesos. Dinos otra cantidad para cambiarla.";
  const vec = VECINOS.map(([x, n]) => [x.exec(texto)?.[1], n]).find((x) => x[0]); if (vec) estado.cerca = [titulo(vec[0]), vec[1]]; else if (![q0?.origen, q0?.destino].some((k) => k === estado.q.origen || k === estado.q.destino)) estado.cerca = null;
  if (estado.modo !== "corregido") ponerModo("corregido"); ponerHora(estado.q.hora, { desde: "consulta" }); pintar();
  if (innerWidth <= 900) scrollTo({ top: 0, behavior: quieto.matches ? "auto" : "smooth" });
  if (hablado) decir(); else $("#r-ruta").focus({ preventScroll: true });
}

// ---------- voz ----------
const Oido = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Oido) {
  const b = $("#dictar"); b.hidden = false; let o = null;
  b.onclick = () => {
    if (o) { o.stop(); return; }
    speechSynthesis?.cancel(); o = new Oido(); o.lang = "es-MX"; o.interimResults = true; let fin = "";
    b.setAttribute("aria-pressed", "true"); $("#aviso").textContent = "Te escucho.";
    o.onresult = (e) => { const t = [...e.results].map((r) => r[0].transcript).join(" "); $("#texto").value = t; if (e.results[e.results.length - 1].isFinal) fin = t; };
    o.onerror = (e) => { $("#aviso").textContent = e.error === "not-allowed" ? "El navegador no dio permiso para usar el micrófono. Puedes escribir la ruta." : "No te escuché bien. Inténtalo otra vez o escribe la ruta."; };
    o.onend = () => { o = null; b.setAttribute("aria-pressed", "false"); if (fin) preguntar(fin, { hablado: true }); };
    o.start();
  };
}
function decir() {
  if (!("speechSynthesis" in window) || !estado.r) return; const t = `${$("#r-ruta").textContent}. ${$("#r-cifra").textContent}. ${[...$("#r-consejos").children].map((x) => x.firstChild.textContent).join(" ")}`;
  const u = new SpeechSynthesisUtterance(t); u.lang = "es-MX"; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

// ---------- escenas ----------
function ponerModo(m) {
  estado.modo = m; mapa?.modo(m); $$("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === m)));
  $("#modo-dice").textContent = m === "oficial" ? "Querétaro e Hidalgo casi se borran. Ahí también roban, pero los casos suelen quedar en la fiscalía federal." : "Con los vehículos asegurados que se robaron, la misma autopista vuelve a aparecer. En 17 estados no hay cifra propia, así que ahí la raya es un promedio y puede quedarse corta.";
}
function irEscena(n) {
  if (n === escena) return; escena = n; if (dia && n === "piso") verDia(); $("#reloj").classList.toggle("fuera", n === "piso"); $("#mapa").classList.toggle("fuera", n === "piso"); mapa?.pausar(n === "piso");
  if (n === "cero") { mapa?.ruta(null); verCorredor(); if (!cero) { cero = true; ponerModo("oficial"); } }
  if (n === "inicio") { ponerModo("corregido"); if (estado.r) pintar(); else verPais(); }
  marcarCiudades();
}
let cero = false;
function mirarEscena() { const y = innerHeight * .55, p = $(".piso").getBoundingClientRect().top, c = $("#cero").getBoundingClientRect().top; irEscena(p < y * .6 ? "piso" : c < y ? "cero" : "inicio");  $("#letreros").classList.toggle("fuera", escena === "piso" || (escena === "inicio" && scrollY > 70)); }

// ---------- letreros ----------
const FIJAS = ["Ciudad de México", "Monterrey", "Guadalajara", "Tijuana", "Mérida", "Veracruz", "Ciudad Juárez", "Culiacán"], CERO = ["Ciudad de México", "Querétaro", "San Luis Potosí", "Pachuca", "Toluca"];
function marcarCiudades() {
  const q = escena === "inicio" ? estado.q : null, ver = q ? [ciudades[q.origen].n, ciudades[q.destino].n] : escena === "cero" ? CERO : innerWidth < 600 ? FIJAS.slice(0, 5) : FIJAS;
  $("#letreros").replaceChildren(); letreros = ciudades.filter((c) => ver.includes(c.n)).map((c) => { const e = document.createElement("span"); e.textContent = c.n; if (q) e.className = "punta"; $("#letreros").append(e); return { e, c }; }); colocar();
}
function colocar() {
  if (!mapa) return; const cajas = [], s = $("#respuesta"), tope = !s.hidden && !chico() ? s.getBoundingClientRect().left - 6 : innerWidth - 8;
  for (const { e, c } of letreros) {
    const p = mapa.proyectar(c.p[0], c.p[1], 0), w = e.offsetWidth, h = e.offsetHeight; let x = p.x + 8, y = p.y - h - 6; if (x + w > tope) x = p.x - w - 8;
    const choca = cajas.some((k) => x < k.x + k.w + 6 && x + w + 6 > k.x && y < k.y + k.h + 2 && y + h + 2 > k.y); if (choca && e.className) y = p.y + 10;
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; e.style.opacity = p.visible && (!choca || e.className) ? 1 : 0; if (!choca) cajas.push({ x, y, w, h });
  }
}

// ---------- aciertos ----------
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], LARGO = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"], mm = (m) => +m.slice(5) - 1;
function aciertos(d) {
  $("#pronostico").innerHTML = d.pronostico.map((p) => `<div><span>${LARGO[mm(p.m)]} de ${p.m.slice(0, 4)}</span><b>${p.centro}</b><small>de ${p.bajo} a ${p.alto}</small></div>`).join("");
  const H = d.historia, F = d.pronostico, n = H.length + F.length, ang = innerWidth < 700, W = ang ? 420 : 1200, A = ang ? 300 : 380, L = 44, B = 34, max = 900, x = (i) => L + 10 + (W - L - 24) * i / (n - 1), y = (v) => 14 + (A - B - 14) * (1 - v / max), t = ang ? 5 : 13;
  const ejes = [0, 300, 600, 900].map((v) => `<line class="eje" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 5}" text-anchor="end">${v}</text>`).join(""), T = [...H, ...F];
  const años = T.map((h, i) => (mm(h.m) === 0 || (!ang && mm(h.m) === 6)) && i < n - 1 ? `<text x="${x(i)}" y="${A - 8}" text-anchor="middle">${mm(h.m) === 0 ? h.m.slice(0, 4) : MES[6]}</text>` : "").join("");
  $("#grafica").innerHTML = `<svg viewBox="0 0 ${W} ${A}" role="img" aria-label="Denuncias por mes y pronóstico del mes anterior, de enero de 2024 a enero de 2027">${ejes}${años}${F.map((p, i) => `<rect class="rango" x="${x(H.length + i) - t}" width="${2 * t}" y="${y(p.alto)}" height="${y(p.bajo) - y(p.alto)}"/>`).join("")}${H.map((h, i) => `<line class="real" x1="${x(i)}" x2="${x(i)}" y1="${y(0)}" y2="${y(h.real)}" stroke-width="${ang ? 4 : 11}"/>`).join("")}${T.map((h, i) => `<line class="pron" x1="${x(i) - t}" x2="${x(i) + t}" y1="${y(h.pron ?? h.centro)}" y2="${y(h.pron ?? h.centro)}"/>`).join("")}<line class="cursor" y1="10" y2="${A - B}" visibility="hidden"/><rect x="${L}" y="0" width="${W - L}" height="${A - B}" fill="transparent"/></svg><div class="globo" hidden></div>`;
  const g = $("#grafica"), s = g.querySelector("svg"), cur = g.querySelector(".cursor"), gl = g.querySelector(".globo");
  s.onpointermove = (e) => { const R = s.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - R.left) / R.width * W - L - 10) / (W - L - 24) * (n - 1)))), h = T[i], px = x(i) / W * R.width; cur.setAttribute("x1", x(i)); cur.setAttribute("x2", x(i)); cur.setAttribute("visibility", "visible"); gl.hidden = false; gl.innerHTML = `<b>${LARGO[mm(h.m)]} de ${h.m.slice(0, 4)}</b>${h.real != null ? `Registradas ${h.real}<br>El modelo habría dicho ${h.pron}<br>${h.pron > h.real ? "De más" : "De menos"} por ${Math.abs(Math.round(100 * (h.pron / h.real - 1)))} %` : `Pronóstico ${h.centro}<br>De ${h.bajo} a ${h.alto}`}`; gl.style.left = Math.min(Math.max(0, px + 14), R.width - gl.offsetWidth) + "px"; if (px + 14 + gl.offsetWidth > R.width) gl.style.left = px - gl.offsetWidth - 14 + "px"; };
  s.onpointerdown = s.onpointermove; s.onpointerleave = (e) => { if (e.pointerType !== "mouse") return; cur.setAttribute("visibility", "hidden"); gl.hidden = true; };
  $("#tabla").innerHTML = `<table><thead><tr><th scope="col">Mes</th><th scope="col">Registradas</th><th scope="col">Modelo</th><th scope="col">Error</th></tr></thead><tbody>${[...H].reverse().map((h) => `<tr><td>${LARGO[mm(h.m)]} ${h.m.slice(0, 4)}</td><td>${h.real}</td><td>${h.pron}</td><td>${h.pron >= h.real ? "+" : "−"}${Math.abs(Math.round(100 * (h.pron / h.real - 1)))} %</td></tr>`).join("")}</tbody></table>`;
}

// ---------- tus rutas ----------
const EJEMPLO = "Tlalnepantla a Querétaro, 5 am, 3 millones, 60 viajes\nPuebla a Veracruz, 10 pm, 2 millones, 40 viajes\nMonterrey a Nuevo Laredo, 2 pm, 5 millones, 80 viajes\nQuerétaro a Manzanillo, 10 pm, 8 millones, 12 viajes\nCiudad de México a Guadalajara, 4 am, 2 millones, 25 viajes";
const redondoN = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / p) * p; };
const sinHtml = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
function verLista() {
  const av = $("#aviso-rutas"), caja = $("#orden"); if (!rutas) { av.textContent = "Todavía estamos cargando los datos. Inténtalo en unos segundos."; return; }
  const { bien, mal } = leer($("#lista").value, ciudades, { hora: estado.hora % 24 });
  const fuera = mal.length ? `${mal.length === 1 ? "Un renglón quedó" : `${mal.length} renglones quedaron`} fuera. ${mal.slice(0, 3).map((m) => `«${m.linea.slice(0, 40)}», ${m.porque}`).join(". ")}.` : "";
  if (!bien.length) { caja.hidden = true; av.textContent = fuera || "Pega al menos una ruta, por ejemplo «Puebla a Veracruz, 4 am, 2 millones, 40 viajes»."; return; }
  const supuso = [...new Set(bien.flatMap((x) => x.supuso))], S = { "la hora": `salida a las ${hh(estado.hora)}`, "el valor": "carga de un millón de pesos", "los viajes": "30 viajes al mes" };
  av.textContent = [fuera, supuso.length && `Donde faltaba el dato usamos ${supuso.map((x) => S[x]).join(", ")}.`].filter(Boolean).join(" ");
  const o = ordenar(bien, rutas), M = o.filas[0].perdida, k = o.filas.length, cada = 1 / o.robos, una = Math.round(100 * M / o.perdida), baja = 1 - o.mejor / o.perdida;
  caja.hidden = false; caja.innerHTML = `<p class="grande" tabindex="-1">${k === 1 ? "En esta ruta" : `En estas ${k} rutas`} la pérdida esperada por robo es de ${pesos(redondoN(o.perdida))} pesos al año${k > 1 ? `, y ${una} % se va en una sola` : ""}.${baja > .03 ? ` Moviendo la salida a la mejor hora serían ${pesos(redondoN(o.mejor))}.` : ""}</p>
  <p>Equivale a ${cada > 1.5 ? `un robo cada ${cada < 10 ? cada.toFixed(1) : Math.round(cada)} años` : `${o.robos.toFixed(1)} robos al año`}. Es un promedio esperado y no descuenta lo que pague tu seguro.</p>
  <ol>${o.filas.map((f) => `<li><div><b>${sinHtml(ciudades[f.origen].n)} a ${sinHtml(ciudades[f.destino].n)}</b><span>${hh(f.hora)}, carga de ${corto(f.valor)}, ${Math.round(f.viajes)} viajes al mes</span></div><div class="cuanto"><b>${pesos(redondoN(f.perdida))}</b><span>pesos al año, 1 de cada ${redondo(f.unoEn)} viajes</span></div><div class="rayas" style="--n:${Math.max(1, Math.round(100 * f.perdida / M))}" aria-hidden="true"></div><p>${f.horas >= 12 ? "Pasa de 12 horas y no contamos los descansos, así que no proponemos hora." : f.mejorHora === null ? "Ya sale a una de sus mejores horas." : `Saliendo a las ${hh(f.mejorHora)} serían ${pesos(redondoN(f.perdidaMejor))}.`}${f.desvio ? " Ya cuenta el desvío." : ""}${f.sinDato >= .2 ? " Cruza estados sin cifra propia de las aseguradoras, así que puede ser mayor." : ""}</p></li>`).join("")}</ol><button type="button" id="copiar-orden">Copiar para Excel</button>`;
  caja.querySelector(".grande").focus({ preventScroll: true });
  $("#copiar-orden").onclick = async (e) => {
    const t = [["Origen", "Destino", "Hora", "Valor de la carga", "Viajes al mes", "Un robo cada tantos viajes", "Pérdida esperada al año", "Mejor hora", "Pérdida a la mejor hora"], ...o.filas.map((f) => [ciudades[f.origen].n, ciudades[f.destino].n, hh(f.hora), f.valor, Math.round(f.viajes), Math.round(f.unoEn), Math.round(f.perdida), f.mejorHora === null ? "" : hh(f.mejorHora), Math.round(f.perdidaMejor)])].map((x) => x.join("\t")).join("\n");
    try { await navigator.clipboard.writeText(t); e.target.textContent = "Tabla copiada"; } catch { e.target.textContent = "El navegador no dejó copiar"; } setTimeout(() => { e.target.textContent = "Copiar para Excel"; }, 2500);
  };
}
$("#f-rutas").onsubmit = (e) => { e.preventDefault(); verLista(); };
$("#ejemplo-rutas").onclick = () => { $("#lista").value = EJEMPLO; verLista(); };

// ---------- hoja de muestra ----------
function hoja(A) { // sale de los mismos datos y la misma cuenta que la consulta
  const o = ciudades.findIndex((c) => c.n === "Tlalnepantla"), d = ciudades.findIndex((c) => c.n === "Guadalajara"), r = responder({ origen: o, destino: d, hora: 22, valor: 2e6 }, rutas), c = curvaDe({ origen: o, destino: d }, { conviene: "principal" }), M = Math.max(...c), alta = c.indexOf(M), baja = c.indexOf(Math.min(...c)), u = A?.historia[A.historia.length - 1];
  $("#hoja").innerHTML = `<h3>Hoja de muestra, Tlalnepantla a Guadalajara</h3><svg viewBox="0 0 240 64" aria-hidden="true">${c.map((v, i) => `<path class="${i === alta ? "alta" : i === baja ? "baja" : ""}" d="M${i * 10 + 5} 64V${(64 - 60 * v / M).toFixed(1)}"/>`).join("")}</svg><dl><dt>Peor hora para salir, ${hh(alta)}</dt><dd>1 en ${redondo(1e6 / c[alta])}</dd><dt>Mejor hora para salir, ${hh(baja)}</dt><dd>1 en ${redondo(1e6 / c[baja])}</dd>${r.valorDeCorte ? `<dt>A las 22:00, solo por el robo que evita, el desvío se paga con carga de más de</dt><dd>${corto(Math.ceil(r.valorDeCorte / 1e5) * 1e5)}</dd>` : ""}${u ? `<dt>Fiscalías estatales en ${LARGO[mm(u.m)].toLowerCase()}, pronóstico y dato</dt><dd>${u.pron} y ${u.real}</dd>` : ""}</dl><p>Hecha con lo mismo que calcula esta página. La de tu empresa baja a municipio y hora.</p>`;
}

// ---------- arranque ----------
$("#hora").oninput = (e) => { if (dia) verDia(); ponerHora(+e.target.value); };
$("#hora").onchange = guardarEnlace; $("#dia").onclick = verDia; $("#cerrar").onclick = cerrar;
function pedir(t) { if (rutas) return preguntar(t); if (fallo) return; pendiente = t; $("#aviso").textContent = "Cargando los datos. La respuesta sale en cuanto terminen."; }
let fallo = false;
$("#consulta").onsubmit = (e) => { e.preventDefault(); pedir($("#texto").value); };
$("#ejemplos").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("#texto").value = b.textContent; estado.q = parcial = null; pedir(b.textContent); } };
$("#r-consejos").onclick = (e) => { const b = e.target.closest("[data-ir]"); if (b) { ponerHora(+b.dataset.ir, { desde: "boton" }); guardarEnlace(); $("#r-ruta").focus({ preventScroll: true }); } };
$$("[data-modo]").forEach((b) => { b.onclick = () => ponerModo(b.dataset.modo); });
$("#copiar").onclick = async (e) => { try { await navigator.clipboard.writeText("georisk.latam@gmail.com"); e.target.textContent = "Correo copiado"; } catch { e.target.textContent = "Selecciona el correo y cópialo"; } setTimeout(() => { e.target.textContent = "Copiar el correo"; }, 2500); };
$$(".cabeza a[href^='#'], .varias a").forEach((a) => { a.onclick = (e) => { e.preventDefault(); const d = $(a.getAttribute("href")); d.scrollIntoView(); d.tabIndex = -1; d.focus({ preventScroll: true }); }; });
let quietud = 0, dormido = false; const despierta = () => { clearTimeout(quietud); if (dormido && escena !== "piso") mapa?.pausar(false); dormido = false; quietud = setTimeout(() => { if (!dia && escena !== "piso") { dormido = true; mapa?.pausar(true); } }, 30000); }; // sin nadie enfrente, el mapa descansa
 ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"].forEach((n) => addEventListener(n, despierta, { passive: true }));
addEventListener("keydown", (e) => { if (e.key === "Escape" && estado.r && escena === "inicio") cerrar(); });
addEventListener("scroll", mirarEscena, { passive: true }); let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (A) aciertos(A); marcarCiudades(); if (escena === "inicio") estado.r ? encuadre() : verPais(); else if (escena === "cero") verCorredor(); }, 180); });
const ahora = new Date(), AHORA = Math.floor((ahora.getHours() + ahora.getMinutes() / 60) * 4) / 4;
let A = null; ponerHora(AHORA, { desde: "inicio" });
traer("datos/ruta57.json").then((d) => la57(d, { calzada: $("#calzada"), fiscalia: $("#c-f"), aseguradoras: $("#c-a"), estado: $("#c-e"), tabla: $("#tabla57") })).catch(() => { $("#tira").textContent = "No se pudo cargar la 57. Recarga la página."; });
traer("datos/aciertos.json").then((d) => { A = d; aciertos(d); if (rutas) hoja(d); }).catch(() => { $("#grafica").textContent = "No se pudo cargar la gráfica. Recarga la página."; });
Promise.all([traer("datos/mapa.json"), traer("datos/rutas.json")]).then(([m, r]) => {
  franja = m.franja; rutas = r; ciudades = r.ciudades; PAIS = m.contorno.reduce((x, y) => (y.length > x.length ? y : x)); mapa = crearMapa($("#mapa"), m, { alCuadro: colocar }); hoja(A); window.georisk = { mapa, estado, ponerHora };
  if (!mapa) { $("#mapa").hidden = $("#letreros").hidden = true; $(".palanca").hidden = $("#modo-dice").hidden = true; } ponerModo("corregido"); ponerHora(AHORA, { desde: "inicio" }); verPais(); marcarCiudades(); mirarEscena();
  const q = new URLSearchParams(location.hash.slice(1)).get("q") ?? new URLSearchParams(location.search).get("q"); if (pendiente ?? q) { const t = (pendiente ?? q).slice(0, 200); $("#texto").value = t; preguntar(t); }
}).catch((e) => { fallo = true; console.error(e); $("#aviso").textContent = "No se pudieron cargar los datos del mapa. Recarga la página o escríbenos a georisk.latam@gmail.com."; });
