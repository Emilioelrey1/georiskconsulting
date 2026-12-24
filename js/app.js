import { factorHora, factorSuave, turno } from "./luz.js";
import { crearMapa } from "./mapa.js";
import { entender, pausas, responder, redondo } from "./consulta.js";
import { la57 } from "./la57.js";
import { leer, ordenar } from "./lista.js";
import { iniciar, ruta } from "./rutero.js";
import { plano } from "./plano.js";
import { elecciones } from "./elecciones.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const raiz = document.documentElement, quieto = matchMedia("(prefers-reduced-motion: reduce)");
const pesos = (n) => Math.round(n).toLocaleString("es-MX"), hh = (h) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const corto = (n) => n >= 1e6 ? `${(n / 1e6).toLocaleString("es-MX", { maximumFractionDigits: 1 })} ${n === 1e6 ? "millón" : "millones"}` : pesos(n);
const tarda = (h) => { const m = Math.round(h * 60 / 5) * 5; return Math.abs(m) < 5 ? "lo mismo" : `${Math.abs(m) < 90 ? Math.abs(m) + " minutos" : Math.abs(h).toFixed(1) + " horas"} ${m > 0 ? "más" : "menos"}`; };
const traer = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
const estado = { hora: 22, q: null, r: null, modo: "corregido", voz: false };
let poligonos = [], redMapa = [], PAIS = [], mapa = null, franja = [1, 1, 1, 1], rutas = null, ciudades = [], letreros = [], escena = "", parcial = null, pendiente = null, vista = document.body.dataset.vista, votos = null;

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
const clave = (q) => `${Math.min(q.origen, q.destino)}-${Math.max(q.origen, q.destino)}`, curvaDe = (q, r) => { const R = rutas.rutas[clave(q)], x = (r.conviene === "desvio" && R.b) || R.a; return q.origen < q.destino ? x.p : x.q ?? x.p; };
let dia = 0;
function verDia() {
  const b = $("#dia"); if (dia) { cancelAnimationFrame(dia); dia = 0; b.textContent = "Ver un día completo"; $("#hora").step = "0.25"; ponerHora((Math.round(estado.hora * 4) / 4) % 24, { desde: "boton" }); guardarEnlace(); return; }
  b.textContent = "Detener"; $("#hora").step = "any"; const h0 = estado.hora, t0 = performance.now(), D = quieto.matches ? 24000 : 20000; let paso = -1;
  const f = (t) => { const u = Math.min(1, (t - t0) / D), h = (h0 + 24 * u) % 24, k = quieto.matches ? Math.floor(h) : h; if (k !== paso) { paso = k; ponerHora(k, { desde: "dia" }); } if (u < 1) dia = requestAnimationFrame(f); else { dia = 0; b.textContent = "Ver un día completo"; $("#hora").step = "0.25"; ponerHora(h0, { desde: "dia" }); } };
  dia = requestAnimationFrame(f);
}

// ---------- rutas ----------
// Cada ruta se baja cuando se pide. Los municipios que no tienen ruta propia usan la del lugar calculado más cercano.
const sitio = (c) => ciudades[c]?.de ?? c, nombreDe = (c) => ciudades[c].n, conEstado = (c) => (ciudades[c].n === ciudades[c].estado || c < 26 ? ciudades[c].n : `${ciudades[c].n}, ${ciudades[c].estado}`);
async function asegurar(q) {
  const k = clave(q); if (rutas.rutas[k]) return true; const R = await ruta(q.origen, q.destino); if (!R) return false;
  if (R.b) R.b.via = porDonde(R.a.geo, R.b.geo); rutas.rutas[k] = R; return true;
}
// Por dónde se aparta el desvío, con los lugares grandes que toca y la ruta principal no
function porDonde(a, b) {
  const lejos = (x, y, g) => { let m = 1e9; for (let i = 0; i < g.length; i += 2) m = Math.min(m, Math.hypot(g[i] - x, g[i + 1] - y)); return m; }, L = [], n = b.length / 2, paso = Math.max(1, Math.floor(n / 160));
  for (let i = 0; i < n; i += paso) { const x = b[2 * i], y = b[2 * i + 1]; if (lejos(x, y, a) < 140) continue; for (const c of letreros) { if (Math.hypot(c.c.x - x, c.c.y - y) > 90) continue; const v = L.find((z) => z.c === c.c); if (v) continue; L.push({ c: c.c, i }); } }
  const mejores = L.sort((x, y) => y.c.hab - x.c.hab).filter((x, k, T) => !T.slice(0, k).some((y) => Math.abs(y.i - x.i) < n * .12)).slice(0, 3); return mejores.length ? mejores.sort((x, y) => x.i - y.i).map((x) => x.c.n) : null;
}

// ---------- respuesta ----------
// La norma pide parar, y dónde toca parar también es riesgo
function decirDescansos(D, q, A, llega) {
  const cortas = D.filter((x) => x.dura < 1).length, largas = D.length - cortas, num = ["", "la", "las dos", "las tres", "las cuatro", "las cinco", "las seis", "las siete", "las ocho"], junta = [cortas && `${num[cortas] ?? `las ${cortas}`} ${cortas > 1 ? "pausas" : "pausa"} de 30 minutos`, largas && `${largas > 1 ? `${num[largas].replace("las", "los")} descansos` : "el descanso"} de 8 horas`].filter(Boolean).join(" y ");
  const lugar = (x) => { const p = enVia(A.geo, x.en / A.horas); let m = null, d = 330; for (const l of letreros) { const k = Math.hypot(l.c.x - p[0], l.c.y - p[1]); if (k < d) { d = k; m = l.c; } } return m; };
  let corre = 0; const paradas = D.map((x) => { const h = q.hora + x.en + corre; corre += x.dura; return { ...x, h, c: lugar(x) }; }), pone = (x) => `hacia las ${hh(Math.round(x.h) % 24)}${x.c ? `, cerca de ${x.c.n}` : ""}`, larga = paradas.find((x) => x.dura > 1), una = paradas[0];
  const mala = [una, larga].find((x) => x?.c && estados[x.c.e]?.propio && veces(x.c.e) >= 1.5);
  return `Con ${junta} que pide la norma llega a las ${llega}. ${D.length > 1 ? "La primera pausa" : "La pausa"} toca ${pone(una)}${larga ? `, y ${largas > 1 ? "el primer descanso largo" : "el descanso largo"} ${pone(larga)}` : ""}.${mala ? ` En ${estados[mala.c.e].n} roban ${veces(mala.c.e).toFixed(1)} veces lo que en el promedio, así que conviene parar en un lugar vigilado.` : ""}`;
}
function pintar(mover = true) {
  const { q } = estado; if (!rutas.rutas[clave(q)]) return; const r = responder(q, rutas); estado.r = r; if (!r) return;
  const A = r.conviene === "desvio" ? r.desvio : r.principal, de = q.de ?? q.origen, a2 = q.a ?? q.destino, na = nombreDe(de), nb = nombreDe(a2), li = [];
  $("#r-ruta").textContent = `${na} a ${nb}`;
  $("#r-cifra").innerHTML = `<span>1 de cada</span> <b>${redondo(A.unoEn)}</b> <small>viajes termina en robo ${r.conviene === "desvio" ? "por el desvío, " : ""}si sale a las ${hh(q.hora)}</small>`;
  if (A.horas < 12 && Math.abs(r.mejorHora - q.hora) >= 1 && r.unoEnMejor > 1.15 * A.unoEn) li.push(`Salir a las ${hh(r.mejorHora)} lo baja a 1 de cada ${redondo(r.unoEnMejor)}${r.ahorroHora >= 50 ? ` y quita ${pesos(redondoN(r.ahorroHora))} pesos de pérdida esperada por viaje` : ""}. <button type="button" data-ir="${r.mejorHora}">Probar esa hora</button>`);
  else if (A.horas < 12) li.push("Ya estás en una de las mejores horas para salir.");
  else li.push("La probabilidad supone que maneja de corrido. En un viaje de más de 12 horas eso ya no pasa, así que no proponemos hora de salida.");
  const D = pausas(A.horas), llega = q.hora + A.horas + D.reduce((s, x) => s + x.dura, 0), cuando = (h) => `${hh(h % 24)}${h >= 48 ? `, ${Math.floor(h / 24)} días después` : h >= 24 ? " del día siguiente" : ""}`;
  if (D.length) li.push(decirDescansos(D, q, A, cuando(llega)));
  const R0 = rutas.rutas[clave(q)], via = R0.b?.via && (q.origen < q.destino ? R0.b.via : [...R0.b.via].reverse()), por = via ? `por ${via.length > 1 ? `${via.slice(0, -1).join(", ")} y ${via[via.length - 1]}` : via[0]}` : "por el desvío";
  const caseta = r.ahorroCasetas > 100 ? ` Además ahorraría cerca de ${redondo(r.ahorroCasetas)} pesos en casetas porque va más por la libre, según tarifas en parte estimadas.` : "";
  if (r.conviene === "desvio") li.push(`Este cálculo va ${por}. Baja el riesgo ${Math.round(100 * r.bajaRiesgo)} % y tarda ${tarda(r.desvio.horas - r.principal.horas)} que la ruta principal, que va en 1 de ${redondo(r.principal.unoEn)}.${caseta}`);
  else if (r.desvio && r.valorDeCorte) li.push(`Hay un desvío ${por} con ${Math.round(100 * r.bajaRiesgo)} % menos riesgo. Solo por el robo que evita, se paga con cargas de más de ${corto(Math.ceil(r.valorDeCorte / 1e5) * 1e5)}.${caseta}${r.desvio.operacion < r.principal.operacion ? " Contando esas casetas ya sale más barato que la ruta principal." : ""}`);
  else li.push("No hay un desvío que valga la pena. Tendría que bajar el riesgo 20 % sin alargar mucho el viaje.");
  $("#r-consejos").innerHTML = `<li>${li[0]}</li>`; $("#r-mas").innerHTML = li.slice(1).map((x) => `<li>${x}</li>`).join("");
  $("#r-cuenta").innerHTML = [["Distancia y tiempo", `${pesos(A.km)} km, ${A.horas.toFixed(1)} h`], [D.length ? "Llegada con descansos" : "Llegada", `${hh(llega % 24)}${llega >= 24 ? `, +${Math.floor(llega / 24)} d` : ""}`], ["Diésel", pesos(A.diesel)], [A.casetas < A.km ? "Casetas, va casi todo por la libre" : A.casetaEstimada > .1 ? "Casetas, parte estimada" : "Casetas", pesos(A.casetas)], ["Tiempo de la unidad", pesos(A.tiempo)], ["Pérdida esperada por robo", pesos(A.perdida)], ["Total por viaje, en pesos", pesos(A.operacion + A.perdida), "suma"], ["Solo de robo al año, con 100 viajes al mes", pesos(Math.round(A.perdida * 12) * 100)]].map(([a, b, c]) => `<dt${c ? ' class="suma"' : ""}>${a}</dt><dd${c ? ' class="suma"' : ""}>${b}</dd>`).join("");
  $("#r-nota").textContent = `${[de, a2].map((c, i) => (ciudades[c].de === undefined ? "" : `${ciudades[c].n} no tiene ruta propia. Contamos ${i ? "hasta" : "desde"} ${nombreDe(sitio(c))}, a ${ciudades[c].km} km en línea recta, y ese pedazo no entra en la cuenta. `)).join("")}${(q.dudas ?? []).map(([x, y]) => `Tomamos ${conEstado(x)}. Si es ${conEstado(y)}, escribe también el estado. `).join("")}Es una estimación con datos públicos, todavía sin probar contra viajes reales.${A.mal >= .4 ? ` El ${Math.round(100 * A.mal)} % de este riesgo viene de zonas mal registradas por la fiscalía.` : ""}${A.sinDato >= .2 ? ` El ${Math.round(100 * A.sinDato)} % del camino cruza estados sin cifra propia de las aseguradoras, así que el riesgo real puede ser mayor.` : ""}`;
  const liga = location.host.includes("claude") ? "" : `\n${location.origin}${location.pathname}#q=${encodeURIComponent(frase(q))}`;
  const baja = A.horas < 12 && Math.abs(r.mejorHora - q.hora) >= 1 && r.unoEnMejor > 1.15 * A.unoEn, malo = A.sinDato >= .2 ? " Parte del camino cruza estados sin cifra propia de las aseguradoras, así que el riesgo puede ser mayor." : "";
  const recado = [`*${na} a ${nb}*, sale ${hh(q.hora)}, carga de ${pesos(q.valor)} pesos`, r.conviene === "desvio" ? `1 de cada ${redondo(A.unoEn)} viajes termina en robo si va ${por}. Por la ruta principal es 1 de cada ${redondo(r.principal.unoEn)}` : `1 de cada ${redondo(A.unoEn)} viajes termina en robo`, baja && `Si sale a las ${hh(r.mejorHora)} baja a 1 de cada ${redondo(r.unoEnMejor)}`, `De robo esperado son ${pesos(A.perdida)} pesos por viaje`, `Estimación de GeoRisk con datos públicos, sin probar todavía contra viajes reales.${malo}`].filter(Boolean).join("\n");
  $("#whats").href = `https://wa.me/?text=${encodeURIComponent(recado + liga)}`;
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
  base = mapa.encuadrar([...estado.r.principal.geo, ...(estado.r.desvio?.geo ?? [])], a ? { arriba: 84, derecha: 40, abajo: innerHeight * .64, izquierda: 40 } : { arriba: 110, derecha: Math.max(40, innerWidth - caja.left + 70), abajo: Math.min(innerHeight - izq.top + 34, innerHeight - 370), izquierda: 90 }).ancho;
}
const punto = (n) => ciudades.find((c) => c.n === n).p, chico = () => innerWidth <= 900;
const llamar = (c) => (c >= 26 && ciudades.some((x, i) => i !== c && x.n === ciudades[c].n) ? conEstado(c) : ciudades[c].n), frase = (q) => `${llamar(q.de ?? q.origen)} a ${llamar(q.a ?? q.destino)}, ${hh(q.hora)}, ${q.valor >= 1e6 && q.valor % 1e5 === 0 ? corto(q.valor) : `${pesos(q.valor)} pesos`}`;
function guardarEnlace() { if (!estado.q) return; const t = frase(estado.q); $("#texto").value = t; try { history.replaceState(null, "", `${location.pathname}#q=${encodeURIComponent(t)}`); } catch {} }
function verPais(ms = 1600) { // el país a la derecha, para que el texto quede sobre el Pacífico
  if (!mapa) return; if (chico()) anchoPais = base = mapa.encuadrar(PAIS, { arriba: 76, derecha: 14, abajo: Math.max(innerHeight * .5, innerHeight - $("#inicio .mando").getBoundingClientRect().top - scrollY + 2), izquierda: 14 }, { ms }).ancho; else anchoPais = base = mapa.encuadrar(PAIS, { arriba: 84, derecha: 34, abajo: 118, izquierda: Math.min(innerWidth * .325, 640) }, { ms }).ancho;
}
function verCorredor() { const p = ["Ciudad de México", "Toluca", "Pachuca", "Querétaro", "San Luis Potosí"].flatMap(punto); if (mapa) corredor = mapa.encuadrar(chico() ? p.slice(0, 2).concat(p.slice(6, 8)) : p, chico() ? { arriba: 50, derecha: 60, abajo: Math.min(innerHeight - 190, $("#cero .mando").offsetHeight + 150), izquierda: 60 } : { arriba: 130, derecha: 90, abajo: 190, izquierda: Math.min(innerWidth * .53, 820) }); }
function cerrar() {
  estado.q = estado.r = null; $("#respuesta").hidden = true; ponerHora(estado.hora, { desde: "cerrar" }); $("#inicio").classList.remove("con-respuesta"); mapa?.ruta(null); verPais(); marcarCiudades(); $("#aviso").textContent = "";
  $("#correo").href = "mailto:georisk.latam@gmail.com?subject=Prueba%20GeoRisk"; try { history.replaceState(null, "", "#carga"); } catch {} $("#texto").focus({ preventScroll: true });
}
const llano = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let turnoRuta = 0;
async function preguntar(texto, { hablado = false } = {}) {
  const av = $("#aviso"), q0 = estado.q; if (!texto.trim()) { av.textContent = "Escribe de dónde sale y a dónde va, por ejemplo «de Puebla a Veracruz»."; return; }
  const crudo = q0 && { ...q0, origen: q0.de ?? q0.origen, destino: q0.a ?? q0.destino }, e = entender(texto, ciudades, { previo: crudo ?? parcial });
  const solo = entender(texto, ciudades), igual = q0 && e.origen === crudo.origen && e.destino === crudo.destino && (e.hora ?? q0.hora) === q0.hora && (e.valor ?? q0.valor) === q0.valor;
  if (igual && !e.desconocido && [solo.origen, solo.destino, solo.hora, solo.valor].every((x) => x === null)) { av.textContent = "No entendimos qué cambiar. Prueba con «¿y al mediodía?» o «¿y con 8 millones?»."; return; }
  if (!q0) { e.hora ??= parcial?.hora ?? null; e.valor ??= parcial?.valor ?? null; }
  if (e.desconocido) { av.textContent = `No encontramos «${e.desconocido}». Escribe el municipio y su estado, por ejemplo «Tepeji del Río, Hidalgo».`; return; }
  if ((e.origen !== null && e.origen === e.destino) || (e.origen !== null && e.destino === null && llano(texto).split(llano(ciudades[e.origen].n)).length > 2)) { av.textContent = "El origen y el destino son la misma ciudad. Cambia uno de los dos."; return; }
  if (e.faltan.length) { if (!q0) parcial = { origen: e.origen, destino: e.destino, hora: e.hora, valor: e.valor }; av.textContent = e.faltan.length === 2 ? "Escribe de dónde sale y a dónde va, por ejemplo «de Puebla a Veracruz»." : e.faltan[0] === "destino" ? `¿A dónde va desde ${ciudades[e.origen].n}?` : `¿De dónde sale hacia ${ciudades[e.destino].n}?`; return; }
  if (dia) verDia(); parcial = null;
  const q = { origen: sitio(e.origen), destino: sitio(e.destino), de: e.origen, a: e.destino, dudas: e.dudas }, turno = ++turnoRuta;
  if (q.origen === q.destino) { av.textContent = `El modelo no separa ${nombreDe(e.origen)} de ${nombreDe(e.destino)}, porque los calcula desde el mismo punto de la red. Prueba con otro destino.`; return; }
  if (!rutas.rutas[clave(q)]) av.textContent = "Buscando la ruta."; let hay = false; try { hay = await asegurar(q); } catch { av.textContent = "No se pudo bajar esa ruta. Revisa tu conexión e inténtalo de nuevo."; return; } if (turno !== turnoRuta) return;
  if (!hay) { av.textContent = "No encontramos camino por carretera entre esos dos lugares."; return; }
  estado.q = { ...q, hora: e.hora ?? estado.q?.hora ?? estado.hora % 24, valor: e.valor ?? estado.q?.valor ?? 1e6 };
  av.textContent = e.valor || estado.q.valor !== 1e6 ? "" : "Usamos una carga de un millón de pesos. Dinos otra cantidad para cambiarla.";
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
  if (!("speechSynthesis" in window) || !estado.r) return; const t = `${$("#r-ruta").textContent}. ${$("#r-cifra").textContent}. ${[...$$("#r-consejos li, #r-mas li")].map((x) => x.firstChild.textContent).join(" ")}`;
  const u = new SpeechSynthesisUtterance(t); u.lang = "es-MX"; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

// ---------- escenas ----------
function ponerModo(m) {
  estado.modo = m; mapa?.modo(m); $$("[data-modo]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.modo === m)));
  $("#modo-dice").textContent = m === "oficial" ? "Querétaro e Hidalgo casi se borran. Ahí también roban, pero los casos suelen quedar en la fiscalía federal." : "Con los vehículos asegurados que se robaron, la misma autopista vuelve a aparecer. En 17 estados no hay cifra propia, así que ahí la luz es un promedio y puede quedarse corta.";
}
function irEscena(n) {
  if (n === escena) return; const de = escena; escena = n; const fin = n === "final", mapaSolo = n === "inicio" || n === "cero", llega = de && de !== n ? 1900 : 0; if (dia && !mapaSolo) verDia();
  mapa?.vias(vista === "carga", { suave: !!de }); $("#estados").classList.toggle("ve", n === "estados"); $("#barra-e").classList.toggle("fuera", n !== "estados");
  $("#mapa").classList.toggle("fuera", n === "piso"); $(".velo").classList.toggle("fuera", !mapaSolo && n !== "estados"); ["#reloj", ".zoom"].forEach((x) => $(x).classList.toggle("fuera", !mapaSolo)); mapa?.pausar(n === "piso"); if (n !== "via" && apagada) { apagada = 0; $("#mapa").style.opacity = $("#letreros").style.opacity = ""; }
  if (n === "via") { ponerModo("corregido"); if (de === "cero" || !corredor) corredor ??= null; if (!corredor) verCorredor(); lejos57 = null; mapa?.ruta(d57?.geo ? { geo: d57.geo, desvio: d57.resto, viva: true } : null); mapa?.hora(21.5); guiar57(); }
  else if (fin) { mapa?.ruta(null); ponerModo("corregido"); mapa?.planeta(chico() ? { radio: innerWidth * .41, x: innerWidth * .56, y: 178 } : { radio: innerHeight * .46, x: innerWidth * .755, y: innerHeight * .47 }); mapa?.hora(15.4, { suave: false }); }
  else if (n === "portada") { mapa?.ruta(null); mapa?.planeta({ ...(chico() && innerHeight > 500 ? { radio: Math.min(innerWidth * .36, innerHeight * .185), x: innerWidth / 2, y: innerHeight * .355 } : { radio: Math.min(innerHeight * .335, innerWidth * .235), x: innerWidth / 2, y: innerHeight * .485 }), ms: llega }); mapa?.hora(16.2, { suave: !!de }); }
  else if (n === "estados") { mapa?.ruta(null); mapa?.hora(23, { suave: !!de }); votos?.encuadrar(llega); }
  else if (mapaSolo) mapa?.hora(estado.hora, { suave: de === "via" || de === "portada" });
  if (n === "cero") { mapa?.ruta(null); verCorredor(); if (!cero) { cero = true; ponerModo("oficial"); } else ponerModo($("[data-modo][aria-pressed=true]")?.dataset.modo ?? "corregido"); }
  if (n === "inicio") { ponerModo("corregido"); if (estado.r) pintar(); else verPais(de === "portada" ? 1900 : de ? 1600 : 0); }
  marcarCiudades();
}
// Del corredor a la 57 completa. Mientras se baja, la cámara se aleja sin girar.
const enVia = (g, u) => { let L = 0; for (let i = 2; i < g.length; i += 2) L += Math.hypot(g[i] - g[i - 2], g[i + 1] - g[i - 1]); let s = u * L; for (let i = 2; i < g.length; i += 2) { const d = Math.hypot(g[i] - g[i - 2], g[i + 1] - g[i - 1]); if (s <= d) return [g[i - 2] + (g[i] - g[i - 2]) * s / d, g[i - 1] + (g[i + 1] - g[i - 1]) * s / d]; s -= d; } return g.slice(-2); };
let lejos57 = null, apagada = 0;
function guiar57() {
  if (escena !== "via" || !mapa || !d57?.geo || !corredor) return; const H = innerHeight, tira = $("#calzada").getBoundingClientRect().top, arriba = $("#la57").getBoundingClientRect().top;
  // La Tierra se apaga mientras sube la carretera, y en el teléfono desde que el texto sube sobre el mapa. El tráiler corre sobre negro.
  const apaga = Math.max(0, Math.min(1, chico() ? (.74 * H - $("#t-57").getBoundingClientRect().top) / (.42 * H) : (1.3 * H - tira) / (.6 * H))); if (apaga !== apagada) { apagada = apaga; $("#mapa").style.opacity = $("#letreros").style.opacity = String(1 - apaga * apaga * (3 - 2 * apaga)); mapa.pausar(apaga >= 1); } if (apaga >= 1) return;
  // El norte se queda arriba y la inclinación no cambia. La cámara solo se aleja, hasta que cabe la 57 completa.
  const t = Math.max(0, Math.min(1, (H - arriba) / (.95 * H))), u = t * t * (3 - 2 * t), c = corredor, f = (lejos57 ??= mapa.calcular([...d57.geo, ...d57.resto], chico() ? { arriba: 80, derecha: 40, abajo: H * .5, izquierda: 40 } : { arriba: 96, derecha: 70, abajo: 70, izquierda: innerWidth * .5 }, { giro: c.giro, cabeceo: c.cabeceo }));
  const ancho = c.ancho * Math.pow(f.ancho / c.ancho, u), k = Math.abs(f.ancho - c.ancho) < 1 ? u : (ancho - c.ancho) / (f.ancho - c.ancho), m = (x, y) => (x || 0) + ((y || 0) - (x || 0)) * k;
  mapa.guiar({ x: m(c.x, f.x), y: m(c.y, f.y), ancho, giro: c.giro, cabeceo: c.cabeceo, cx: m(c.cx, f.cx), cy: m(c.cy, f.cy) });
}
let cero = false;
function mirarEscena() {
  const H = innerHeight, y = (q) => $(q).getBoundingClientRect().top; if (vista !== "carga") $("#letreros").classList.add("fuera"); if (vista === "portada") return irEscena("portada"); if (vista === "elecciones") return irEscena(y("#e-contacto") < H * 1.15 ? "final" : y("#e-prueba") < H * .12 ? "piso" : "estados");
  irEscena(y("#contacto") < H * 1.15 ? "final" : y("#rutas") < H * .12 ? "piso" : y("#la57") < H ? "via" : y("#cero") < H * .55 ? "cero" : "inicio");
  if (escena === "via") guiar57(); if (escena === "inicio") $(".zoom").classList.toggle("fuera", chico() && scrollY > 70); $("#letreros").classList.toggle("fuera", (escena !== "inicio" && escena !== "cero" && !(escena === "via" && apagada < 1)) || (escena === "inicio" && scrollY > 70));
}

// ---------- letreros y zoom ----------
const FIJAS = ["Ciudad de México", "Monterrey", "Guadalajara", "Tijuana", "Mérida", "Veracruz", "Ciudad Juárez", "Culiacán"], CERO = ["Ciudad de México", "Querétaro", "San Luis Potosí", "Pachuca", "Toluca"], VIA = ["Ciudad de México", "Querétaro", "San Luis Potosí", "Matehuala", "Saltillo", "Monclova", "Piedras Negras"];
let base = 31000, corredor = null, d57 = null, abierto = null, estados = {}, nacional = 1, anchoPais = 31000;
const veces = (e) => estados[e].corregido / nacional, cuantas = (v) => (v >= 1.95 ? `${v.toFixed(1)} veces el promedio` : v > 1.05 ? `${Math.round(100 * (v - 1))} % más que el promedio` : v < .95 ? `${Math.round(100 * (1 - v))} % menos que el promedio` : "como el promedio");
// Lo que dice una ciudad es lo de su estado, porque el dato por municipio no se publica en esta página
function decirLugar(e) {
  const s = estados[e], n = e === 15 ? "el Estado de México" : e === 9 ? "la Ciudad de México" : s.n, v = veces(e);
  if (!s.propio) return `Dato poco confiable, con posible subregistro. En ${n} la fiscalía anotó ${s.den ? `${s.den} ${s.den === 1 ? "robo" : "robos"}` : "cero robos"} a transportista de 2023 a 2025. Las aseguradoras no publican su cifra, así que la luz de aquí es un promedio de 17 estados y puede quedarse corta.`;
  return `En ${n} roban ${v >= 1.95 ? `${v.toFixed(1)} veces lo que` : v > 1.05 ? `${Math.round(100 * (v - 1))} % más que` : v < .95 ? `${Math.round(100 * (1 - v))} % menos que` : "casi lo mismo que"} en el promedio del país, por camión que pasa.`;
}
// Puertos de carga. Van como contexto, porque sus rutas no salen con más robos por camión que otras parecidas. El nombre se pone del lado del mar.
const PUERTOS = [["Ensenada", 2, -116.62, 31.85, "o"], ["Guaymas", 26, -110.87, 27.92, "o"], ["Topolobampo", 25, -109.05, 25.6, "o"], ["Mazatlán", 25, -106.39, 23.19, "o"], ["Manzanillo", 6, -104.29, 19.07, "o"], ["Lázaro Cárdenas", 16, -102.17, 17.94, "o"], ["Salina Cruz", 20, -95.19, 16.16, "s"], ["Puerto Chiapas", 7, -92.4, 14.7, "s"],
  ["Altamira", 28, -97.87, 22.48, "e"], ["Tampico", 28, -97.82, 22.25, "e"], ["Tuxpan", 30, -97.32, 20.96, "e"], ["Veracruz", 30, -96.13, 19.2, "e"], ["Coatzacoalcos", 30, -94.41, 18.15, "e"], ["Dos Bocas", 27, -93.18, 18.43, "e"], ["Progreso", 31, -89.66, 21.29, "e"]], MAYORES = ["Manzanillo", "Lázaro Cárdenas", "Veracruz", "Altamira", "Ensenada"];
const ANCLA = '<svg class="ancla" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 5.2V14M5 7.6h6M2.5 9.4C2.9 12 5 14 8 14s5.1-2 5.5-4.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="3.5" r="1.7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
function hacerLugares(l) {
  const es = (x, p) => x[0] === p[0] && x[3] === p[1]; const costa = [...PUERTOS].sort((a, b) => MAYORES.includes(b[0]) - MAYORES.includes(a[0])).map((p) => l.find((x) => es(x, p)) ?? [p[0], Math.round((p[2] + 102) * 913.545), Math.round((p[3] - 24) * 1000), p[1], 1]); l = [...costa, ...l.filter((x) => !PUERTOS.some((p) => es(x, p)))];
  $("#letreros").replaceChildren(); letreros = l.map(([n, x, y, e, hab]) => {
    const b = document.createElement("button"), P = PUERTOS.find((p) => p[0] === n && p[1] === e), puerto = P?.[4] ?? "", c = { n, x, y, e, hab, puerto }, s = estados[e]; b.type = "button"; b.tabIndex = -1;
    if (puerto) b.className = `puerto ${puerto}`; b.innerHTML = `<b>${puerto ? ANCLA : ""}<span>${n}</span></b><i class="dato ${!s.propio ? "nada" : veces(e) > 1.5 ? "alta" : ""}">${s.propio ? cuantas(veces(e)) : `${s.den} ${s.den === 1 ? "denuncia" : "denuncias"} en el estado`}</i><i class="todo">${puerto ? (MAYORES.includes(n) ? "Es uno de los cinco puertos con más contenedores del país. " : "Es puerto de carga. ") + "Comparamos las rutas de puerto con otras parecidas y no salen con más robos por camión. " : ""}${decirLugar(e)}</i>`;
    b.onclick = () => { const o = abierto === c ? null : c; abrir(o); if (o) mapa.irA(x, y, 6500, chico() ? { abajo: innerHeight * .42, arriba: 60 } : { abajo: 118, arriba: 60 }); }; $("#letreros").append(b); return { b, c, ve: false, punta: false, medida: {} };
  });
}
function abrir(c) { abierto = c; for (const l of letreros) l.b.classList.toggle("abierto", l.c === c); colocar(); }
function marcarCiudades() { abrir(escena !== "inicio" || estado.r ? null : abierto); }
let cercaVista = null, anchoVisto = 1e5, libre = false;
function colocar(c) {
  if (!mapa || !letreros.length || vista !== "carga") return; if (c) { anchoVisto = c.camara.ancho; libre = c.libre; }
  const k = anchoVisto / anchoPais, inicio = escena === "inicio", cerca = inicio && !estado.r && libre && k < .8, q = inicio ? estado.q : null, caja = $("#letreros");
  if (cerca !== cercaVista) { cercaVista = cerca; caja.classList.toggle("cerca", cerca);  $("#inicio").classList.toggle("explora", cerca); if (!cerca && abierto && !c) abierto = null; }
  mapa.tacto(inicio);
  const puntas = q && estado.r ? [ciudades[q.origen], ciudades[q.destino]] : null, fijas = escena === "cero" ? CERO : escena === "via" ? VIA : innerWidth < 600 ? FIJAS.slice(0, 5) : FIJAS, minimo = 1700 * k * k, puestas = cerca ? estorbos() : [], s = $("#respuesta"), tope = !s.hidden && !chico() ? s.getBoundingClientRect().left - 6 : innerWidth - 8; let cuantos = 0; const manda = inicio && !cerca && !chico() ? $("#inicio .mando").getBoundingClientRect() : null;
  for (const l of abierto ? [letreros.find((l) => l.c === abierto), ...letreros.filter((l) => l.c !== abierto)] : letreros) {
    const { b, c: g } = l, punta = !!puntas?.some((x) => x.n === g.n && Math.hypot(x.p[0] - g.x, x.p[1] - g.y) < 300), quiere = puntas ? punta : cerca ? g === abierto || g.hab >= minimo || !!g.puerto : g.puerto ? inicio : fijas.includes(g.n); let ve = false;
    if (quiere && cuantos < 34) {
      const p = mapa.proyectar(g.x, g.y, 0);
      if (p.visible) {
        if (l.punta !== punta) { l.punta = punta; b.classList.toggle("punta", punta); }
        const mar = g.puerto && !punta && g !== abierto; if (mar) { if (l.solo !== null) { l.solo = null; b.classList.remove("solo"); } } else if (l.solo) { l.solo = false; b.classList.remove("solo"); }
        const llave = `${cerca}${g === abierto}${punta}${innerWidth}`, [w, h] = (l.medida[llave] ??= [b.offsetWidth, b.offsetHeight]); let x = p.x + 6, y = p.y - h - 4; if (x + w > tope) x = p.x - w - 6;
        if (mar) { // el ancla va sobre el punto y el nombre hacia el mar. Si no cabe, queda solo el ancla
          const A = 22, pasa = (x, y, w, h) => x > 4 && x + w < tope && !puestas.some((k) => x < k.x + k.w + 4 && x + w + 4 > k.x && y < k.y + k.h + 1 && y + h + 1 > k.y) && !(manda && x < manda.right + 8 && x + w > manda.left && y + h > manda.top && y < manda.bottom), donde = (w) => [g.puerto === "o" ? p.x - w + A / 2 : g.puerto === "s" ? p.x - w / 2 : p.x - A / 2, g.puerto === "s" ? p.y - 6 : p.y - h / 2];
          let [X, Y] = donde(w), W = w; const cabe = (cerca || !chico()) && pasa(X, Y, w, h); if (!cabe) { [X, Y] = donde(A); W = A; if (g.puerto === "s") Y = p.y - 6; if (!pasa(X, Y, A, 18)) { if (l.ve) { l.ve = false; b.classList.remove("ve"); } continue; } }
          if (l.solo !== !cabe) { l.solo = !cabe; b.classList.toggle("solo", !cabe); } puestas.push({ x: X, y: Y, w: W, h: cabe ? h : 18 }); b.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px)`; if (!l.ve) { l.ve = true; b.classList.add("ve"); } continue;
        } if (g === abierto) { x = Math.max(8, Math.min(x, tope - w - (chico() ? 60 : 0))); y = Math.max(chico() ? 78 : 74, y); }
        const tapa = (x, y) => puestas.some((k) => x < k.x + k.w + 5 && x + w + 5 > k.x && y < k.y + k.h + 2 && y + h + 2 > k.y); if (!cerca && !punta && g !== abierto && tapa(x, y)) { const o = [[p.x - w - 6, p.y - h - 4], [p.x - w - 6, p.y + 2], [p.x + 6, p.y + 3]].find(([x, y]) => x > 6 && !tapa(x, y)); if (o) [x, y] = o; }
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

// ---------- la rueda ----------
// Arriba del todo no hay a dónde subir, así que girar hacia arriba solo puede querer decir acercar. Ya cerca, girar hacia abajo aleja.
// Cuando la vista vuelve a su tamaño, ese mismo giro se queda quieto un momento y el siguiente ya baja la página.
const giroRueda = { t: 0, modo: "", signo: 0, desde: 0, subio: -1e4 }; addEventListener("scroll", () => { giroRueda.subio = performance.now(); }, { passive: true });
addEventListener("wheel", (e) => {
  if (!mapa || escena !== "inicio" || e.ctrlKey || e.metaKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY || e.target.closest?.(".respuesta, .reloj, textarea")) return;
  const g = giroRueda, hueco = e.timeStamp - g.t, dy = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1), signo = Math.sign(dy), nuevo = hueco > (g.modo === "pagina" ? 420 : 230) || signo !== g.signo, cerca = libre && mapa.meta().ancho < base * .985; g.t = e.timeStamp; g.signo = signo;
  if (nuevo && !(g.modo === "fin" && signo > 0 && e.timeStamp - g.desde < 420)) g.modo = scrollY <= 2 && e.timeStamp - g.subio > 380 && (dy < 0 || cerca) ? "mapa" : "pagina"; // quien viene subiendo la página no quiere acercar
  if (g.modo === "fin" && e.timeStamp - g.desde > 420) g.modo = "pagina";
  if (g.modo === "pagina") return; e.preventDefault(); if (g.modo === "fin") return;
  const k = Math.exp(-Math.max(-140, Math.min(140, dy)) * .0038);
  if (dy > 0 && mapa.meta().ancho / k >= base * .985) { g.modo = "fin"; g.desde = e.timeStamp; abrir(null); if (estado.r) encuadre(); else verPais(); return; }
  mapa.acercar(k, e.clientX, e.clientY);
}, { passive: false });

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
async function verLista() {
  const av = $("#aviso-rutas"), caja = $("#orden"); if (!rutas) { av.textContent = "Todavía estamos cargando los datos. Inténtalo en unos segundos."; return; }
  const { bien: leidas, mal } = leer($("#lista").value, ciudades, { hora: estado.hora % 24 }); av.textContent = "Buscando las rutas."; const bien = [];
  for (const f of leidas) { f.de = f.origen; f.a = f.destino; f.origen = sitio(f.de); f.destino = sitio(f.a); } await Promise.all(leidas.map(async (f) => { f.hay = f.origen !== f.destino && (await asegurar(f).catch(() => false)); })); for (const f of leidas) f.hay ? bien.push(f) : mal.push({ linea: `${nombreDe(f.de)} a ${nombreDe(f.a)}`, porque: "no hay ruta calculada entre esos lugares" }); av.textContent = "";
  const fuera = mal.length ? `${mal.length === 1 ? "Un renglón quedó" : `${mal.length} renglones quedaron`} fuera. ${mal.slice(0, 3).map((m) => `«${m.linea.slice(0, 40)}», ${m.porque}`).join(". ")}.` : "";
  if (!bien.length) { caja.hidden = true; av.textContent = fuera || "Pega al menos una ruta, por ejemplo «Puebla a Veracruz, 4 am, 2 millones, 40 viajes»."; return; }
  const supuso = [...new Set(bien.flatMap((x) => x.supuso))], S = { "la hora": `salida a las ${hh(estado.hora)}`, "el valor": "carga de un millón de pesos", "los viajes": "30 viajes al mes" };
  av.textContent = [fuera, supuso.length && `Donde faltaba el dato usamos ${supuso.map((x) => S[x]).join(", ")}.`].filter(Boolean).join(" ");
  const o = ordenar(bien, rutas), M = o.filas[0].perdida, k = o.filas.length, cada = 1 / o.robos, una = Math.round(100 * M / o.perdida), baja = 1 - o.mejor / o.perdida;
  caja.hidden = false; caja.innerHTML = `<p class="grande" tabindex="-1">${k === 1 ? "En esta ruta" : `En estas ${k} rutas`} la pérdida esperada por robo es de ${pesos(redondoN(o.perdida))} pesos al año${k > 1 ? `, y ${una} % se va en una sola` : ""}.${baja > .03 ? ` Moviendo la salida a la mejor hora serían ${pesos(redondoN(o.mejor))}.` : ""}</p>
  <p>Equivale a ${cada > 1.5 ? `un robo cada ${cada < 10 ? cada.toFixed(1) : Math.round(cada)} años` : `${o.robos.toFixed(1)} robos al año`}. Es un promedio esperado y no descuenta lo que pague tu seguro.</p>
  <ol>${o.filas.map((f) => `<li><div><b>${sinHtml(nombreDe(f.de))} a ${sinHtml(nombreDe(f.a))}</b><span>${hh(f.hora)}, carga de ${corto(f.valor)}, ${Math.round(f.viajes)} viajes al mes</span></div><div class="cuanto"><b>${pesos(redondoN(f.perdida))}</b><span>pesos al año, 1 de cada ${redondo(f.unoEn)} viajes</span></div><div class="rayas" style="--n:${Math.max(1, Math.round(100 * f.perdida / M))}" aria-hidden="true"></div><p>${f.horas >= 12 ? "Pasa de 12 horas y no contamos los descansos, así que no proponemos hora." : f.mejorHora === null ? "Ya sale a una de sus mejores horas." : `Saliendo a las ${hh(f.mejorHora)} serían ${pesos(redondoN(f.perdidaMejor))}.`}${f.desvio ? " Ya cuenta el desvío." : ""}${f.sinDato >= .2 ? " Cruza estados sin cifra propia de las aseguradoras, así que puede ser mayor." : ""}</p></li>`).join("")}</ol><button type="button" id="copiar-orden">Copiar para Excel</button>`;
  caja.querySelector(".grande").focus({ preventScroll: true });
  $("#copiar-orden").onclick = async (e) => {
    const t = [["Origen", "Destino", "Hora", "Valor de la carga", "Viajes al mes", "Un robo cada tantos viajes", "Pérdida esperada al año", "Mejor hora", "Pérdida a la mejor hora"], ...o.filas.map((f) => [conEstado(f.de), conEstado(f.a), hh(f.hora), f.valor, Math.round(f.viajes), Math.round(f.unoEn), Math.round(f.perdida), f.mejorHora === null ? "" : hh(f.mejorHora), Math.round(f.perdidaMejor)])].map((x) => x.join("\t")).join("\n");
    try { await navigator.clipboard.writeText(t); e.target.textContent = "Tabla copiada"; } catch { e.target.textContent = "El navegador no dejó copiar"; } setTimeout(() => { e.target.textContent = "Copiar para Excel"; }, 2500);
  };
}
$("#f-rutas").onsubmit = (e) => { e.preventDefault(); verLista(); };
$("#ejemplo-rutas").onclick = () => { $("#lista").value = EJEMPLO; verLista(); };

// ---------- muestra para empresas ----------
// Cuatro corredores con mucho camión, uno por rumbo. El tercer dato son los camiones diarios que pasan en promedio (georisk/todas/muestras.py).
let MUESTRAS = [], cualMuestra = 0;
async function muestra() { // sale de los mismos datos y la misma cuenta que la consulta
  const [o, d] = MUESTRAS[cualMuestra], na = nombreDe(o), nb = nombreDe(d); if (!(await asegurar({ origen: o, destino: d }).catch(() => false))) return; const r = responder({ origen: o, destino: d, hora: 22, valor: 2e6 }, rutas), c = curvaDe({ origen: o, destino: d }, { conviene: "principal" }), M = Math.max(...c), alta = c.indexOf(M), baja = c.indexOf(Math.min(...c));
  const w = chico() ? 380 : 640, h = 132, px = (i) => 4 + (w - 8) * i / 24, py = (v) => 104 - 78 * (v / M), P = Array.from({ length: 25 }, (_, i) => [px(i), py(c[i % 24])]), curva = P.reduce((s, p, i) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const a = P[i - 1], m = ((a[0] + p[0]) / 2).toFixed(1); return `${s}C${m} ${a[1].toFixed(1)} ${m} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }, "");
  const marca = (i, t) => { const x = px(i), y = py(c[i]); return `<path d="M${x} ${y}V104" stroke="#fff" stroke-opacity=".5"/><circle cx="${x}" cy="${y}" r="5" fill="#fff"/><text class="t" x="${x < 60 ? x + 10 : x}" y="${y - 12}" text-anchor="${x < 60 ? "start" : x > w - 60 ? "end" : "middle"}">${t} ${hh(i)}</text>`; };
  const tercero = r.desvio && r.valorDeCorte ? ["El desvío se paga desde", `${corto(Math.ceil(r.valorDeCorte / 1e5) * 1e5)}`, "de pesos en carga, solo por el robo que evita"] : r.conviene === "desvio" ? ["Desvío", "Sí conviene", "con 2 millones de carga a las 22:00"] : ["Desvío", "No conviene", "ninguno baja 20 % el riesgo"];
  $("#muestra").innerHTML = `<div class="tope"><h3>Así se ve un diagnóstico</h3><select id="cual" aria-label="Ruta de la muestra">${MUESTRAS.map((m, i) => `<option value="${i}"${i === cualMuestra ? " selected" : ""}>${nombreDe(m[0])} a ${nombreDe(m[1])}</option>`).join("")}</select><span>${pesos(r.principal.km)} km, ${pesos(MUESTRAS[cualMuestra][2])} camiones al día</span></div>
  <div class="plano"><canvas role="img" aria-label="Mapa de la ruta de ${na} a ${nb}, del color del riesgo de cada estado que cruza"></canvas><p><i aria-hidden="true"></i>Menos a más robos por camión</p></div>
  <div class="dia"><h3>Riesgo según la hora de salida</h3><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Peor hora ${hh(alta)}, mejor hora ${hh(baja)}"><defs><linearGradient id="m-calor" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="104" y2="24"><stop offset=".45" stop-color="#ffb23e"/><stop offset="1" stop-color="#ff3a24"/></linearGradient></defs><path d="${curva}V104H4Z" fill="url(#m-calor)" opacity=".28"/><path d="${curva}" fill="none" stroke="url(#m-calor)" stroke-width="3"/><path d="M4 104H${w - 4}" stroke="#fff" stroke-opacity=".25"/>${[0, 6, 12, 18, 24].map((i) => `<text x="${px(i)}" y="124" text-anchor="${i === 0 ? "start" : i === 24 ? "end" : "middle"}">${i}</text>`).join("")}${marca(alta, "Peor")}${marca(baja, "Mejor")}</svg></div>
  <dl><div><dt>Peor hora para salir</dt><dd>${hh(alta)}<small>1 de cada ${redondo(1e6 / c[alta])} viajes</small></dd></div><div><dt>Mejor hora para salir</dt><dd>${hh(baja)}<small>1 de cada ${redondo(1e6 / c[baja])} viajes</small></dd></div><div><dt>${tercero[0]}</dt><dd>${tercero[1]}<small>${tercero[2]}</small></dd></div></dl>
  <p>Muestra con datos públicos en cuatro corredores de carga, uno por rumbo. La de tu empresa baja a municipio, a hora y a tus propias unidades.</p>`;
  const pinta = () => { const l = $("#muestra canvas"); if (l && l.clientWidth) plano(l, { estados, poligonos, red: redMapa, tramos: rutas.rutas[clave({ origen: o, destino: d })].a.tramos, lugares: ciudades.slice(0, 560), puntas: [{ n: na, p: r.principal.geo.slice(0, 2) }, { n: nb, p: r.principal.geo.slice(-2) }] }); }; pinta(); document.fonts?.ready.then(pinta);
  $("#cual").onchange = (e) => { cualMuestra = +e.target.value; muestra(); $("#cual").focus(); };
}
function porEstado(E) { $("#tabla-estados").innerHTML = `<table><thead><tr><th scope="col">Estado</th><th scope="col">Robos por cada 100 millones de km de camión</th><th scope="col">Contra el promedio del país</th><th scope="col">Denuncias de 2023 a 2025</th><th scope="col">Cifra propia de aseguradoras</th></tr></thead><tbody>${Object.values(E).sort((a, b) => b.propio - a.propio || b.corregido - a.corregido).map((s) => `<tr><td>${s.n}</td><td>${s.corregido.toFixed(1)}</td><td>${(s.corregido / nacional).toFixed(1)} veces</td><td>${s.den.toLocaleString("es-MX")}</td><td>${s.propio ? "sí" : "no, es un promedio"}</td></tr>`).join("")}</tbody></table>`; }

// Una raya por cada vehículo que contaron las aseguradoras en San Juan del Río y Querétaro
{ const C = 64, F = Math.ceil(889 / C); $("#rayas889").innerHTML = `<svg viewBox="0 0 ${C * 10} ${F * 16}" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="${Array.from({ length: 889 }, (_, i) => `M${(i % C) * 10 + 5} ${Math.floor(i / C) * 16 + 2}v11`).join("")}"/></svg>`; }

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
$$(".copiar").forEach((b) => { b.onclick = async (e) => { try { await navigator.clipboard.writeText("georisk.latam@gmail.com"); e.target.textContent = "Correo copiado"; } catch { e.target.textContent = "Selecciona el correo y cópialo"; } setTimeout(() => { e.target.textContent = "Copiar el correo"; }, 2500); }; });
// ---------- las dos puertas ----------
// Todo vive en una sola página. Lo que va después del gato dice en cuál de las tres vistas se está, y el botón de regresar del navegador funciona.
const TITULO = { portada: "GeoRisk, carga y elecciones en México", carga: "GeoRisk Carga, riesgo de robo por ruta y por hora", elecciones: "GeoRisk Elecciones, del país a los 32 estados" };
const deQuien = (id) => (!id || id === "portada" ? "portada" : id.startsWith("q=") ? "carga" : document.getElementById(id)?.closest("[data-en]")?.dataset.en ?? "portada");
function irVista(id, { foco = true } = {}) {
  const v = deQuien(id), ancla = id && id !== v && !id.startsWith("q=") ? document.getElementById(id) : null;
  if (v !== vista) {
    if (dia) verDia(); vista = v; document.body.dataset.vista = v; document.title = TITULO[v]; scrollTo({ top: 0, behavior: "instant" }); mirarEscena();
    if (v === "carga" && rutas) muestra(); if (foco && !ancla) { const h = document.querySelector(`[data-en="${v}"] h1`); h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  if (ancla) { ancla.scrollIntoView(); ancla.tabIndex = -1; ancla.focus({ preventScroll: true }); } else if (v === "portada" || id === v) scrollTo({ top: 0, behavior: "smooth" });
  if (id?.startsWith("q=")) { const t = new URLSearchParams(id).get("q"); if (t && t !== $("#texto").value) { $("#texto").value = t.slice(0, 200); pedir(t.slice(0, 200)); } }
}
const enGato = () => { const h = location.hash.slice(1); try { return h.startsWith("q=") ? h : decodeURIComponent(h); } catch { return ""; } };
addEventListener("click", (e) => { const a = e.target.closest?.("a[href^='#']"); if (!a || a.classList.contains("saltar") || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); const id = a.getAttribute("href").slice(1); if (deQuien(id) !== vista) try { history.pushState(null, "", `#${id}`); } catch {} irVista(id); });
addEventListener("popstate", () => irVista(enGato(), { foco: false }));
document.title = TITULO[vista];
$("#f-e").onsubmit = (e) => { e.preventDefault(); location.href = `mailto:georisk.latam@gmail.com?subject=${encodeURIComponent("GeoRisk Elecciones")}&body=${encodeURIComponent(`Hola. Me interesa el reparto por estado.\n\n${$("#firma").value.trim()}\n`)}`; };
let quietud = 0, dormido = false; const despierta = () => { clearTimeout(quietud); if (dormido && escena !== "piso") mapa?.pausar(false); dormido = false; quietud = setTimeout(() => { if (!dia && escena !== "piso") { dormido = true; mapa?.pausar(true); } }, 30000); }; // sin nadie enfrente, el mapa descansa
 ["pointermove", "pointerdown", "keydown", "scroll", "touchstart"].forEach((n) => addEventListener(n, despierta, { passive: true }));
addEventListener("keydown", (e) => { if (e.key === "Escape" && estado.r && escena === "inicio") cerrar(); });
addEventListener("scroll", mirarEscena, { passive: true }); let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (A) aciertos(A); if (rutas && vista === "carga") muestra(); votos?.medir(); marcarCiudades(); if (escena === "inicio") estado.r ? encuadre() : verPais(); else if (escena === "cero") verCorredor(); else { if (escena === "via") { verCorredor(); lejos57 = null; } escena = ""; mirarEscena(); } }, 180); });
const ahora = new Date(), AHORA = Math.floor((ahora.getHours() + ahora.getMinutes() / 60) * 4) / 4;
let A = null; ponerHora(AHORA, { desde: "inicio" });
traer("datos/ruta57.json").then((d) => { d57 = { geo: d.geo, resto: d.resto, ...la57(d, { calzada: $("#calzada"), fiscalia: $("#c-f"), aseguradoras: $("#c-a"), estado: $("#c-e"), tabla: $("#tabla57") }) }; guiar57(); }).catch(() => { $("#tira").textContent = "No se pudo cargar la 57. Recarga la página."; });
traer("datos/aciertos.json").then((d) => { A = d; aciertos(d); }).catch(() => { $("#grafica").textContent = "No se pudo cargar la gráfica. Recarga la página."; });
const R0 = "datos/rutas/", antes = { [`${R0}lugares.json`]: traer(`${R0}lugares.json`), [`${R0}red.json`]: traer(`${R0}red.json`) }; Object.values(antes).forEach((p) => p.catch(() => 0));
const bajar = (u) => antes[u] ?? (u.endsWith(".bin") ? fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }) : traer(u));
Promise.all([traer("datos/mapa.json"), traer(`${R0}muestra.json`)]).then(async ([m, mu]) => {
  franja = m.franja; poligonos = m.estadosPol; redMapa = m.red; PAIS = m.contorno.reduce((x, y) => (y.length > x.length ? y : x)); estados = m.estados; nacional = m.nacional; mapa = crearMapa($("#mapa"), m, { alCuadro: (c) => { colocar(c); if (escena === "estados") votos?.pintar(); } }); hacerLugares(m.lugares); porEstado(m.estados); window.georisk = { mapa, estado, ponerHora };
  traer("datos/elecciones.json").then((d) => { votos = elecciones(d, { mapa, poligonos, pais: PAIS, nombres: Object.fromEntries(Object.entries(estados).map(([k, v]) => [k, v.n])), chico }); window.georisk.votos = votos; if (escena === "estados") votos.encuadrar(0); }).catch((e) => { console.error(e); $("#e-queda").textContent = "No se pudieron cargar los datos. Recarga la página."; });
  if (!mapa) { $("#mapa").hidden = $("#letreros").hidden = true; $(".palanca").hidden = $("#modo-dice").hidden = true; } ponerModo("corregido"); ponerHora(AHORA, { desde: "inicio" }); escena = ""; mirarEscena();
  const L = await iniciar({ base: R0, red: m.red, traer: bajar }), otros = (await antes[`${R0}lugares.json`]).otros;
  ciudades = [...L, ...otros.map(([n, e, de, km, hab, al]) => ({ n, e, estado: estados[e].n, de, km, hab, alias: al ? [al] : [] }))]; rutas = { rutas: {} }; MUESTRAS = mu;
  hacerLugares([...L.map((c) => [c.n, ...c.p, c.e, c.hab]), ...m.lugares.filter((x) => !L.some((c) => c.p[0] === x[1] && c.p[1] === x[2]))]); marcarCiudades(); if (vista === "carga") muestra(); window.georisk.listo = true;
  const q = new URLSearchParams(location.hash.slice(1)).get("q") ?? new URLSearchParams(location.search).get("q"); if (pendiente ?? q) { const t = (pendiente ?? q).slice(0, 200); $("#texto").value = t; preguntar(t); }
}).catch((e) => { fallo = true; console.error(e); $("#aviso").textContent = "No se pudieron cargar los datos del mapa. Recarga la página o escríbenos a georisk.latam@gmail.com."; });
