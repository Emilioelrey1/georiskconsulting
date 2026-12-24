// Ordena una lista de rutas por lo que se espera perder al año. Todo pasa en el navegador.
import { entender, responder } from "./consulta.js";
const CADA = "(d[ií]as?|semanas?|mes(?:es)?|años?|diari[oa]s?|semanal(?:es)?|mensual(?:es)?|anual(?:es)?)";
const VIAJES = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:viajes?|salidas|vueltas|veces|redondos)?(?:\\s+redondos)?\\s*(?:(?:al|por|a la|cada|x|/)\\s*)?${CADA}(?!\\p{L})|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:viajes?|salidas|vueltas|veces|redondos)`, "iu");
const alMes = (c) => (/^d/i.test(c) ? 30.4 : /^s/i.test(c) ? 4.35 : /^a/i.test(c) ? 1 / 12 : 1);

export function leer(texto, ciudades, { hora, valor = 1e6, viajes = 30 }) {
  const bien = [], mal = [];
  for (const cruda of texto.split(/\r?\n/)) {
    let l = cruda.trim(); if (!l || (/origen/i.test(l) && /destino/i.test(l))) continue;
    let v = null; const m = VIAJES.exec(l); if (m) { v = Number((m[1] ?? m[3]).replace(/,/g, "")) * (m[2] ? alMes(m[2]) : 1); l = l.replace(m[0], " "); }
    const c = l.split(/\t|;|\|/).map((x) => x.trim()).filter(Boolean); if (c.length > 2) { const u = c[c.length - 1]; if (v === null && c.length > 4 && /^\d{1,4}$/.test(u)) { v = Number(u); c.pop(); } if (/^([01]?\d|2[0-4])$/.test(c[2])) c[2] += ":00"; l = c.join(", "); }
    const e = entender(l, ciudades);
    if (e.desconocido || e.faltan.length || e.origen === e.destino) { mal.push({ linea: cruda.trim(), porque: e.desconocido ? `no tenemos ${e.desconocido}` : e.origen === e.destino && e.origen != null ? "es la misma ciudad" : "falta el origen o el destino" }); continue; }
    bien.push({ origen: e.origen, destino: e.destino, hora: e.hora ?? hora, valor: e.valor ?? valor, viajes: v ?? viajes, supuso: [e.hora == null && "la hora", e.valor == null && "el valor", v == null && "los viajes"].filter(Boolean) });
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
