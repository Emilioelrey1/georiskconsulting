// Ordena una lista de rutas por lo que se espera perder al año. Todo pasa en el navegador.
import { entender, responder } from "./consulta.js";
const CADA = "(d[ií]as?|semanas?|mes(?:es)?|años?|diari[oa]s?|semanal(?:es)?|quincenas?|quincenal(?:es)?|mensual(?:es)?|anual(?:es)?)";
const VIAJES = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:viajes?|salidas|vueltas|veces|redondos)?(?:\\s+redondos)?\\s*(?:(?:al|por|a la|en la|cada|x|c/|/)\\s*)?${CADA}(?!\\p{L})|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:viajes?|salidas|vueltas|veces|redondos)`, "iu");
const alMes = (c) => (/^d/i.test(c) ? 30.4 : /^s/i.test(c) ? 4.35 : /^q/i.test(c) ? 2.17 : /^a/i.test(c) ? 1 / 12 : 1);

// Columnas de una tabla pegada. Con títulos se buscan por nombre y sin títulos van en el orden que pide la página.
const TITULOS = { viajes: /viajes al mes|viajes|frecuencia|salidas al/i, valor: /valor|carga|mercanc|monto/i, hora: /hora|salida/i, origen: /origen|sale de|desde/i, destino: /destino|llega|hacia/i };
const numero = (t) => (/^\$?\s*\d[\d,]*(\.\d+)?$/.test(t) ? Number(t.replace(/[$,\s]/g, "")) : null);
const TERCER = /(\d*)\s*(?:viajes?|salidas?|vueltas?)?\s*cada tercer d[ií]a/i;
const veces = (t) => { const c = TERCER.exec(t); if (c) return (Number(c[1]) || 1) * 15.2; const m = VIAJES.exec(t); if (m) return Number((m[1] ?? m[3]).replace(/,/g, "")) * (m[2] ? alMes(m[2]) : 1); return numero(t); };
function acomodar(filas) {
  const t = filas[0], hay = t.some((x) => TITULOS.origen.test(x)) && t.some((x) => TITULOS.destino.test(x)); if (!hay) return { col: null, filas };
  const col = {}, usada = new Set(); for (const k in TITULOS) { const i = t.findIndex((x, q) => !usada.has(q) && TITULOS[k].test(x)); if (i >= 0) { col[k] = i; usada.add(i); } } const v = t[col.viajes] ?? ""; col.por = /seman/i.test(v) ? 4.35 : /quincen/i.test(v) ? 2.17 : /diari|d[ií]a/i.test(v) ? 30.4 : /anual|año/i.test(v) ? 1 / 12 : 1; return { col, filas: filas.slice(1) };
}
function deTabla(c, col) { // celdas a frase y viajes
  let [o, d, h, v, n] = col ? ["origen", "destino", "hora", "valor", "viajes"].map((k) => (col[k] == null ? "" : c[col[k]] ?? "")) : c;
  if (!col && numero(h ?? "") >= 1000) [h, v, n] = ["", h, v];                                    // sin columna de hora
  const x = numero(h ?? ""); if (x !== null) h = x > 0 && x < 1 ? `${Math.floor(Math.round(x * 1440) / 60)}:${String(Math.round(x * 1440) % 60).padStart(2, "0")}` : x <= 24 ? `${x}:00` : h;
  const p = numero(v ?? ""); return { frase: `de ${o} a ${d}${h ? `, ${h}` : ""}${v ? `, ${p === null ? v : `${p} pesos`}` : ""}`, v: !n ? null : numero(n) !== null ? numero(n) * (col?.por ?? 1) : veces(n) };
}

export function leer(texto, ciudades, { hora, valor = 1e6, viajes = 30 }) {
  const bien = [], mal = [], lineas = texto.split(/\r?\n/).filter((l) => l.trim()), sep = ["\t", ";", "|"].find((s) => lineas.some((l) => l.split(s).length > 2)) ?? (lineas.length && lineas.every((l) => !/,\s/.test(l) && l.split(",").length > 3) ? "," : undefined);
  let items;
  if (sep) { const { col, filas } = acomodar(lineas.map((l) => l.split(sep).map((x) => x.trim()))); items = filas.map((c) => ({ cruda: c.filter(Boolean).join(", "), ...(c.length > 2 || col ? deTabla(c, col) : { frase: c.join(" ") }) })); }
  else items = lineas.filter((l) => !(TITULOS.origen.test(l) && TITULOS.destino.test(l))).map((l) => { const m = TERCER.exec(l) || VIAJES.exec(l), c = l.split(/,\s+|,(?=\D)|(?<=\D),/); let v = null, frase = l; if (m) { v = veces(m[0]); frase = l.replace(m[0], " "); } else if (c.length > 4 && /^\s*\d{1,4}\s*$/.test(c[c.length - 1])) { v = Number(c.pop()); frase = c.join(", "); } return { cruda: l.trim(), frase, v }; });
  for (const { cruda, frase, v = null } of items) {
    const e = entender(frase, ciudades), no = (porque) => mal.push({ linea: cruda, porque });
    if (e.desconocido) no(`no tenemos ${e.desconocido}`); else if (e.origen !== null && e.origen === e.destino) no("es la misma ciudad"); else if (e.faltan.length) no("falta el origen o el destino"); else if (v === 0) no("dice cero viajes");
    else bien.push({ origen: e.origen, destino: e.destino, hora: e.hora ?? hora, valor: e.valor ?? valor, viajes: v ?? viajes, supuso: [e.hora == null && "la hora", e.valor == null && "el valor", v == null && "los viajes"].filter(Boolean) });
  }
  return { bien, mal };
}

export function ordenar(filas, rutas) {
  const o = filas.map((q) => {
    const r = responder(q, rutas), A = r.conviene === "desvio" ? r.desvio : r.principal, año = q.viajes * 12, mueve = A.horas < 12 && Math.abs(r.mejorHora - q.hora) >= 1 && r.unoEnMejor > 1.15 * A.unoEn;
    return { ...q, unoEn: A.unoEn, desvio: r.conviene === "desvio", horas: A.horas, sinDato: A.sinDato, robos: A.prob * año, perdida: A.prob * año * q.valor, mejorHora: mueve ? r.mejorHora : null, perdidaMejor: mueve ? (año * q.valor) / r.unoEnMejor : A.prob * año * q.valor };
  }).sort((a, b) => b.perdida - a.perdida);
  const s = (k) => o.reduce((x, y) => x + y[k], 0);
  return { filas: o, robos: s("robos"), perdida: s("perdida"), mejor: s("perdidaMejor") };
}
