// Mapa vivo de carreteras de carga. WebGL2 puro, sin bibliotecas.
//
// Unidades: las de mapa.json, milésimas de grado (x al este desde 102° O, y al norte desde 24° N). `z` va en las mismas unidades.
// Todo se dibuja sobre una esfera del tamaño de la Tierra, con el punto que mira la cámara siempre arriba.
// Cámara: { x, y } punto del suelo al centro, `ancho` del suelo visible en ese punto,
// `giro` rumbo en grados hacia el que se mira (0 norte, 90 este),
// `cabeceo` inclinación en grados (0 cenital, 60 casi rasante).
//
// Además de lo pactado en el contrato:
//   camara(nombre, { ms, margen })  acepta el mismo margen que encuadrar
//   encuadrar(puntos, margen, { ms, giro, cabeceo })
//   altura(idEstado)                altura actual de la cortina, para poner etiquetas en su cima
//   cuadro(ms)                      dibuja un solo cuadro aunque esté en pausa
import { factorSuave, sol, RUTA, FARO, RIESGO_BAJO, RIESGO_ALTO } from "./luz.js";

const RAD = Math.PI / 180, RT = 1000 / RAD, KX = RAD / 1000 / Math.cos(24 * RAD), KY = RAD / 1000, FOCO = 1.5, ANCHO_PAIS = 31000, GIRO_MAX = 30, POR_TRAMO = 14, ESCALA_PAIS = ANCHO_PAIS / 1440;
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const mezcla = (a, b, u) => a + (b - a) * u;
const mezcla3 = (a, b, u) => [mezcla(a[0], b[0], u), mezcla(a[1], b[1], u), mezcla(a[2], b[2], u)];
const suave = (u) => u * u * (3 - 2 * u);
const suaveLargo = (u) => u * u * u * (u * (6 * u - 15) + 10);
const cuerda = (u) => 1 - Math.pow(1 - u, 3);

/* ───────────────────────── sombreadores ───────────────────────── */

const COMUN = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uT, uR, uF, uSC, uTam, uCen; uniform vec2 uLat; // seno y coseno de la latitud del centro
uniform float uD, uFoco;
const float RT = ${RT.toFixed(4)}, KX = ${KX}, KY = ${KY};
`;
const PROY = `
vec3 proy(vec3 p) {
  float dl = (p.x - uT.x) * KX, df = (p.y - uT.y) * KY, sd = sin(df), cd = cos(df), cp = uLat.y * cd - uLat.x * sd;
  float a = sin(dl * .5), b = sin(df * .5); a *= 2. * a; b *= 2. * b;
  vec2 v = vec2(cp * sin(dl), sd + uLat.x * cp * a); float al = -b - uLat.y * cp * a, z = al * RT + p.z * (1. + al); v *= RT + p.z;
  float q = dot(v, uF), w = uD + q * uSC.x - z * uSC.y;
  return vec3(uFoco * vec2(dot(v, uR), q * uSC.y + z * uSC.x) / w + uCen, w);
}
vec4 aClip(vec3 s) { return vec4(s.xy * 2. / uTam * s.z, 0., s.z); }
`;
const RIESGO = `
uniform float uRies[33]; uniform float uFactor, uKz, uTope;
uniform vec3 uBajo, uAlto;
float ries(ivec2 e) { return .5 * (uRies[e.x] + uRies[e.y]) * uFactor; }
float tono(float r) { return smoothstep(10., 52., r); }
`;
const TRAMA = `
float trama(vec2 p) { return (fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5) / 255.; }
`;
const ATRIB = `
layout(location=0) in vec4 aAB; layout(location=1) in vec4 aTS; layout(location=2) in vec4 aE; layout(location=3) in vec2 aFin;
`;

// El planeta, a pantalla completa. Cada punto de la pantalla lanza un rayo contra la esfera.
const CIELO_V = `${COMUN} void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
const CIELO_F = `${COMUN}${TRAMA} out vec4 o;
uniform vec3 uSol; uniform vec4 uCaja; uniform float uLon, uListo, uCerca; uniform sampler2D uMundo, uTierra, uLuces, uPais;
float azar(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec2 s = (gl_FragCoord.xy - uTam * .5 - uCen) / uFoco; vec3 v = vec3(uF * uSC.x, -uSC.y);
  vec3 r = normalize(v + vec3(uR, 0.) * s.x + vec3(uF * uSC.y, uSC.x) * s.y), C = -v * uD / RT;
  float b = dot(C + vec3(0., 0., 1.), r), c = dot(C, C) + 2. * C.z, disc = b * b - c; vec3 col = vec3(0.);
  if (disc > 0. && b < 0.) {
    float t = c / (-b + sqrt(disc)); vec3 n = normalize(C + r * t + vec3(0., 0., 1.));
    float la = asin(clamp(uLat.y * n.y + uLat.x * n.z, -1., 1.)), lo = uLon + atan(n.x, uLat.y * n.z - uLat.x * n.y);
    vec2 g = vec2(lo, la) * 57.29578, w = vec2(g.x / 360. + .5, .5 - g.y / 180.), q = vec2((g.x + 138.) / 72., (50. - g.y) / 54.), p = vec2((lo * 57.29578 + 102.) * ${(1000 * Math.cos(24 * RAD)).toFixed(5)}, (g.y - 24.) * 1000.);
    vec2 dx = dFdx(w), dy = dFdy(w); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    vec3 m = textureGrad(uMundo, w, dx, dy).rgb; vec2 e = min(q, 1. - q); float dentro = smoothstep(0., .06, min(e.x, e.y));
    if (dentro > 0.) m = mix(m, texture(uTierra, q).rgb, dentro);
    float mx = texture(uPais, vec2(p.x - uCaja.x, uCaja.w - p.y) / (uCaja.zw - uCaja.xy)).r, L = dot(m, vec3(.3, .59, .11)), agua = smoothstep(.02, .1, m.b - max(m.r, m.g) * 1.02), sol = dot(n, uSol), dia = smoothstep(-.16, .3, sol);
    m = pow(m, vec3(1.12)); vec3 lejos = mix(vec3(L), m, .75) * .8;
    vec3 base = mix(lejos, m * 1.12, max(mx, 0.)), noche = mix(vec3(L), base, .45) * mix(vec3(.3, .38, .56), vec3(.5, .58, .76), mx) * mix(1., .62, agua);
    float luces = textureGrad(uLuces, w, dx, dy).r * (1. - mx); noche += vec3(.8, .88, 1.) * luces * luces * .5;
    vec3 claro = base * (.36 + .66 * clamp(sol, 0., 1.)) * mix(1., .85, agua); claro += vec3(.5, .22, .06) * L * exp(-pow((sol - .04) / .13, 2.)) * .55; // el sol bajo pinta la tierra
    claro += vec3(1., .9, .75) * agua * pow(max(dot(reflect(-uSol, n), -r), 0.), 46.) * .16 * clamp(sol * 4., 0., 1.);
    col = mix(noche, claro, dia); float borde = 1. - max(dot(n, -r), 0.);
    col = mix(col, vec3(.16, .36, .78) * (.16 + .84 * dia), pow(borde, 3.2) * .85);
    col *= uListo;
  } else {
    float h = sqrt(max(dot(C + vec3(0., 0., 1.), C + vec3(0., 0., 1.)) - b * b, 0.)) - 1.; vec3 n = normalize(C + vec3(0., 0., 1.) - r * b); float dia = smoothstep(-.25, .3, dot(n, uSol));
    vec3 w = vec3(n.x, 0., 0.); w = vec3(r.x, uLat.y * r.y + uLat.x * r.z, uLat.y * r.z - uLat.x * r.y); float cs = cos(uLon), sn = sin(uLon); w = vec3(w.x * cs + w.z * sn, w.y, w.z * cs - w.x * sn);
    vec3 z = w * 300., k = floor(z), f = fract(z) - .5; float a = azar(k), pt = step(.978, a) * smoothstep(.34, .0, length(f)); col = vec3(.75, .82, 1.) * pt * (.12 + 40. * (a - .978));
    col += vec3(.2, .46, 1.) * exp(-h * 62.) * (.13 + .87 * dia) * .85 * uListo;
  }
  o = vec4(col + trama(gl_FragCoord.xy), 1.);
}`;

// Cintas sobre el suelo: carreteras, linderos, costa y ruta. Cada tramo es una cápsula, así las uniones no dejan huecos.
const CINTA_V = `${COMUN}${PROY}${RIESGO}${ATRIB}
uniform vec3 uAncho; // base, por tráfico, mínimo, en px del centro (media cinta)
uniform float uZ, uTinte;
out vec2 vL; flat out vec4 vD; out vec2 vS; flat out vec3 vTinte;
void main() {
  vec2 A = aAB.xy, B = aAB.zw, d = B - A; float L = length(d); vec2 t = L > .01 ? d / L : vec2(1., 0.), n = vec2(-t.y, t.x);
  int k = gl_VertexID; vec2 P = (k & 1) == 0 ? A : B; float ex = (k & 1) == 0 ? -1. : 1., la = k < 2 ? -1. : 1.;
  vec3 c = proy(vec3(P, uZ));
  float pn = max(distance(proy(vec3(P + n * 20., uZ)).xy, c.xy) / 20., 1e-5), pt = max(distance(proy(vec3(P + t * 20., uZ)).xy, c.xy) / 20., 1e-5);
  float hw = (uAncho.x + uAncho.y * aTS.x) * uD / uFoco, px = hw * pn, m = max(uAncho.z, px), h = m / pn;
  float sobra = min(1.5 / pn, h * 4. + 60.), sobraT = min(1.5 / pt, h * 4. + 60.);
  vec2 Q = P + n * la * (h + sobra) + t * ex * (h + sobraT);
  vL = vec2((k & 1) == 0 ? -(h + sobraT) : L + h + sobraT, la * (h + sobra));
  vD = vec4(L, h, px / m, m); vS = vec2(mix(aTS.y, aTS.z, clamp(vL.x / max(L, .01), 0., 1.)), aTS.x);
  float r = ries(ivec2((k & 1) == 0 ? aE.xy : aE.zw));
  vTinte = mix(uBajo, uAlto, tono(r)); vS.y = uTinte > 0. ? smoothstep(0., 16., r) : 0.;
  gl_Position = c.z < uD * .12 ? vec4(2., 2., 2., 1.) : aClip(proy(vec3(Q, uZ)));
}`;
const CINTA_F = `${COMUN}${TRAMA} in vec2 vL; flat in vec4 vD; in vec2 vS; flat in vec3 vTinte; out vec4 o;
uniform vec4 uColor; uniform float uTinte, uHalo, uRevela, uEje; uniform vec3 uEjeCol;
void main() {
  float x = max(max(-vL.x, vL.x - vD.x), 0.), d = length(vec2(x, vL.y)), g = max(fwidth(d), 1e-5), a;
  if (uHalo > 0.) { float u = clamp(1. - d / vD.y, 0., 1.); a = u * u * uHalo; }
  else a = clamp((vD.y - d) / g + .5, 0., 1.) * mix(.35, 1., vD.z);
  vec3 c = uColor.rgb; if (uTinte > 0.) c = mix(c, vTinte, uTinte * vS.y);
  if (uHalo > 0.) a *= uTinte > 0. ? vS.y : 1.;
  if (uEje > 0. && vD.w > 2.4) c = mix(c, uEjeCol, uEje * smoothstep(2.4, 4., vD.w) * clamp((.045 * vD.y - abs(vL.y)) / g + .75, 0., 1.));
  a *= uColor.a * smoothstep(0., .015, uRevela - vS.x);
  o = vec4(c * a, a);
}`;

// Cortinas. Cada tramo es una lámina vertical con un poco de cuerpo, integrada a lo ancho y a lo alto en forma cerrada:
// así no desaparece cuando se ve de canto y las uniones entre tramos suman exactamente uno.
const CORT_V = `${COMUN}${PROY}${RIESGO}${ATRIB}
uniform float uGrueso, uAlza, uAclara;
out vec2 vP; flat out vec4 vG; flat out vec4 vM; flat out vec4 vR; flat out vec2 vI;
void main() {
  vec4 ab = aAB, ts = aTS, es = aE; vec2 fin = aFin;
  gl_Position = vec4(2., 2., 2., 1.);
  float rA = ries(ivec2(es.xy)), rB = ries(ivec2(es.zw));
  float zA = min(rA, uTope) * uKz * uAlza, zB = min(rB, uTope) * uKz * uAlza;
  vec3 a0 = proy(vec3(ab.xy, 0.)), b0 = proy(vec3(ab.zw, 0.)), a1 = proy(vec3(ab.xy, zA)), b1 = proy(vec3(ab.zw, zB));
  if (min(min(a0.z, b0.z), min(a1.z, b1.z)) < uD * .15) return;
  vec2 u = a1.xy - a0.xy + b1.xy - b0.xy; float lu = length(u); if (lu < 1.) return;
  u /= lu; vec2 n = vec2(u.y, -u.x), d = b0.xy - a0.xy; float da = dot(d, n), db = dot(d, u);
  float hA = max(length(a1.xy - a0.xy), .5), hB = max(length(b1.xy - b0.xy), .5), len = length(d);
  float s = da < 0. ? -1. : 1.; n *= s; da = max(abs(da), .2);
  float w = uGrueso, pad = w + .5, ex = min(abs(db) / da * pad, abs(db)) + 1.5;
  bool der = (gl_VertexID & 1) == 1, arr = gl_VertexID > 1;
  float x = der ? da + pad : -pad, y = (der ? db : 0.) + (arr ? (der ? hB : hA) + ex : -ex);
  vP = vec2(x, y); vG = vec4(da, db, hA, hB);
  float ca = clamp(da / max(len, .2), 0., 1.);
  vM = vec4(w, max(len, .2) / da * mix(.055, 1., ca) / (1. + uAclara * ts.w * (1.3 - ts.x)), ts.x, ts.y); vR = vec4(tono(rA), tono(rB), fin); vI = vec2(gl_InstanceID * 7 % 61, gl_InstanceID * 13 % 53);
  gl_Position = vec4((a0.xy + n * x + u * y) * 2. / uTam, 0., 1.);
}`;
const CORT_F = `${COMUN}${TRAMA} in vec2 vP; flat in vec4 vG; flat in vec4 vM; flat in vec4 vR; flat in vec2 vI; out vec4 o;
uniform vec3 uBajo, uAlto; uniform vec4 uFuerza; // densidad menor, densidad mayor, opacidad máxima, cuánto tapa
uniform float uRevela, uCaida;
float S(float x) { float u = clamp(x / vM.x * .5 + .5, 0., 1.); return u * u * (3. - 2. * u); }
float F(float h) { return 1. - pow(1. - clamp(h, 0., 1.), uCaida + 1.); }
void main() {
  float a = vP.x, b = vP.y, da = vG.x;
  float c = (S(a) - S(a - da)) * vM.y;
  float s0 = clamp((a - vM.x * .6) / da, 0., 1.), s1 = clamp((a + vM.x * .6) / da, 0., 1.), sm = .5 * (s0 + s1), H = mix(vG.z, vG.w, sm);
  float h0 = (b - s1 * vG.y) / H, h1 = (b - s0 * vG.y) / H, hm = .5 * (h0 + h1), m = max(.5 * abs(h1 - h0), .6 / H);
  float f = (F(hm + m) - F(hm - m)) / (2. * m * (uCaida + 1.));
  float D = c * f * mix(uFuerza.x, uFuerza.y, vM.z) * mix(vR.z, vR.w, sm) * smoothstep(0., .02, uRevela - vM.w);
  float al = max(0., uFuerza.z * (1. - exp(-D)) - .01); if (al < .001) discard;
  vec3 col = mix(uBajo, uAlto, mix(vR.x, vR.y, sm));
  o = vec4(col * al, al * uFuerza.w) + trama(gl_FragCoord.xy + vI); // con muchas capas tenues, el redondeo a 8 bits ensuciaría el color
}`;

// Luces de los camiones. El recorrido está en una textura con puntos a paso fijo.
const LUCES_V = `${COMUN}${PROY}
layout(location=0) in vec4 aC; // inicio, puntos, fase, sentido y velocidad
layout(location=1) in float aT;
uniform highp sampler2D uCam; uniform float uPasos, uCarril, uRadio, uParte; out vec2 vP; flat out vec3 vL;
vec2 pt(int i) { return texelFetch(uCam, ivec2(i & 255, i >> 8), 0).xy; }
void main() {
  float n = aC.y - 1., t = fract(aC.z + uPasos * abs(aC.w) / n), s = (aC.w < 0. ? 1. - t : t) * n; int i = int(min(floor(s), n - 1.));
  vec2 A = pt(int(aC.x) + i), B = pt(int(aC.x) + i + 1), d = B - A; float L = length(d); d = L > .01 ? d / L : vec2(1., 0.); d *= sign(aC.w);
  vec2 P = mix(A, B, s - float(i)) + vec2(d.y, -d.x) * uCarril * (.35 + aT) * uD / uFoco;
  vec3 c = proy(vec3(P, 0.)), e = proy(vec3(P + d * 10., 0.)); vec2 u = e.xy - c.xy; float lu = length(u); u = lu > 1e-4 ? u / lu : vec2(1., 0.);
  float esc = clamp(uD / c.z, .6, 1.5), r = uRadio * esc, lar = r * 1.6, k = min(1., min(t, 1. - t) * n / 6.);
  vec2 q = vec2((gl_VertexID & 1) == 0 ? -1. : 1., gl_VertexID < 2 ? -1. : 1.) * vec2(lar + r + 1., r + 1.);
  vP = q; vL = vec3(lar, r, k);
  gl_Position = (c.z < uD * .15 || aC.y < 3. || float(gl_InstanceID) > uParte) ? vec4(2., 2., 2., 1.) : vec4((c.xy + u * q.x + vec2(-u.y, u.x) * q.y) * 2. / uTam, 0., 1.);
}`;
const LUCES_F = `${COMUN} in vec2 vP; flat in vec3 vL; out vec4 o; uniform vec4 uColor; uniform float uTapa;
void main() {
  float x = clamp(vP.x, -vL.x, vL.x * .4), d = length(vec2(vP.x - x, vP.y)), cola = smoothstep(-vL.x - vL.y, vL.x * .4, vP.x);
  float a = clamp(vL.y - d + .5, 0., 1.) * mix(.15, 1., cola) * vL.z * uColor.a; o = vec4(uColor.rgb * a, a * uTapa);
}`;

/* ───────────────────────── geometría ───────────────────────── */

const anillo = (p) => (p[0] === p[p.length - 2] && p[1] === p[p.length - 1] ? p.slice(0, -2) : p);

function lineas(anillos) {
  const o = [];
  for (const r of anillos) { const p = anillo(r), n = p.length / 2; for (let i = 0; i < n; i++) { const k = (i + 1) % n; o.push(p[2 * i], p[2 * i + 1], p[2 * k], p[2 * k + 1], 0, 0, 0, 0, 0, 0, 0, 0, 1, 1); } }
  return new Float32Array(o);
}

// Los linderos compartidos vienen dos veces en los polígonos, no siempre con los mismos puntos, y la costa ya se dibuja aparte.
function linderos(estadosPol, contorno) {
  const CEL = 400, celdas = new Map(), o = [], id = (x, y) => Math.floor(x / CEL) * 4096 + Math.floor(y / CEL);
  const guardar = (e, ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / CEL) + 1, ya = new Set(); for (let i = 0; i <= n; i++) { const k = id(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n); if (!ya.has(k)) { ya.add(k); celdas.has(k) ? celdas.get(k).push([e, ax, ay, bx, by]) : celdas.set(k, [[e, ax, ay, bx, by]]); } } };
  const cerca = (e, x, y) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [f, ax, ay, bx, by] of celdas.get(id(x + i * CEL, y + j * CEL)) || []) {
      if (f === e) continue; const dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy, u = q ? limitar(((x - ax) * dx + (y - ay) * dy) / q, 0, 1) : 0; if (Math.hypot(ax + u * dx - x, ay + u * dy - y) < (f < 0 ? 170 : 120)) return true;
    }
    return false;
  };
  for (const r of contorno) { const p = anillo(r), n = p.length / 2; for (let i = 0; i < n; i++) { const k = (i + 1) % n; guardar(-1, p[2 * i], p[2 * i + 1], p[2 * k], p[2 * k + 1]); } }
  for (const [e, r] of estadosPol) {
    const p = anillo(r), n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * k], by = p[2 * k + 1], m = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 90)); let ini = -1;
      const P = (q) => [ax + ((bx - ax) * q) / m, ay + ((by - ay) * q) / m];
      for (let q = 0; q <= m; q++) {
        const libre = q < m && !cerca(e, ...P(q + 0.5)); if (libre && ini < 0) ini = q;
        if (!libre && ini >= 0) { o.push([e, ...P(ini), ...P(q)]); ini = -1; }
      }
    }
    for (const l of o) if (l[0] === e) guardar(...l);
  }
  return new Float32Array(o.flatMap(([, ax, ay, bx, by]) => [ax, ay, bx, by, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1]));
}

const trafico = (v) => Math.pow(limitar((v - 700) / 19300, 0, 1), 0.6);

// Parte el tramo cerca de sus extremos para que el cambio de estado o el fin del camino se resuelva en poco espacio.
function agregarTramo(o, ax, ay, bx, by, t, e, ea, eb, fa, fb, sa = 0, sb = 0) {
  const L = Math.hypot(bx - ax, by - ay); if (L < 0.5) return;
  const cerca = Math.min(110, L / 2), pa = ea !== e || fa < 1, pb = eb !== e || fb < 1, u = cerca / L;
  const P = (k) => [ax + (bx - ax) * k, ay + (by - ay) * k], S = (k) => sa + (sb - sa) * k;
  const cortes = [[0, ea, fa]]; if (pa) cortes.push([u, e, 1]); if (pb && !(pa && u === 0.5)) cortes.push([1 - u, e, 1]); cortes.push([1, eb, fb]);
  for (let i = 0; i < cortes.length - 1; i++) {
    const [k, e1, f1] = cortes[i], [q, e2, f2] = cortes[i + 1], a = P(k), b = P(q);
    o.push([a[0], a[1], b[0], b[1], t, S(k), S(q), 0, e, e1, e, e2, f1, f2]);
  }
}

function prepararRed(red) {
  const clave = (x, y) => (x + 20000) * 50000 + (y + 20000), nodos = new Map();
  red.forEach(([e, , p], i) => {
    for (const fin of [0, 1]) { const k = fin ? p.length - 2 : 0, id = clave(p[k], p[k + 1]); let n = nodos.get(id); if (!n) nodos.set(id, (n = { x: p[k], y: p[k + 1], t: [] })); n.t.push([i, fin, e]); }
  });
  // Una punta suelta con otra a un paso es un hueco de los datos, no un fin de camino.
  const celda = (x, y) => Math.floor(x / 60) * 4096 + Math.floor(y / 60), rejilla = new Map();
  for (const n of nodos.values()) { const c = celda(n.x, n.y); rejilla.has(c) ? rejilla.get(c).push(n) : rejilla.set(c, [n]); }
  const suelta = (n) => {
    if (n.t.length > 1) return false;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const m of rejilla.get(celda(n.x + 60 * i, n.y + 60 * j)) || []) if (m !== n && Math.hypot(m.x - n.x, m.y - n.y) < 45 && !(m.t.length === 1 && m.t[0][0] === n.t[0][0])) return false;
    return true;
  };
  const tramos = [];
  red.forEach(([e, v, p]) => {
    const t = trafico(v), n = p.length / 2, na = nodos.get(clave(p[0], p[1])), nb = nodos.get(clave(p[2 * n - 2], p[2 * n - 1]));
    const otro = (nd) => (nd.t.find((q) => q[2] !== e) || [0, 0, e])[2], ea = otro(na), eb = otro(nb), fa = suelta(na) ? 0 : 1, fb = suelta(nb) ? 0 : 1;
    for (let i = 0; i < n - 1; i++) agregarTramo(tramos, p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], t, e, i ? e : ea, i === n - 2 ? eb : e, i ? 1 : fa, i === n - 2 ? fb : 1);
  });
  // Cuántas carreteras corren juntas en cada sitio. Donde hay muchas, cada cortina se aclara para que el centro del país no se empaste.
  const CEL = 300, idc = (x, y) => Math.floor(x / CEL) * 4096 + Math.floor(y / CEL), junto = new Map();
  for (const q of tramos) { const k = idc((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); junto.set(k, (junto.get(k) || 0) + Math.hypot(q[2] - q[0], q[3] - q[1])); }
  for (const q of tramos) { let L = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) L += junto.get(idc((q[0] + q[2]) / 2 + i * CEL, (q[1] + q[3]) / 2 + j * CEL)) || 0; q[7] = Math.max(0, L / (3 * CEL) - 1.5); }
  const plano = (l) => { const f = new Float32Array(l.length * POR_TRAMO); l.forEach((q, i) => f.set(q, i * POR_TRAMO)); return f; };
  const cintas = plano(tramos.slice().sort((a, b) => a[4] - b[4])), cortinas = plano(tramos.slice().sort((a, b) => b[1] + b[3] - a[1] - a[3]));

  // Encadena piezas por la continuación más recta para que las luces recorran caminos largos.
  const usada = new Uint8Array(red.length), cadenas = [], orden = red.map((_, i) => i).sort((a, b) => red[b][1] - red[a][1]);
  const rumbo = (p, fin, haciaFuera) => { const n = p.length, a = fin ? [p[n - 4], p[n - 3], p[n - 2], p[n - 1]] : [p[2], p[3], p[0], p[1]], s = haciaFuera ? 1 : -1, L = Math.hypot(a[2] - a[0], a[3] - a[1]) || 1; return [((a[2] - a[0]) / L) * s, ((a[3] - a[1]) / L) * s]; };
  const seguir = (i, fin) => {
    const lista = [];
    for (;;) {
      const p = red[i][2], k = fin ? p.length - 2 : 0, r = rumbo(p, fin, true); let mejor = null, m = 0.45;
      for (const [j, f] of nodos.get(clave(p[k], p[k + 1])).t) { if (usada[j]) continue; const q = rumbo(red[j][2], f, false), c = q[0] * r[0] + q[1] * r[1] - 0.25 * Math.abs(trafico(red[j][1]) - trafico(red[i][1])); if (c > m) { m = c; mejor = [j, f]; } }
      if (!mejor) return lista;
      usada[mejor[0]] = 1; lista.push([mejor[0], mejor[1] === 0]); i = mejor[0]; fin = mejor[1] ? 0 : 1;
    }
  };
  for (const i of orden) {
    if (usada[i]) continue; usada[i] = 1;
    const ade = seguir(i, 1), atr = seguir(i, 0).reverse().map(([j, d]) => [j, !d]), todo = [...atr, [i, true], ...ade], pts = []; let peso = 0, carga = 0, largo = 0;
    for (const [j, derecho] of todo) {
      const p = red[j][2], n = p.length / 2;
      for (let k = 0; k < n; k++) { const q = derecho ? k : n - 1 - k; if (pts.length && k === 0) continue; pts.push(p[2 * q], p[2 * q + 1]); }
      let L = 0; for (let k = 0; k < n - 1; k++) L += Math.hypot(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]);
      largo += L; peso += L * red[j][1]; carga += L * trafico(red[j][1]);
    }
    if (largo > 60) cadenas.push({ pts, largo, peso, t: carga / largo });
  }
  return { cintas, cortinas, cadenas, nodos };
}

const PASO = 14;
function remuestrear(p, paso = PASO) {
  const o = [p[0], p[1]]; let falta = paso;
  for (let i = 0; i < p.length - 2; i += 2) {
    const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], L = Math.hypot(dx, dy); let s = falta;
    while (s <= L) { o.push(p[i] + (dx * s) / L, p[i + 1] + (dy * s) / L); s += paso; } falta = s - L;
  }
  return o;
}
function azar(s) { return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function camiones(cadenas, cuantos) {
  const r = azar(2028), total = cadenas.reduce((s, c) => s + c.peso, 0), puntos = [], luces = []; let resto = 0;
  for (const c of cadenas) {
    const m = remuestrear(c.pts), n = m.length / 2, ini = puntos.length / 2; for (const v of m) puntos.push(v);
    resto += (c.peso / total) * cuantos; const k = Math.floor(resto); resto -= k;
    for (let i = 0; i < k; i++) luces.push([ini, n, (i + r()) / k, (r() < 0.5 ? -1 : 1) * (0.8 + 0.4 * r()), c.t]);
  }
  for (let i = luces.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [luces[i], luces[j]] = [luces[j], luces[i]]; }
  return { puntos, luces: new Float32Array(luces.flat()), n: luces.length };
}

/* ───────────────────────── mapa ───────────────────────── */

export function crearMapa(canvas, datos, { alCuadro } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;

  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const costa = lineas(datos.contorno), borde = linderos(datos.estadosPol, datos.contorno);
  const { cintas, cortinas, cadenas } = prepararRed(datos.red), flota = camiones(cadenas, 1500);
  const contorno = datos.contorno[0];

  // Estado de cada punto de una ruta, por la carretera más cercana
  const cuad = new Map(), CEL = 200, idc = (x, y) => Math.floor(x / CEL) * 8192 + Math.floor(y / CEL);
  for (const [e, , p] of datos.red) { const m = remuestrear(p, 60); for (let i = 0; i < m.length; i += 2) { const k = idc(m[i], m[i + 1]); cuad.has(k) ? cuad.get(k).push(m[i], m[i + 1], e) : cuad.set(k, [m[i], m[i + 1], e]); } }
  const estadoEn = (x, y, previo) => {
    let e = previo, d = 1e9;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = cuad.get(idc(x + i * CEL, y + j * CEL)); if (l) for (let k = 0; k < l.length; k += 3) { const q = Math.hypot(l[k] - x, l[k + 1] - y); if (q < d) { d = q; e = l[k + 2]; } } }
    return e;
  };

  /* estado vivo */
  let W = 1, H = 1, dpr = 1, calidad = 1, visible = true, pausado = false, vivo = true, perdido = false, pide = 0, sucio = true, antes = 0, reloj = 0, pasos = 0;
  let horaVer = 22, horaMeta = 22, subida = quieto.matches ? 1 : 0, viasAl = 1, viasMeta = 1; // viasAl apaga carreteras, luces y cortinas cuando la vista no es la de carga
 
  let modoActual = "corregido", tModo = 1; const riesDe = new Float32Array(33), riesA = new Float32Array(33), ries = new Float32Array(33);
  const llenar = (a, m) => { for (const k in datos.estados) a[+k] = datos.estados[k][m]; }; llenar(riesDe, modoActual); riesA.set(riesDe); ries.set(riesDe);
  let cam = { x: 0, y: -400, ancho: ANCHO_PAIS, giro: 0, cabeceo: 45 }, vuelo = null, intento = { tipo: "nombre", v: "pais", margen: null };
  let inercia = [0, 0], arrastre = null, pinza = null; let guia = null; const dedos = new Map(), ancho1 = () => cam.ancho;
  let trazo = null, foco = 0, revela = 0, rutaAl = 0, firma = "";
  let factor = factorSuave(22, datos.franja), listo = 0, texturas = false;

  /* cámara */
  // Vista: todo lo que hace falta para proyectar, en px de pantalla
  const vista = (c) => { const g = c.giro * RAD, i = c.cabeceo * RAD, f = FOCO * Math.max(W, H); const l = (24 + c.y / 1000) * RAD; return { x: c.x, y: c.y, cx: c.cx || 0, cy: c.cy || 0, sl: Math.sin(l), cl: Math.cos(l), rx: Math.cos(g), ry: -Math.sin(g), fx: Math.sin(g), fy: Math.cos(g), s: Math.sin(i), c: Math.cos(i), f, d: (c.ancho * f) / W }; };
  const pasa = (v, x, y, z) => {
    const dl = (x - v.x) * KX, df = (y - v.y) * KY, sd = Math.sin(df), cp = v.cl * Math.cos(df) - v.sl * sd, a = 2 * Math.sin(dl / 2) ** 2, b = 2 * Math.sin(df / 2) ** 2, al = -b - v.cl * cp * a, h = al * RT + z * (1 + al);
    const dx = cp * Math.sin(dl) * (RT + z), dy = (sd + v.sl * cp * a) * (RT + z), q = dx * v.fx + dy * v.fy, w = v.d + q * v.s - h * v.c; return [W / 2 + v.cx + (v.f * (dx * v.rx + dy * v.ry)) / w, H / 2 + v.cy - (v.f * (q * v.c + h * v.s)) / w, w];
  };
  // Altura de la cortina por unidad de riesgo. Crece menos que el acercamiento para que de cerca no tape el paisaje.
  const kz = (ancho) => { const px = 1.62 * Math.pow((W / ancho) * ESCALA_PAIS, 0.2) * limitar(Math.min(W, H * 1.4) / 1200, 0.74, 1.15); return (px * ancho) / W / 0.74; };
  const vistaViva = () => vista({ ...cam });

  function ajustar(pts, margen, giro, cabeceo, alto = 0) {
    const m = { arriba: 0, derecha: 0, abajo: 0, izquierda: 0, ...margen }, fw = Math.max(60, W - m.izquierda - m.derecha), fh = Math.max(60, H - m.arriba - m.abajo), cx = m.izquierda + fw / 2, cy = m.arriba + fh / 2;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    const c = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, ancho: Math.max(900, (x1 - x0) * 1.5, (y1 - y0) * 1.5), giro, cabeceo, cx: cx - W / 2, cy: cy - H / 2 }; // el eje de la cámara apunta al centro del hueco libre, así el planeta queda detrás del país
    for (let k = 0; k < 24; k++) {
      const v = vista(c), z = alto * kz(c.ancho); let a = 1e9, b = -1e9, e = 1e9, f = -1e9;
      for (let i = 0; i < pts.length; i += 2) for (const zz of alto ? [0, z] : [0]) { const p = pasa(v, pts[i], pts[i + 1], zz); if (p[2] < v.d * 0.1) { a = -W; b = 2 * W; continue; } a = Math.min(a, p[0]); b = Math.max(b, p[0]); e = Math.min(e, p[1]); f = Math.max(f, p[1]); }
      const u = c.ancho / W, dx = ((a + b) / 2 - cx) * u, dy = (-((e + f) / 2 - cy) * u) / Math.max(0.3, v.c);
      c.x = limitar(c.x + (dx * v.rx + dy * v.fx) * 0.9, -20000, 20000); c.y = limitar(c.y + (dx * v.ry + dy * v.fy) * 0.9, -14000, 14000);
      c.ancho = limitar(c.ancho * Math.pow(Math.max((b - a) / fw, (f - e) / fh), 0.85), 900, 90000);
    }
    return c;
  }

  const aire = (m, k) => ({ arriba: (m?.arriba || 0) + H * k, abajo: (m?.abajo || 0) + H * k, izquierda: (m?.izquierda || 0) + W * k, derecha: (m?.derecha || 0) + W * k });
  function resolver(i) {
    const vert = limitar((1.15 - W / H) / 0.55, 0, 1); // 0 en pantalla ancha, 1 en teléfono de pie
    if (i.tipo === "libre" || i.tipo === "guia") return { ...i.v };
    if (i.tipo === "puntos") {
      if (i.giro != null) return ajustar(i.v, i.margen, i.giro, i.cabeceo ?? 48, 34);
      return ajustar(i.v, i.margen, 0, i.cabeceo ?? mezcla(44, 36, vert), 34); // siempre con el norte arriba
    }
    if (i.v === "centro") return ajustar([738, -4297, 5342, -4810, -570, -1500, 4500, -6700], aire(i.margen, 0.05), mezcla(-10, -16, vert), mezcla(52, 46, vert));
    if (i.v === "queretaro") return ajustar([2620, -4570, 1470, -3410, 930, -1850], aire(i.margen, mezcla(0.13, 0.17, vert)), mezcla(24, -26, vert), mezcla(58, 50, vert));
    return ajustar(contorno, aire(i.margen, mezcla(0.045, 0.035, vert)), 0, mezcla(40, 28, vert), 0);
  }
  function volar(meta, ms) {
    if (arrastre) { arrastre = null; canvas.style.cursor = "grab"; } inercia = [0, 0];
    if (quieto.matches || !(ms > 0)) { cam = meta; vuelo = guia = null; sucio = true; despertar(); return; }
    guia = null; const de = { ...cam };
    // Trayectoria de Van Wijk y Nuij: se aleja lo justo cuando el salto es largo
    const RHO = 1.1, dx = meta.x - de.x, dy = meta.y - de.y, w0 = de.ancho, w1 = meta.ancho, D = Math.hypot(dx, dy); let en, S;
    if (D < w0 * 0.02) { S = Math.abs(Math.log(w1 / w0)) / RHO; en = (u) => [u, w0 * Math.pow(w1 / w0, u)]; }
    else {
      const b0 = (w1 * w1 - w0 * w0 + RHO ** 4 * D * D) / (2 * w0 * RHO * RHO * D), b1 = (w1 * w1 - w0 * w0 - RHO ** 4 * D * D) / (2 * w1 * RHO * RHO * D), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1); S = (r1 - r0) / RHO;
      en = (u) => { const s = u * S, c = Math.cosh(r0); return [(w0 / (RHO * RHO * D)) * (c * Math.tanh(RHO * s + r0) - Math.sinh(r0)), (w0 * c) / Math.cosh(RHO * s + r0)]; };
    }
    let dg = ((((meta.giro - de.giro) % 360) + 540) % 360) - 180;
    vuelo = { de, meta, dg, en, t: 0, ms: Math.max(250, ms) }; despertar();
  }

  /* recursos de la GPU */
  let P, B, T;
  function programa(v, f) {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); }
    gl.linkProgram(p); const u = {}; if (gl.getProgramParameter(p, gl.LINK_STATUS)) for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); } else if (!gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    return { p, u };
  }
  function bufer(datosB, forma) { // forma: [componentes, ...], divisor 1 salvo tierra
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), tot = forma.por.reduce((a, b) => a + b, 0); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, datosB, gl.STATIC_DRAW); let o = 0;
    forma.por.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, tot * 4, o * 4); if (forma.inst) gl.vertexAttribDivisor(i, 1); o += n; });
    gl.bindVertexArray(null); return { vao, vbo, n: datosB.length / tot };
  }
  const TRAMO = { por: [4, 4, 4, 2], inst: true }, SUELO = { por: [4] }, LUZ = { por: [4, 1], inst: true };
  const soltar = (b) => { if (b) { gl.deleteVertexArray(b.vao); gl.deleteBuffer(b.vbo); } };
  function textura(p) {
    const n = p.length / 2, h = Math.max(1, Math.ceil(n / 256)), f = new Float32Array(256 * h * 2); f.set(p); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 256, h, 0, gl.RG, gl.FLOAT, f);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t;
  }
  // Suelo. Mientras llegan las fotos del satélite se ve negro, y luego amanecen.
  const CAJA = [-17000, -10500, 17000, 10500], fotos = [null, null, null], fino = gl.getExtension("EXT_texture_filter_anisotropic");
  function liso(c) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...c, 255])); return t; }
  function ponerFoto(img, i, bordes = i === 0 || i === 2) {
    const t = T.suelo[i]; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, bordes ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (fino) gl.texParameterf(gl.TEXTURE_2D, fino.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  }
  function siluetaPais() {
    const c = document.createElement("canvas"), w = (c.width = W < 700 ? 1024 : 2048), h = (c.height = w / 2), x = c.getContext("2d", { willReadFrequently: false }), kx = w / (CAJA[2] - CAJA[0]), ky = h / (CAJA[3] - CAJA[1]);
    x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.beginPath(); for (const r of datos.contorno) { const p = anillo(r); for (let i = 0; i < p.length; i += 2) x[i ? "lineTo" : "moveTo"]((p[i] - CAJA[0]) * kx, (CAJA[3] - p[i + 1]) * ky); x.closePath(); } x.fill();
    T = { suelo: [] }; T.suelo[3] = gl.createTexture(); return ponerFoto(c, 3);
  }
  ["mundo", "tierra", "luces"].forEach((n, i) => {
    fetch(`img/${n}.webp`).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => createImageBitmap(b)).then((img) => { fotos[i] = img; if (!perdido && vivo) { ponerFoto(img, i); texturas = !!(fotos[0] && fotos[1]); sucio = true; despertar(); } }).catch(() => { texturas = !!(fotos[0] || fotos[1]); }); // sin fotos quedan las carreteras sobre negro
  });
  function montar() {
    P = { cielo: programa(CIELO_V, CIELO_F), cinta: programa(CINTA_V, CINTA_F), cort: programa(CORT_V, CORT_F), luces: programa(LUCES_V, LUCES_F) };
    B = { vacio: gl.createVertexArray(), costa: bufer(costa, TRAMO), borde: bufer(borde, TRAMO), cintas: bufer(cintas, TRAMO), cortinas: bufer(cortinas, TRAMO), flota: bufer(flota.luces, LUZ) };
    T = { red: textura(flota.puntos), suelo: [liso([6, 10, 18]), liso([6, 10, 18]), liso([0, 0, 0]), siluetaPais()] }; fotos.forEach((f, i) => f && ponerFoto(f, i)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); if (trazo) subirRuta();
  }

  function trazar(geo) {
    let tot = 0; for (let i = 0; i < geo.length - 2; i += 2) tot += Math.hypot(geo[i + 2] - geo[i], geo[i + 3] - geo[i + 1]);
    const o = []; let s = 0, e = estadoEn(geo[0], geo[1], 15);
    for (let i = 0; i < geo.length - 2; i += 2) {
      const ax = geo[i], ay = geo[i + 1], dx = geo[i + 2] - ax, dy = geo[i + 3] - ay, L = Math.hypot(dx, dy), n = Math.max(1, Math.round(L / 90));
      for (let k = 0; k < n; k++) {
        const a = k / n, b = (k + 1) / n, f = estadoEn(ax + dx * b, ay + dy * b, e); if (L > 0.5) o.push(ax + dx * a, ay + dy * a, ax + dx * b, ay + dy * b, 1, (s + L * a) / tot, (s + L * b) / tot, 0, e, e, f, f, 1, 1); e = f;
      }
      s += L;
    }
    return { tramos: new Float32Array(o), largo: tot };
  }
  function subirRuta() {
    for (const k of ["mayor", "menor"]) if (trazo[k]) trazo[k].b = bufer(trazo[k].tramos, TRAMO);
    trazo.tex = textura(trazo.puntos); trazo.luces = bufer(trazo.flota, LUZ);
  }
  function bajarRuta() { if (!trazo) return; soltar(trazo.mayor.b); soltar(trazo.menor?.b); soltar(trazo.luces); if (trazo.tex) gl.deleteTexture(trazo.tex); trazo = null; }

  /* dibujo */
  let V, uso;
  const N3 = (c) => [c[0] / 255, c[1] / 255, c[2] / 255];
  function usar(q) {
    gl.useProgram(q.p); uso = q.u; const u = uso, f = V.f * dpr;
    if (u.uTam) gl.uniform2f(u.uTam, canvas.width, canvas.height); if (u.uCen) gl.uniform2f(u.uCen, V.cx * dpr, -V.cy * dpr); if (u.uLat) gl.uniform2f(u.uLat, V.sl, V.cl); if (u.uT) gl.uniform2f(u.uT, V.x, V.y); if (u.uR) gl.uniform2f(u.uR, V.rx, V.ry); if (u.uF) gl.uniform2f(u.uF, V.fx, V.fy); if (u.uSC) gl.uniform2f(u.uSC, V.s, V.c); if (u.uD) gl.uniform1f(u.uD, V.d); if (u.uFoco) gl.uniform1f(u.uFoco, f);
    if (u.uRies) { gl.uniform1fv(u.uRies, ries); gl.uniform1f(u.uFactor, factor); }
  }
  const u1 = (n, a) => gl.uniform1f(uso[n], a), u3 = (n, c) => gl.uniform3f(uso[n], c[0], c[1], c[2]), u4 = (n, c, a) => gl.uniform4f(uso[n], c[0], c[1], c[2], a);
  function tramos(b, n = b.n, desde = 0) { gl.bindVertexArray(b.vao); if (n > 0) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
  function cinta(b, { ancho, porTrafico = 0, minimo = 0.55, z = 0, color, al = 1, tinte = 0, halo = 0, hasta = 9, eje = 0, ejeCol }) {
    gl.uniform3f(uso.uAncho, ancho * dpr, porTrafico * dpr, minimo * dpr); u1("uZ", z); u4("uColor", color, al); u1("uTinte", tinte); u1("uHalo", halo); u1("uRevela", hasta); u1("uEje", eje); if (ejeCol) u3("uEjeCol", ejeCol); tramos(b);
  }

  function dibujar() {
    V = vistaViva(); const cerca = Math.max(0.66, Math.pow((W / cam.ancho) * ESCALA_PAIS, 0.52)), k = kz(cam.ancho), lejos = limitar((cam.ancho - 9000) / 14000, 0, 1), orbita = limitar(52000 / cam.ancho, 0.3, 1);
    const bajo = N3(RIESGO_BAJO), alto = N3(RIESGO_ALTO), via = [0.5, 0.52, 0.56], negro = [0.02, 0.025, 0.035], resto = mezcla(1, 0.35, foco);
    gl.viewport(0, 0, canvas.width, canvas.height);

    // El planeta
    const lon = (cam.x / (1000 * Math.cos(24 * RAD)) - 102) * RAD, lat = (24 + cam.y / 1000) * RAD, S = sol(horaVer, lon, lat);
    usar(P.cielo); u3("uSol", S); u1("uLon", lon); u1("uListo", suave(listo)); gl.uniform4f(uso.uCaja, ...CAJA);
    ["uMundo", "uTierra", "uLuces", "uPais"].forEach((n, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, T.suelo[i]); gl.uniform1i(uso[n], 1 + i); }); gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(B.vacio); gl.drawArrays(gl.TRIANGLES, 0, 3);

    usar(P.cinta); u3("uBajo", bajo); u3("uAlto", alto); u1("uKz", k);
    cinta(B.borde, { ancho: 0.5, color: [1, 1, 1], al: mezcla(0.26, 0.15, lejos) * resto * orbita * orbita });
    cinta(B.costa, { ancho: 0.8, color: [1, 1, 1], al: mezcla(0.16, 0.34, lejos) * orbita });
    // Luz que la cortina deja en el suelo
    if (viasAl > 0.003) cinta(B.cintas, { ancho: 2.5 * cerca, porTrafico: 9 * cerca, color: via, tinte: 1, halo: 0.13 * resto * subida * viasAl });
    if (viasAl > 0.003) cinta(B.cintas, { ancho: 0.32 * cerca, porTrafico: 1.35 * cerca, minimo: 0.5, color: via, al: mezcla(0.95, 0.5, foco) * mezcla(1, 0.8, lejos) * orbita * viasAl, tinte: 0.62 * resto, eje: 0.55, ejeCol: negro });

    const fuerza = (a, b, tope) => gl.uniform4f(uso.uFuerza, a, b, tope, 0.72);
    const preparar = (alza) => { usar(P.cort); u3("uBajo", bajo); u3("uAlto", alto); u1("uKz", k * subida); u1("uTope", 90); u1("uAlza", alza); u1("uCaida", 2.1); u1("uGrueso", limitar(1.1 + 0.9 * cerca, 1.6, 6) * dpr); u1("uRevela", 9); u1("uAclara", alza > 1 ? 0 : 0.34 * limitar(cam.ancho / 16000, 0.35, 1)); };
    if (viasAl > 0.003) { preparar(1); fuerza(0.24 * resto * viasAl, 2.1 * resto * viasAl, 0.86); tramos(B.cortinas); }

    const lucesDe = (b, tex, { n, color, al, radio, carril }) => { usar(P.luces); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(uso.uCam, 0); u1("uPasos", pasos); u1("uCarril", carril * dpr); u1("uRadio", radio * dpr); u1("uParte", n); u4("uColor", color, al); u1("uTapa", 0.9); tramos(b); };
    const conLuces = !quieto.matches, lz = N3(FARO);
    if (conLuces && viasAl > 0.003) lucesDe(B.flota, T.red, { n: W < 700 ? 750 : 1500, color: lz, al: 0.95 * mezcla(1, 0.3, foco) * viasAl, radio: limitar(0.56 * Math.pow(cerca, 0.8), 0.55, 2.2), carril: 0.55 * cerca });

    if (trazo && rutaAl > 0.003) {
      const claro = N3(RUTA), ancho = limitar(1.55 * Math.pow(cerca, 0.75), 1.7, 5), r = revela * 1.03;
      const cintasDe = (f) => { usar(P.cinta); u3("uBajo", bajo); u3("uAlto", alto); u1("uKz", k); f(); }, filo = negro, men = ancho * (trazo?.viva ? 0.74 : 0.52), colMen = mezcla3(claro, negro, trazo?.viva ? 0.06 : 0.38);
      cintasDe(() => {
        if (trazo.menor) cinta(trazo.menor.b, { ancho: men + 1.1, color: filo, al: 0.85 * rutaAl, hasta: r });
        cinta(trazo.mayor.b, { ancho: ancho * 5, color: claro, halo: 0.2 * rutaAl, hasta: r }); cinta(trazo.mayor.b, { ancho: ancho + 1.5, color: filo, al: 0.95 * rutaAl, hasta: r });
      });
      preparar(1.35 * mezcla(0.6, 1, rutaAl)); u1("uRevela", r);
      if (trazo.menor) { fuerza(0, 0.55 * rutaAl, 0.7); tramos(trazo.menor.b); }
      fuerza(0, 2.3 * rutaAl, 0.9); tramos(trazo.mayor.b);
      // La cinta va encima de su cortina para que el trazo nunca se pierda
      cintasDe(() => { if (trazo.menor) cinta(trazo.menor.b, { ancho: men, color: colMen, al: rutaAl, hasta: r }); cinta(trazo.mayor.b, { ancho, color: claro, al: rutaAl, hasta: r }); });
      if (conLuces) lucesDe(trazo.luces, trazo.tex, { n: 999, color: mezcla3([1, 1, 1], bajo, 0.25), al: rutaAl * suave(limitar(revela * 2 - 1, 0, 1)), radio: ancho * 1.15, carril: 0 });
    }
    gl.bindVertexArray(null);
  }

  /* reloj */
  function avanzar(dt) {
    const q = quieto.matches, s = dt / 1000; let sigue = !q;
    if (horaVer !== horaMeta) {
      let d = ((((horaMeta - horaVer) % 24) + 36) % 24) - 12; const u = q ? 1 : 1 - Math.exp(-s / 0.24);
      if (Math.abs(d) < 0.004 || u === 1) horaVer = horaMeta; else horaVer = (horaVer + d * u + 24) % 24; sigue = true;
    }
    factor = factorSuave(horaVer, datos.franja); if (texturas && listo < 1) { listo = q ? 1 : Math.min(1, listo + dt / 1400); sigue = true; }
    if (tModo < 1) { tModo = q ? 1 : Math.min(1, tModo + dt / 1100); const u = suaveLargo(tModo); for (let i = 1; i < 33; i++) ries[i] = mezcla(riesDe[i], riesA[i], u); sigue = true; }
    if (viasAl !== viasMeta) { viasAl = q ? viasMeta : limitar(viasAl + (viasMeta > viasAl ? dt : -dt) / 700, 0, 1); sigue = true; }
    if (subida < 1) { reloj += dt; subida = q ? 1 : cuerda(limitar((reloj - 150) / 1500, 0, 1)); sigue = true; }
    if (guia) {
      const u = q ? 1 : 1 - Math.exp(-s / guia.tau), g = guia.c, listo = Math.abs(Math.log(cam.ancho / g.ancho)) < 0.0008 && Math.hypot(cam.x - g.x, cam.y - g.y) < g.ancho * 0.0004 && Math.abs(cam.giro - g.giro) < 0.02 && Math.abs((cam.cy || 0) - (g.cy || 0)) < 0.3;
      cam = listo || u === 1 ? { ...g } : { x: mezcla(cam.x, g.x, u), y: mezcla(cam.y, g.y, u), ancho: cam.ancho * Math.pow(g.ancho / cam.ancho, u), giro: mezcla(cam.giro, g.giro, u), cabeceo: mezcla(cam.cabeceo, g.cabeceo, u), cx: mezcla(cam.cx || 0, g.cx || 0, u), cy: mezcla(cam.cy || 0, g.cy || 0, u) }; if (listo || u === 1) guia = null; sigue = true;
    }
    if (vuelo) {
      const f = vuelo; f.t = Math.min(1, f.t + dt / f.ms); const u = suaveLargo(f.t) * 0.55 + suave(f.t) * 0.45, [av, an] = f.en(u), D = Math.hypot(f.meta.x - f.de.x, f.meta.y - f.de.y) ? av : 1;
      cam = f.t >= 1 ? { ...f.meta } : { x: mezcla(f.de.x, f.meta.x, D), y: mezcla(f.de.y, f.meta.y, D), ancho: an, giro: f.de.giro + f.dg * u, cabeceo: mezcla(f.de.cabeceo, f.meta.cabeceo, u), cx: mezcla(f.de.cx || 0, f.meta.cx || 0, u), cy: mezcla(f.de.cy || 0, f.meta.cy || 0, u) }; if (f.t >= 1) vuelo = null; sigue = true;
    }
    if (!arrastre && Math.hypot(...inercia) > ancho1() * 0.004) { mover(inercia[0] * s, inercia[1] * s); const m = Math.exp(-s / 0.26); inercia = [inercia[0] * m, inercia[1] * m]; sigue = true; } else if (!arrastre) inercia = [0, 0];
    if (!q) pasos += (s * 85 * Math.pow(cam.ancho / ANCHO_PAIS, 0.45)) / PASO;
    if (trazo) {
      const ob = trazo.saliendo ? 0 : 1; if (ob ? foco < 1 || revela < 1 : foco > 0 || rutaAl > 0) {
        const paso = q ? 1 : dt / (ob ? 600 : 380); foco = limitar(foco + (ob ? paso : -paso), 0, 1); rutaAl = limitar(rutaAl + (ob ? paso * 2 : -paso * 1.4), 0, 1); trazo.t = q ? 1 : Math.min(1, trazo.t + dt / 1300); revela = suave(trazo.t); sigue = true;
      } if (!ob && rutaAl <= 0 && foco <= 0) bajarRuta();
    }
    return sigue;
  }
  function avisar() {
    if (!alCuadro) return; const c = { ...cam };
    const f = `${c.x.toFixed(1)}|${c.y.toFixed(1)}|${c.ancho.toFixed(1)}|${c.giro.toFixed(3)}|${c.cabeceo.toFixed(3)}|${horaVer.toFixed(3)}|${tModo.toFixed(3)}|${modoActual}|${W}|${H}|${intento.tipo}`; if (f === firma) return; firma = f;
    alCuadro({ hora: horaVer, factor, libre: intento.tipo === "libre", modo: modoActual, avanceModo: tModo, camara: c, ancho: W, alto: H });
  }
  let lentos = 0, vistos = 0;
  function bucle(t) {
    pide = 0; if (!vivo || perdido) return; const bruto = t - antes, dt = antes ? limitar(bruto, 0, 50) : 16; antes = t;
    if (antes && bruto < 400) { vistos++; if (bruto > 38) lentos++; if (vistos >= 50) { if (lentos > 35 && dpr > 1) { calidad = Math.max(1 / dpr, calidad * 0.8); medir(); } vistos = lentos = 0; } }
    const sigue = avanzar(dt); if (sigue || sucio) { sucio = false; dibujar(); avisar(); }
    if (sigue) despertar(); else antes = 0;
  }
  function despertar() { if (!pide && vivo && !perdido && !pausado && visible && !document.hidden) pide = requestAnimationFrame(bucle); }
  function dormir() { if (pide) cancelAnimationFrame(pide); pide = 0; antes = 0; }

  function medir() {
    const r = canvas.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)), tope = Math.min(w, h) < 700 && w < 900 ? 1.25 : 2, base = Math.min(devicePixelRatio || 1, tope), cambio = w !== W || h !== H;
    W = w; H = h; dpr = Math.max(Math.min(1, base), base * calidad); const a = Math.round(w * dpr), b = Math.round(h * dpr); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; }
    if (cambio) { if (vuelo) vuelo.meta = resolver(intento); else cam = resolver(intento); } sucio = true;
  }

  /* manos: arrastrar mueve el planeta. Pellizcar, doble clic o la rueda lo acercan. Botón derecho, Mayús o dos dedos en círculo lo giran */
  const CERCA = 1500, LEJOS = 150000, dentro = (c) => ({ ...c, x: limitar(c.x, -16500, 16500), y: limitar(c.y, -10500, 9500) });
  function suelo(v, px, py) { // de la pantalla al suelo
    const a = (px - W / 2 - v.cx) / v.f, b = (H / 2 + v.cy - py) / v.f, d = [v.fx * v.s + v.rx * a + v.fx * v.c * b, v.fy * v.s + v.ry * a + v.fy * v.c * b, -v.c + v.s * b], n = Math.hypot(...d); for (let i = 0; i < 3; i++) d[i] /= n;
    const C = [(-v.fx * v.s * v.d) / RT, (-v.fy * v.s * v.d) / RT, (v.c * v.d) / RT], B = C[0] * d[0] + C[1] * d[1] + (C[2] + 1) * d[2], c = C[0] ** 2 + C[1] ** 2 + C[2] ** 2 + 2 * C[2], D = B * B - c; if (D < 0 || B > 0) return null;
    const t = c / (-B + Math.sqrt(D)), x = C[0] + d[0] * t, y = C[1] + d[1] * t, z = C[2] + 1 + d[2] * t; return [v.x + Math.atan2(x, v.cl * z - v.sl * y) / KX, (Math.asin(limitar(v.cl * y + v.sl * z, -1, 1)) / RAD - 24) * 1000];
  }
  function mover(dx, dy) { cam = dentro({ ...cam, x: cam.x + dx, y: cam.y + dy }); vuelo = guia = null; intento = { tipo: "libre", v: { ...cam } }; sucio = true; }
  // Deja el punto p del suelo justo debajo del dedo
  function clavar(c, p, px, py) { for (let i = 0; i < 4; i++) { const q = suelo(vista({ ...c }), px, py); if (!q) break; c = { ...c, x: c.x + p[0] - q[0], y: c.y + p[1] - q[1] }; } return dentro(c); }
  function acercar(k, px = W / 2, py = H / 2, tau = 0.13) {
    const base = guia?.c ?? vuelo?.meta ?? cam, p = suelo(vista(base), px, py), ancho = limitar(base.ancho / k, CERCA, LEJOS); if (Math.abs(ancho - base.ancho) < 0.5) return ancho;
    const c = p ? clavar({ ...base, ancho }, p, px, py) : { ...base, ancho }; intento = { tipo: "libre", v: c }; vuelo = null; inercia = [0, 0]; guia = { c, tau }; sucio = true; despertar(); return ancho;
  }
  const lugar = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const baja = (e) => {
    if (e.button > 0 && e.button !== 2) return; const [x, y] = lugar(e); dedos.set(e.pointerId, [x, y]); try { canvas.setPointerCapture(e.pointerId); } catch {} inercia = [0, 0];
    if (dedos.size === 2) { const [a, b] = [...dedos.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; arrastre = null; pinza = { g: cam.giro, r: Math.atan2(b[1] - a[1], b[0] - a[0]), d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, ancho: cam.ancho, p: suelo(vistaViva(), ...m) }; return; }
    if (dedos.size === 1) { guia = null; arrastre = { id: e.pointerId, p: suelo(vistaViva(), x, y), t: e.timeStamp, gira: e.button === 2 || e.shiftKey, x, y }; vuelo = null; canvas.style.cursor = "grabbing"; } despertar();
  };
  const mueve = (e) => {
    if (!dedos.has(e.pointerId)) return; const [x, y] = lugar(e); dedos.set(e.pointerId, [x, y]);
    if (pinza && dedos.size === 2) { const [a, b] = [...dedos.values()], t = (Math.atan2(b[1] - a[1], b[0] - a[0]) - pinza.r) / RAD, t0 = ((((t % 360) + 540) % 360) - 180), t1 = Math.abs(t0) < 9 ? 0 : t0 - 9 * Math.sign(t0), c = { ...cam, giro: pinza.g - t1, ancho: limitar((pinza.ancho * pinza.d) / (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1), CERCA, LEJOS) }; cam = pinza.p ? clavar(c, pinza.p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) : c; mover(0, 0); despertar(); return; }
    if (!arrastre || e.pointerId !== arrastre.id) return; if (arrastre.gira) { cam = { ...cam, giro: cam.giro + (x - arrastre.x) * 0.3, cabeceo: limitar(cam.cabeceo - (y - arrastre.y) * 0.2, 0, 64) }; arrastre.x = x; arrastre.y = y; mover(0, 0); despertar(); return; } if (!arrastre.p) return; const de = cam, dt = Math.max(1, e.timeStamp - arrastre.t); cam = clavar(cam, arrastre.p, x, y); mover(0, 0); arrastre.t = e.timeStamp;
    inercia = [mezcla(inercia[0], ((cam.x - de.x) * 1000) / dt, 0.4), mezcla(inercia[1], ((cam.y - de.y) * 1000) / dt, 0.4)]; despertar();
  };
  const sube = (e) => { if (!dedos.delete(e.pointerId)) return; if (pinza) { pinza = null; arrastre = null; } if (arrastre && e.pointerId === arrastre.id) { if (quieto.matches || e.timeStamp - arrastre.t > 90) inercia = [0, 0]; arrastre = null; } canvas.style.cursor = "grab"; despertar(); };
  const rueda = (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const [x, y] = lugar(e); acercar(Math.exp(-limitar(e.deltaY * (e.deltaMode ? 24 : 1), -60, 60) * 0.012), x, y, 0.06); }; // pellizco en el panel táctil. La rueda sola la decide la página
  const doble = (e) => { const [x, y] = lugar(e); acercar(e.shiftKey ? 0.5 : 2, x, y); }, dosDedos = (e) => { if (e.touches.length > 1) e.preventDefault(); };
  canvas.style.touchAction = "pan-y"; canvas.style.cursor = "grab";
  const oyentes = [
    [canvas, "pointerdown", baja], [canvas, "pointermove", mueve], [canvas, "pointerup", sube], [canvas, "pointercancel", sube], [canvas, "wheel", rueda, { passive: false }], [canvas, "dblclick", doble], [canvas, "contextmenu", (e) => e.preventDefault()], [canvas, "touchstart", dosDedos, { passive: false }],
    [canvas, "webglcontextlost", (e) => { e.preventDefault(); perdido = true; dormir(); }],
    [canvas, "webglcontextrestored", () => { perdido = false; if (trazo) for (const k of ["mayor", "menor"]) if (trazo[k]) trazo[k].b = null; montar(); sucio = true; despertar(); }],
    [document, "visibilitychange", () => (document.hidden ? dormir() : despertar())],
    [quieto, "change", () => { sucio = true; despertar(); }],
  ];
  for (const [o, n, f, c] of oyentes) o.addEventListener(n, f, c);
  const mirador = new IntersectionObserver((l) => { visible = l[l.length - 1].isIntersecting; visible ? despertar() : dormir(); }), regla = new ResizeObserver(() => { medir(); if (visible && !pausado && !perdido && !document.hidden) { dibujar(); avisar(); sucio = false; } despertar(); });

  montar(); medir(); cam = resolver(intento); mirador.observe(canvas); regla.observe(canvas); despertar();

  const api = {
    hora(h, { suave: s = true } = {}) { horaMeta = ((h % 24) + 24) % 24; if (!s) { horaVer = horaMeta; factor = factorSuave(horaVer, datos.franja); } sucio = true; despertar(); },
    modo(m) { if (m === modoActual || (m !== "corregido" && m !== "oficial")) return; modoActual = m; riesDe.set(ries); llenar(riesA, m); tModo = 0; sucio = true; despertar(); },
    ruta(r) {
      if (!r || !r.geo || r.geo.length < 4) { if (trazo) trazo.saliendo = true; sucio = true; despertar(); return; }
      const seña = `${r.geo}|${r.desvio || ""}|${r.principal || ""}`; if (trazo && !trazo.saliendo && trazo.seña === seña) return;
      bajarRuta(); const des = r.desvio && r.desvio.length >= 4 ? r.desvio : null, porDes = des && r.principal === "desvio", may = porDes ? des : r.geo, men = porDes ? r.geo : des;
      const mayor = trazar(may), puntos = remuestrear(may, Math.max(PASO, mayor.largo / 4000)), n = puntos.length / 2, az = azar(7), cuantos = limitar(Math.round(mayor.largo / 260), 5, 34), f = [];
      for (let i = 0; i < cuantos; i++) f.push(0, n, (i + az() * 0.8) / cuantos, (i % 3 ? 1 : -1) * (0.9 + 0.2 * az()), 0.6);
      trazo = { mayor, menor: men ? trazar(men) : null, puntos, flota: new Float32Array(f), t: 0, saliendo: false, seña, viva: !!r.viva }; revela = 0; rutaAl = 0; if (!perdido) subirRuta(); sucio = true; despertar();
    },
    // Retrato fijo de una ruta en otro lienzo, con el mismo dibujo. Devuelve dónde quedaron los puntos pedidos.
    foto(destino, { geo, desvio = null, hora = 22, puntos = [], margen = { arriba: 46, derecha: 40, abajo: 26, izquierda: 40 } }) {
      if (perdido) return puntos.map(() => [0, 0]); const g = [W, H, dpr, cam, horaVer, factor, subida, listo, canvas.width, canvas.height, foco, revela, rutaAl];
      W = Math.max(1, destino.clientWidth); H = Math.max(1, destino.clientHeight); dpr = Math.min(2, devicePixelRatio || 1); canvas.width = destino.width = Math.round(W * dpr); canvas.height = destino.height = Math.round(H * dpr);
      bajarRuta(); api.ruta({ geo, desvio }); foco = 0.5; revela = rutaAl = 1; trazo.t = 1; horaVer = hora; factor = factorSuave(hora, datos.franja); subida = listo = 1; cam = ajustar([...geo, ...(desvio ?? [])], margen, 0, 42, 20);
      dibujar(); destino.getContext("2d").drawImage(canvas, 0, 0); const v = puntos.map((p) => pasa(vista(cam), p[0], p[1], 0)); bajarRuta();
      [W, H, dpr, cam, horaVer, factor, subida, listo, canvas.width, canvas.height, foco, revela, rutaAl] = g; foco = revela = rutaAl = 0; sucio = true; return v;
    },
    camara(c, { ms = 1600, margen = null } = {}) { intento = typeof c === "string" ? { tipo: "nombre", v: c, margen } : { tipo: "libre", v: { ...cam, ...c } }; volar(resolver(intento), ms); },
    encuadrar(puntos, margen, { ms = 1600, giro = null, cabeceo = null } = {}) { if (!puntos || puntos.length < 2) return; intento = { tipo: "puntos", v: puntos.slice(), margen, giro, cabeceo }; const c = resolver(intento); volar(c, ms); return c; },
    acercar, meta: () => guia?.c ?? vuelo?.meta ?? cam, tacto(dedo) { canvas.style.touchAction = dedo ? "none" : "pan-y"; },
    // La cámara va a donde diga la página, por ejemplo al ritmo de la barra de desplazamiento
    // La cámara que encuadra unos puntos, sin moverse
    calcular(puntos, margen, { giro = null, cabeceo = null } = {}) { return resolver({ tipo: "puntos", v: puntos.slice(), margen, giro, cabeceo }); },
    guiar(c, tau = 0.09) { vuelo = null; inercia = [0, 0]; intento = { tipo: "guia", v: c }; guia = { c, tau }; sucio = true; despertar(); },
    // El planeta completo, con México al frente. radio, x, y en px de pantalla
    planeta({ radio, x, y, ms = 0, lon = 2000, lat = -9000 }) { const f = FOCO * Math.max(W, H), D = RT / Math.sin(Math.atan(radio / f)), c = { x: lon, y: lat, ancho: ((D - RT) * W) / f, giro: 0, cabeceo: 0, cx: x - W / 2, cy: y - H / 2 }; intento = { tipo: "libre", v: c }; volar(c, ms); },
    irA(x, y, ancho = 6500, margen = {}) { const c = dentro({ ...cam, x, y, ancho: Math.min(ancho, cam.ancho), cabeceo: 46, cx: ((margen.izquierda || 0) - (margen.derecha || 0)) / 2, cy: ((margen.arriba || 0) - (margen.abajo || 0)) / 2 }); intento = { tipo: "libre", v: c }; volar(c, 1500); },
    proyectar(x, y, z = 0) { const v = vistaViva(), p = pasa(v, x, y, z), ok = p[2] > v.d * 0.1; return { x: p[0], y: p[1], visible: ok && p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H }; },
    altura(id) { return (ries[+id] || 0) * factor * kz(cam.ancho) * subida; },
    // Carreteras y luces de riesgo, encendidas o apagadas
    vias(si, { suave: s = true } = {}) { viasMeta = si ? 1 : 0; if (!s) viasAl = viasMeta; sucio = true; despertar(); },
    // La proyección de este momento, para dibujar muchos puntos encima sin recalcular la cámara
    proyector() { const v = vistaViva(); return (x, y) => pasa(v, x, y, 0); },
    pausar(si) { pausado = !!si; if (pausado) dormir(); else { sucio = true; despertar(); } },
    cuadro(ms = 16) { avanzar(ms); if (!perdido) { dibujar(); avisar(); } },
    destruir() { vivo = false; dormir(); mirador.disconnect(); regla.disconnect(); for (const [o, n, f] of oyentes) o.removeEventListener(n, f); if (!perdido) { bajarRuta(); for (const k in B) if (B[k].vbo) soltar(B[k]); gl.deleteVertexArray(B.vacio); gl.deleteTexture(T.red); T.suelo.forEach((t) => gl.deleteTexture(t)); for (const k in P) gl.deleteProgram(P[k].p); } },
  };
  return api;
}
