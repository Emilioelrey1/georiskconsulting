import { factorHora, factorSuave, turno } from "./luz.js";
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
let PAIS = [], mapa = null, franja = [1, 1, 1, 1], rutas = null, ciudades = [], letreros = [], escena = "inicio", parcial = null, pendiente = null;

// ---------- hora y luz ----------
function ponerHora(h, { desde = "barra" } = {}) {
  estado.hora = h;
  $$("[data-hora]").forEach((e) => { e.textContent = hh(h); });
  const f = factorHora(h, franja), c = innerWidth <= 460, T = c ? "" : `${["De 0 a 6", "De 6 a 12", "De 12 a 18", "De 18 a 24"][turno(h)]}, `, D = c ? "" : " del día", F = f > 1.08 ? `${T}${f.toFixed(1)} veces el riesgo promedio${D}` : f < .92 ? `${T}${Math.round(100 * (1 - f))} % menos que el promedio${D}` : `${T}${c ? "C" : "c"}erca del promedio${D}`;
  const b = $("#hora"); if (desde !== "barra") b.value = h; decirHora(F);
  mapa?.hora(h, { suave: desde !== "dia" });
  if (estado.q && desde !== "consulta") { estado.q.hora = h % 24; pintar(false); } else peine();
}
const decirHora = (t) => { $("#factor").textContent = t; $("#hora").setAttribute("aria-valuetext", `${hh(estado.hora)}, ${t}`); };
// La curva del riesgo en el día. Sin ruta es la del país y con ruta la de esa ruta. Solo se rehace cuando cambia.
let curvaVista = null;
function peine() {
  const r = estado.r, c = r ? curvaDe(estado.q, r) : null, llave = c ? `${estado.q.origen}-${estado.q.destino}-${r.conviene}` : `pais${franja}`, Y = (v) => (50 - 44 * v / peine.M).toFixed(1);
  if (llave !== curvaVista) {
    curvaVista = llave; const v = Array.from({ length: 97 }, (_, i) => { const x = (i / 4) % 24; return c ? c[Math.floor(x)] * (1 - (x % 1)) + c[(Math.floor(x) + 1) % 24] * (x % 1) : factorSuave(x, franja); }); peine.v = v; peine.M = Math.max(...v);
    const d = v.slice(0, 96).map((y, i) => `${i ? "L" : "M"}${(i * 960 / 95).toFixed(1)} ${Y(y)}`).join(""); $("#peine .orilla").setAttribute("d", d); $("#peine .area").setAttribute("d", `${d}V50H0Z`);
  }
  const x = Math.min(95, (estado.hora % 24) * 4), i = Math.floor(x), y = peine.v[i] + (peine.v[i + 1] - peine.v[i]) * (x - i); $("#peine .aqui").setAttribute("d", `M${(x * 960 / 95).toFixed(1)} 50V${Y(y)}`);
}
const curvaDe = (q, r) => { const R = rutas.rutas[`${Math.min(q.origen, q.destino)}-${Math.max(q.origen, q.destino)}`], x = r.conviene === "desvio" ? R.b : R.a; return q.origen < q.destino ? x.p : x.q ?? x.p; };
let dia = 0;
function verDia() {
  const b = $("#dia"); if (dia) { cancelAnimationFrame(dia); dia = 0; b.textContent = "Ver un día completo"; $("#hora").step = "0.25"; ponerHora((Math.round(estado.hora * 4) / 4) % 24, { desde: "boton" }); guardarEnlace(); return; }
  b.textContent = "Detener"; $("#hora").step = "any"; const h0 = estado.hora, t0 = performance.now(), D = quieto.matches ? 24000 : 20000; let paso = -1;
  const f = (t) => { const u = Math.min(1, (t - t0) / D), h = (h0 + 24 * u) % 24, k = quieto.matches ? Math.floor(h) : h; if (k !== paso) { paso = k; ponerHora(k, { desde: "dia" }); } if (u < 1) dia = requestAnimationFrame(f); else { dia = 0; b.textContent = "Ver un día completo"; $("#hora").step = "0.25"; ponerHora(h0, { desde: "dia" }); } };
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
  $("#respuesta").hidden = false; peine(); decirHora(`1 de cada ${redondo(A.unoEn)} en esta ruta`); $("#inicio").classList.add("con-respuesta");
  const tr = `${na} a ${nb}, salida ${hh(q.hora)}, carga de ${pesos(q.valor)} pesos`; $("#ruta-contacto").value = tr;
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
  if (!mapa) return; if (chico()) anchoPais = mapa.encuadrar(PAIS, { arriba: 76, derecha: 14, abajo: Math.max(innerHeight * .5, innerHeight - $("#inicio .mando").getBoundingClientRect().top - scrollY + 2), izquierda: 14 }); else anchoPais = mapa.encuadrar(PAIS, { arriba: 84, derecha: 34, abajo: 118, izquierda: Math.min(innerWidth * .325, 640) });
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
  $("#modo-dice").textContent = m === "oficial" ? "Querétaro e Hidalgo casi se borran. Ahí también roban, pero los casos suelen quedar en la fiscalía federal." : "Con los vehículos asegurados que se robaron, la misma autopista vuelve a aparecer. En 17 estados no hay cifra propia, así que ahí la luz es un promedio y puede quedarse corta.";
}
function irEscena(n) {
  if (n === escena) return; escena = n; const f = n === "final"; if (dia && (f || n === "piso")) verDia(); $("#reloj").classList.toggle("fuera", f || n === "piso"); $("#mapa").classList.toggle("fuera", n === "piso"); [".velo", ".zoom"].forEach((x) => $(x).classList.toggle("fuera", f || n === "piso")); mapa?.pausar(n === "piso");
  if (f) { mapa?.ruta(null); ponerModo("corregido"); mapa?.planeta(chico() ? { radio: innerWidth * .41, x: innerWidth * .56, y: 178 } : { radio: innerHeight * .46, x: innerWidth * .755, y: innerHeight * .47 }); mapa?.hora(15.4, { suave: false }); } else mapa?.hora(estado.hora, { suave: false });
  if (n === "cero") { mapa?.ruta(null); verCorredor(); if (!cero) { cero = true; ponerModo("oficial"); } }
  if (n === "inicio") { ponerModo("corregido"); if (estado.r) pintar(); else verPais(); }
  marcarCiudades();
}
let cero = false;
function mirarEscena() { const y = innerHeight * .55, p = $(".piso").getBoundingClientRect().top, c = $("#cero").getBoundingClientRect().top; irEscena($("#contacto").getBoundingClientRect().top < innerHeight * 1.15 ? "final" : p < y * .6 ? "piso" : c < y ? "cero" : "inicio"); $("#letreros").classList.toggle("fuera", escena === "piso" || escena === "final" || (escena === "inicio" && scrollY > 70)); }

// ---------- letreros y zoom ----------
const FIJAS = ["Ciudad de México", "Monterrey", "Guadalajara", "Tijuana", "Mérida", "Veracruz", "Ciudad Juárez", "Culiacán"], CERO = ["Ciudad de México", "Querétaro", "San Luis Potosí", "Pachuca", "Toluca"];
let abierto = null, estados = {}, nacional = 1, anchoPais = 31000;
const veces = (e) => estados[e].corregido / nacional, cuantas = (v) => (v >= 1.95 ? `${v.toFixed(1)} veces el promedio` : v > 1.05 ? `${Math.round(100 * (v - 1))} % más que el promedio` : v < .95 ? `${Math.round(100 * (1 - v))} % menos que el promedio` : "como el promedio");
// Lo que dice una ciudad es lo de su estado, porque el dato por municipio no se publica en esta página
function decirLugar(e) {
  const s = estados[e], n = e === 15 ? "el Estado de México" : e === 9 ? "la Ciudad de México" : s.n, v = veces(e);
  if (!s.propio) return `En ${n} la fiscalía anotó ${s.den ? `${s.den} ${s.den === 1 ? "robo" : "robos"}` : "cero robos"} a transportista de 2023 a 2025. Las aseguradoras no publican su cifra, así que la luz de aquí es un promedio de 17 estados y puede quedarse corta.`;
  return `En ${n} roban ${v >= 1.95 ? `${v.toFixed(1)} veces lo que` : v > 1.05 ? `${Math.round(100 * (v - 1))} % más que` : v < .95 ? `${Math.round(100 * (1 - v))} % menos que` : "casi lo mismo que"} en el promedio del país, por camión que pasa.`;
}
function hacerLugares(l) {
  $("#letreros").replaceChildren(); letreros = l.map(([n, x, y, e, hab]) => {
    const b = document.createElement("button"), c = { n, x, y, e, hab }, s = estados[e]; b.type = "button"; b.tabIndex = -1;
    b.innerHTML = `<b>${n}</b><i class="dato ${!s.propio ? "nada" : veces(e) > 1.5 ? "alta" : ""}">${s.propio ? cuantas(veces(e)) : `${s.den} ${s.den === 1 ? "denuncia" : "denuncias"} en el estado`}</i><i class="todo">${decirLugar(e)}</i>`;
    b.onclick = () => { const o = abierto === c ? null : c; abrir(o); if (o) mapa.irA(x, y, 6500, chico() ? { abajo: innerHeight * .42, arriba: 60 } : { abajo: 118, arriba: 60 }); }; $("#letreros").append(b); return { b, c, ve: false, punta: false, medida: {} };
  });
}
function abrir(c) { abierto = c; for (const l of letreros) l.b.classList.toggle("abierto", l.c === c); colocar(); }
function marcarCiudades() { abrir(escena !== "inicio" || estado.r ? null : abierto); }
let cercaVista = null, anchoVisto = 1e5, libre = false;
function colocar(c) {
  if (!mapa || !letreros.length) return; if (c) { anchoVisto = c.camara.ancho; libre = c.libre; }
  const k = anchoVisto / anchoPais, inicio = escena === "inicio", cerca = inicio && !estado.r && libre && k < .8, q = inicio ? estado.q : null, caja = $("#letreros");
  if (cerca !== cercaVista) { cercaVista = cerca; caja.classList.toggle("cerca", cerca);  $("#inicio").classList.toggle("explora", cerca); if (!cerca && abierto && !c) abierto = null; }
  mapa.tacto(inicio, cerca || (inicio && !!estado.r && libre));
  const puntas = q && estado.r ? [ciudades[q.origen], ciudades[q.destino]] : null, fijas = escena === "cero" ? CERO : innerWidth < 600 ? FIJAS.slice(0, 5) : FIJAS, minimo = 1700 * k * k, puestas = cerca ? estorbos() : [], s = $("#respuesta"), tope = !s.hidden && !chico() ? s.getBoundingClientRect().left - 6 : innerWidth - 8; let cuantos = 0;
  for (const l of abierto ? [letreros.find((l) => l.c === abierto), ...letreros.filter((l) => l.c !== abierto)] : letreros) {
    const { b, c: g } = l, punta = !!puntas?.some((x) => x.n === g.n && Math.hypot(x.p[0] - g.x, x.p[1] - g.y) < 300), quiere = puntas ? punta : cerca ? g === abierto || g.hab >= minimo : fijas.includes(g.n); let ve = false;
    if (quiere && cuantos < 34) {
      const p = mapa.proyectar(g.x, g.y, 0);
      if (p.visible) {
        if (l.punta !== punta) { l.punta = punta; b.classList.toggle("punta", punta); }
        const llave = `${cerca}${g === abierto}${punta}${innerWidth}`, [w, h] = (l.medida[llave] ??= [b.offsetWidth, b.offsetHeight]); let x = p.x + 6, y = p.y - h - 4; if (x + w > tope) x = p.x - w - 6; if (g === abierto) { x = Math.max(8, Math.min(x, tope - w - (chico() ? 60 : 0))); y = Math.max(chico() ? 78 : 74, y); }
        const choca = puestas.some((k) => x < k.x + k.w + 5 && x + w + 5 > k.x && y < k.y + k.h + 2 && y + h + 2 > k.y); if (choca && punta) y = p.y + 10;
        if (!choca || punta || g === abierto) { ve = true; cuantos++; puestas.push({ x, y, w, h }); b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
      }
    }
    if (ve !== l.ve) { l.ve = ve; b.classList.toggle("ve", ve); }
  }
}
// Lo que ya ocupa la pantalla cuando se explora, para que ningún nombre quede debajo
function estorbos() {
  const H = innerHeight, r = $("#reloj").offsetHeight, m = $("#consulta").getBoundingClientRect(), z = $(".zoom").getBoundingClientRect();
  return [{ x: 0, y: -60, w: innerWidth, h: 128 }, { x: 0, y: H - r - 6, w: innerWidth, h: r + 60 }, { x: m.left - 6, y: m.top - 6, w: m.width + 12, h: H }, { x: z.left - 8, y: z.top - 6, w: z.width + 60, h: z.height + 12 }];
}
const centroMapa = () => (chico() ? [innerWidth / 2, innerHeight * .28] : cercaVista || escena === "cero" ? [innerWidth / 2, innerHeight * .44] : [innerWidth * .63, innerHeight * .56]);
$("#z-mas").onclick = () => mapa?.acercar(1.8, ...centroMapa()); $("#z-menos").onclick = () => mapa?.acercar(1 / 1.8, ...centroMapa());
$("#z-todo").onclick = () => { abrir(null); if (escena === "cero") verCorredor(); else if (estado.r) encuadre(); else verPais(); };

// ---------- aciertos ----------
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], LARGO = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"], mm = (m) => +m.slice(5) - 1;
function aciertos(d) {
  const p0 = Math.min(...d.pronostico.map((p) => p.bajo)) - 40, p1 = Math.max(...d.pronostico.map((p) => p.alto)) + 40, en = (v) => (100 * (v - p0) / (p1 - p0)).toFixed(1);
  $("#pronostico").innerHTML = d.pronostico.map((p) => `<div class="mes"><span>${LARGO[mm(p.m)]} de ${p.m.slice(0, 4)}</span><b>${p.centro}</b><i class="banda" style="--a:${en(p.bajo)};--b:${en(p.alto)};--c:${en(p.centro)}" aria-hidden="true"></i><small>de ${p.bajo} a ${p.alto}</small></div>`).join("");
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

// ---------- muestra para empresas ----------
const MUESTRAS = [["Tlalnepantla", "Guadalajara"], ["Puebla", "Veracruz"], ["Querétaro", "Nuevo Laredo"], ["Ciudad de México", "Monterrey"]]; let cualMuestra = 0, RED = [];
function muestra() { // sale de los mismos datos y la misma cuenta que la consulta
  const [na, nb] = MUESTRAS[cualMuestra], id = (n) => ciudades.findIndex((c) => c.n === n), o = id(na), d = id(nb), r = responder({ origen: o, destino: d, hora: 22, valor: 2e6 }, rutas), c = curvaDe({ origen: o, destino: d }, { conviene: "principal" }), M = Math.max(...c), alta = c.indexOf(M), baja = c.indexOf(Math.min(...c));
  const W = chico() ? 380 : 640, A = chico() ? 230 : 250, G = r.principal.geo, D = r.desvio?.geo ?? [], T = [...G, ...D], xs = T.filter((_, i) => i % 2 === 0), ys = T.filter((_, i) => i % 2), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((W - (chico() ? 232 : 250)) / Math.max(1, x1 - x0), (A - 70) / Math.max(1, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = (x) => W / 2 + (x - cx) * k, Y = (y) => A / 2 - (y - cy) * k;
  const linea = (g) => { let s = ""; for (let i = 0; i < g.length; i += 2) s += `${i ? "L" : "M"}${X(g[i]).toFixed(1)} ${Y(g[i + 1]).toFixed(1)}`; return s; }, mx = W / 2 / k + 300, my = A / 2 / k + 300, fondo = RED.filter(([, v, p]) => v > 900 && Math.abs(p[0] - cx) < mx && Math.abs(p[1] - cy) < my).map(([, , p]) => linea(p)).join("");
  const nom = (i) => { const [x, y] = ciudades[i].p, der = X(x) > W / 2; return `<circle cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="5.5"/><text x="${(X(x) + (der ? 12 : -12)).toFixed(1)}" y="${(Y(y) + 5).toFixed(1)}" text-anchor="${der ? "start" : "end"}">${ciudades[i].n}</text>`; };
  const w = chico() ? 380 : 640, h = 132, px = (i) => 4 + (w - 8) * i / 24, py = (v) => 104 - 78 * (v / M), P = Array.from({ length: 25 }, (_, i) => [px(i), py(c[i % 24])]), curva = P.reduce((s, p, i) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const a = P[i - 1], m = ((a[0] + p[0]) / 2).toFixed(1); return `${s}C${m} ${a[1].toFixed(1)} ${m} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, "");
  const marca = (i, t) => { const x = px(i), y = py(c[i]); return `<path d="M${x} ${y}V104" stroke="#fff" stroke-opacity=".5"/><circle cx="${x}" cy="${y}" r="5" fill="#fff"/><text class="t" x="${x < 60 ? x + 10 : x}" y="${y - 12}" text-anchor="${x < 60 ? "start" : x > w - 60 ? "end" : "middle"}">${t} ${hh(i)}</text>`; };
  const tercero = r.desvio && r.valorDeCorte ? ["El desvío se paga desde", `${corto(Math.ceil(r.valorDeCorte / 1e5) * 1e5)}`, "de pesos en carga, solo por el robo que evita"] : r.conviene === "desvio" ? ["Desvío", "Sí conviene", "con 2 millones de carga a las 22:00"] : ["Desvío", "No conviene", "ninguno baja 20 % el riesgo"];
  $("#muestra").innerHTML = `<div class="tope"><select id="cual" aria-label="Ruta de la muestra">${MUESTRAS.map((m, i) => `<option value="${i}"${i === cualMuestra ? " selected" : ""}>${m[0]} a ${m[1]}</option>`).join("")}</select><span>Muestra con datos públicos</span></div>
  <svg class="plano" viewBox="0 0 ${W} ${A}" role="img" aria-label="Ruta de ${na} a ${nb}${D.length ? " y su desvío, con línea punteada" : ""}"><defs><linearGradient id="r-calor" gradientUnits="userSpaceOnUse" x1="${X(x0).toFixed(0)}" x2="${X(x1).toFixed(0)}" y1="0" y2="0"><stop stop-color="#ffb23e"/><stop offset="1" stop-color="#ffb23e"/></linearGradient></defs><path class="red" d="${fondo}"/>${D.length ? `<path class="r2" d="${linea(D)}"/>` : ""}<path class="r1" d="${linea(G)}"/>${nom(o)}${nom(d)}</svg>
  <div class="dia"><h3>Riesgo según la hora de salida</h3><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Peor hora ${hh(alta)}, mejor hora ${hh(baja)}"><defs><linearGradient id="m-calor" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="104" y2="24"><stop offset=".45" stop-color="#ffb23e"/><stop offset="1" stop-color="#ff3a24"/></linearGradient></defs><path d="${curva}V104H4Z" fill="url(#m-calor)" opacity=".28"/><path d="${curva}" fill="none" stroke="url(#m-calor)" stroke-width="3"/><path d="M4 104H${w - 4}" stroke="#fff" stroke-opacity=".25"/>${[0, 6, 12, 18, 24].map((i) => `<text x="${px(i)}" y="124" text-anchor="${i === 0 ? "start" : i === 24 ? "end" : "middle"}">${i}</text>`).join("")}${marca(alta, "Peor")}${marca(baja, "Mejor")}</svg></div>
  <dl><div><dt>Peor hora para salir</dt><dd>${hh(alta)}<small>1 de cada ${redondo(1e6 / c[alta])} viajes</small></dd></div><div><dt>Mejor hora para salir</dt><dd>${hh(baja)}<small>1 de cada ${redondo(1e6 / c[baja])} viajes</small></dd></div><div><dt>${tercero[0]}</dt><dd>${tercero[1]}<small>${tercero[2]}</small></dd></div></dl>
  <p>Sale de la misma cuenta que esta página. La de tu empresa baja a municipio, a hora y a tus propias unidades.</p>`;
  $("#cual").onchange = (e) => { cualMuestra = +e.target.value; muestra(); $("#cual").focus(); };
}
function porEstado(E) { $("#tabla-estados").innerHTML = `<table><thead><tr><th scope="col">Estado</th><th scope="col">Robos por cada 100 millones de km de camión</th><th scope="col">Contra el promedio del país</th><th scope="col">Denuncias de 2023 a 2025</th><th scope="col">Cifra propia de aseguradoras</th></tr></thead><tbody>${Object.values(E).sort((a, b) => b.propio - a.propio || b.corregido - a.corregido).map((s) => `<tr><td>${s.n}</td><td>${s.corregido.toFixed(1)}</td><td>${(s.corregido / nacional).toFixed(1)} veces</td><td>${s.den.toLocaleString("es-MX")}</td><td>${s.propio ? "sí" : "no, es un promedio"}</td></tr>`).join("")}</tbody></table>`; }

// ---------- arranque ----------
$("#hora").oninput = (e) => { if (dia) verDia(); ponerHora(+e.target.value); };
$("#hora").onchange = guardarEnlace; $("#dia").onclick = verDia; $("#cerrar").onclick = cerrar;
function pedir(t) { if (rutas) return preguntar(t); if (fallo) return; pendiente = t; $("#aviso").textContent = "Cargando los datos. La respuesta sale en cuanto terminen."; }
let fallo = false;
$("#consulta").onsubmit = (e) => { e.preventDefault(); pedir($("#texto").value); };
$("#ejemplos").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("#texto").value = b.textContent; estado.q = parcial = null; pedir(b.textContent); } };
$("#r-consejos").onclick = (e) => { const b = e.target.closest("[data-ir]"); if (b) { ponerHora(+b.dataset.ir, { desde: "boton" }); guardarEnlace(); $("#r-ruta").focus({ preventScroll: true }); } };
$$("[data-modo]").forEach((b) => { b.onclick = () => ponerModo(b.dataset.modo); });
$("#f-contacto").onsubmit = (e) => { e.preventDefault(); const t = $("#ruta-contacto").value.trim(); if (!t) { $("#ruta-contacto").focus(); return; } location.href = `mailto:georisk.latam@gmail.com?subject=${encodeURIComponent("Prueba GeoRisk")}&body=${encodeURIComponent(`Hola. Me interesa esta ruta.\n\n${t}\n\nEmpresa y número de unidades\n`)}`; };
$("#copiar").onclick = async (e) => { try { await navigator.clipboard.writeText("georisk.latam@gmail.com"); e.target.textContent = "Correo copiado"; } catch { e.target.textContent = "Selecciona el correo y cópialo"; } setTimeout(() => { e.target.textContent = "Copiar el correo"; }, 2500); };
$$(".cabeza a[href^='#'], .varias a").forEach((a) => { a.onclick = (e) => { e.preventDefault(); const d = $(a.getAttribute("href")); d.scrollIntoView(); d.tabIndex = -1; d.focus({ preventScroll: true }); }; });
let quietud = 0, dormido = false; const despierta = () => { clearTimeout(quietud); if (dormido && escena !== "piso") mapa?.pausar(false); dormido = false; quietud = setTimeout(() => { if (!dia && escena !== "piso") { dormido = true; mapa?.pausar(true); } }, 30000); }; // sin nadie enfrente, el mapa descansa
 ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"].forEach((n) => addEventListener(n, despierta, { passive: true }));
addEventListener("keydown", (e) => { if (e.key === "Escape" && estado.r && escena === "inicio") cerrar(); });
addEventListener("scroll", mirarEscena, { passive: true }); let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (A) aciertos(A); if (rutas) muestra(); marcarCiudades(); if (escena === "inicio") estado.r ? encuadre() : verPais(); else if (escena === "cero") verCorredor(); else if (escena === "final") { escena = ""; mirarEscena(); } }, 180); });
const ahora = new Date(), AHORA = Math.floor((ahora.getHours() + ahora.getMinutes() / 60) * 4) / 4;
let A = null; ponerHora(AHORA, { desde: "inicio" });
traer("datos/ruta57.json").then((d) => la57(d, { calzada: $("#calzada"), fiscalia: $("#c-f"), aseguradoras: $("#c-a"), estado: $("#c-e"), tabla: $("#tabla57") })).catch(() => { $("#tira").textContent = "No se pudo cargar la 57. Recarga la página."; });
traer("datos/aciertos.json").then((d) => { A = d; aciertos(d); }).catch(() => { $("#grafica").textContent = "No se pudo cargar la gráfica. Recarga la página."; });
Promise.all([traer("datos/mapa.json"), traer("datos/rutas.json")]).then(([m, r]) => {
  franja = m.franja; rutas = r; ciudades = r.ciudades; PAIS = m.contorno.reduce((x, y) => (y.length > x.length ? y : x)); mapa = crearMapa($("#mapa"), m, { alCuadro: colocar }); estados = m.estados; nacional = m.nacional; RED = m.red; hacerLugares(m.lugares); porEstado(m.estados); muestra(); window.georisk = { mapa, estado, ponerHora };
  if (!mapa) { $("#mapa").hidden = $("#letreros").hidden = true; $(".palanca").hidden = $("#modo-dice").hidden = true; } ponerModo("corregido"); ponerHora(AHORA, { desde: "inicio" }); verPais(); marcarCiudades(); mirarEscena();
  const q = new URLSearchParams(location.hash.slice(1)).get("q") ?? new URLSearchParams(location.search).get("q"); if (pendiente ?? q) { const t = (pendiente ?? q).slice(0, 200); $("#texto").value = t; preguntar(t); }
}).catch((e) => { fallo = true; console.error(e); $("#aviso").textContent = "No se pudieron cargar los datos del mapa. Recarga la página o escríbenos a georisk.latam@gmail.com."; });
