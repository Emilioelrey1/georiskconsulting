// Entiende la pregunta escrita o dictada ("de Puebla a Monterrey a las diez de la noche con dos millones") y calcula la respuesta.
// Funciones puras, sin DOM ni librerías. La misma frase da siempre el mismo resultado.
//
// Cómo se decide lo dudoso
// - Hora sin parte del día: reloj de 24 horas, tal como se dijo. "a las 3" es 3:00, "a las 10" es 10:00, "a las 12" es mediodía.
//   Dos excepciones. Si la frase trae la parte del día en otro lado ("mañana en la noche, a las 10"), se usa.
//   Si dice "hoy" y esa hora ya pasó pero la de la tarde no ("hoy a las 8", dicho a las 14:00), es la de la tarde.
// - Hora de llegada ("que llegue a las 8"): no se toma, porque la hora del modelo es la de salida.
// - Una ciudad sola: llena el dato que falte en `previo`. Si no falta nada cambia el destino. Sin `previo` es el origen.
// - Varias ciudades: se toman origen y destino final. Lo que va tras "por", "vía" o "parada en" se ignora.
// - Origen igual a destino: se devuelve el origen y falta el destino.
// - Dólares, toneladas, cajas y el precio del flete no son valor de la carga en pesos y se saltan.

const lista = (s) => new Set(s.split(" "));
const norma = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ---------- palabras ----------
const UNI = new Map("cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve".split(" ").map((p, i) => [p, i]));
UNI.set("uno", 1).set("una", 1).set("veintiun", 21).set("veintiuna", 21);
const DEC = new Map("treinta cuarenta cincuenta sesenta setenta ochenta noventa".split(" ").map((p, i) => [p, 30 + 10 * i]));
const CEN = new Map("cien doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos".split(" ").map((p, i) => [p, 100 + 100 * i]));
CEN.set("ciento", 100);
const MILLONES = lista("millon millones mdp mill mills mm m"), MILES = lista("mil miles k");
const PESOS = lista("pesos peso mxn mn varos"), DOLARES = lista("dolares dolar usd dlls dls dlrs mdd");
const UNIDADES = lista("toneladas tonelada ton tons kilos kilo kg kgs km kms kilometros litros cajas piezas pzas tarimas pallets pies metros minutos dias semanas meses anos camiones trailers unidades custodios operadores choferes cargas viajes rutas opciones ciudades");
const HORAS = lista("hora horas hrs hr h");
const MESES = lista("enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre");
const DIAS = new Map([["lunes", "lunes"], ["martes", "martes"], ["miercoles", "miércoles"], ["jueves", "jueves"], ["viernes", "viernes"], ["sabado", "sábado"], ["domingo", "domingo"], ["hoy", "hoy"]]);
// Hora que representa a cada parte del día cuando no se dice número
const PARTES = new Map([["madrugada", 3], ["manana", 9], ["dia", 12], ["mediodia", 12], ["tarde", 15], ["noche", 22], ["medianoche", 0], ["amanecer", 6], ["temprano", 6], ["atardecer", 18], ["anochecer", 19]]);

const SALE = lista("salgo sale salen salir salida saliendo salimos salga salgan parto partir partiendo arranco arranca arrancar origen");
const LLEGA = lista("llego llega llegan llegar llegue lleguen llegando llegada entrego entrega entregan entregar entregue entregamos descargo descarga descargar descargamos tardo tarda dura");
const CARGA_EN = lista("cargo carga cargar cargamos recojo recoge recoger recolecto recoleccion estoy estamos esta inicio inicia empiezo empieza");
const PARADA = lista("parada paradas escala escalas parar paro para parando alto descanso descansa descansar duerme dormir pernocta");
const CORRIGE = lista("no perdon digo mejor corrijo sino bien");
const OTRO_COSTO = lista("casetas caseta diesel deducible"), FLETE = lista("flete fletes cobro cobran pago pagan");
const A_DONDE = lista("a al hacia hasta para pa pal destino rumbo"), DE_DONDE = lista("de del desde origen");
const ARTICULO = lista("la el los las mi su tu nuestra nuestro");
const LUGAR = lista("puerto ciudad cd zona centro area region terminal bodega cedis planta almacen");
const PREFIJO = lista("san santa santo villa puerto ciudad valle nuevo nueva rio lago cabo playa playas");

// Palabras comunes: nunca son un lugar desconocido ni una ciudad mal escrita
const COMUNES = lista("a al hacia hasta para pa pal de del desde origen destino rumbo la el los las lo le les me nos se mi su sus tu un una unos unas uno y e o u ni que quien cual cuales como cuando cuanto cuanta cuantos donde si no ya es son era fue ser esta este esto estos estas ese esa eso esos aqui ahi alla aca en con sin por via entre sobre tras segun muy mas menos mucho poco otro otra otros todo toda todos todas nada algo alguien cada mismo misma solo tambien tampoco pero porque pues entonces luego despues antes ahora ahorita hoy ayer siempre nunca tarde temprano noche dia madrugada mediodia medianoche media medio cuarto punto horas hora hola buenas buenos buen dias tardes noches gracias favor ok okey vale va bien mal mejor peor igual ayuda oye este bueno ver voy vas vamos van ir venir viene vengo viaje viajes viajo mando manda mandamos mande envio envia envios llevo lleva llevamos traigo trae quiero quisiera quiere queremos necesito necesita necesitamos puedo puede tengo tiene tenemos hay dime dame dice saber conviene cuesta cuestan costo costos precio vale valor valora valuada carga cargas cargado cargada cargamento mercancia producto productos flete fletes camion camiones trailer trailers tractocamion torton unidad unidades caja cajas contenedor chofer choferes operador operadores custodia custodio seguro segura seguridad seguros robo robos roban roben asalto asaltos riesgo riesgos riesgosa riesgoso peligro peligrosa peligroso probabilidad ruta rutas camino caminos carretera carreteras autopista caseta casetas libre cuota desvio tramo trayecto salida llegada regreso regresa regresando vuelta reves contrario inversa viceversa retorno ida redondo pasando paso pasar parada escala urgente rapido rapida lento norte sur este oeste frontera cliente clientes tienda centro almacen bodega cedis planta empresa oficina casa pueblo medida medico medicos manzanilla mexicano mexicana pesos peso mil millon millones mdp dolares toneladas perdon digo corrijo sino diario veces vez lugar mitad tiempo tierra proximo proxima siguiente fin semana lunes martes miercoles jueves viernes sabado domingo electronica electronicos alimentos abarrotes medicinas medicamentos autopartes acero prisa emergencia urgencia volada cambia cambiar quita cerveza refrescos ropa calzado llantas maiz script alert prueba test");
const numeroO = (x, y) => (typeof x === "number" && Number.isFinite(x) ? x : y);
const infinitivo = (p) => p.length > 3 && /(ar|er|ir)(lo|la|los|las|le|les|me|nos|se)?$/.test(p);

// ---------- lugares ----------
// Cómo le dicen a cada ciudad | y el estado que a veces se dice después ("Monterrey, Nuevo León")
const APODOS = {
  "Ciudad de México": ["cdmx,c d m x,df,d f,distrito federal,mexico,mejico,mex,mexico df,mexico d f,cd de mexico,cd mexico,ciudad mexico,valle de mexico", "mexico"],
  "Querétaro": ["qro,santiago de queretaro,keretaro", "queretaro,qro"],
  "Puebla": ["pue,puebla de zaragoza,puebla de los angeles", "puebla,pue"],
  "Monterrey": ["mty,mtry,monte rey", "nuevo leon,nl,n l"],
  "Guadalajara": ["gdl", "jalisco,jal"],
  "San Luis Potosí": ["slp,s l p,san luis,sn luis,sn luis potosi,potosi", "san luis potosi,slp,s l p"],
  "León": ["leon de los aldama,leon de los aldamas", "guanajuato,gto"],
  "Veracruz": ["puerto de veracruz", "veracruz,ver"],
  "Toluca": ["toluca de lerdo", "estado de mexico,edomex,edo mex,edo de mexico"],
  "Pachuca": ["pachuca de soto", "hidalgo,hgo"],
  "Nuevo Laredo": ["laredo,nvo laredo,n laredo,nld", "tamaulipas,tamps"],
  "Manzanillo": ["zlo", "colima,col"],
  "Tlalnepantla": ["tlalnepantla de baz,atizapan,atizapan de zaragoza,naucalpan,naucalpan de juarez,cuautitlan,cuautitlan izcalli,izcalli,tultitlan,lecheria,tepotzotlan", "estado de mexico,edomex"],
  "Ecatepec": ["ecatepec de morelos,coacalco,tecamac", "estado de mexico,edomex"],
  "Lázaro Cárdenas": ["lazaro,lzc,puerto lazaro cardenas", "michoacan,mich"],
  "Ciudad Juárez": ["juarez,cd juarez,juaritos", "chihuahua,chih"],
  "Tijuana": ["tj,tij,tihuana", "baja california,bc,b c"],
  "Mérida": ["mid", "yucatan,yuc"],
  "Saltillo": ["", "coahuila,coah"],
  "Aguascalientes": ["ags,aguas calientes", "aguascalientes,ags"],
  "Morelia": ["", "michoacan,mich"],
  "Torreón": ["trc", "coahuila,coah"],
  "Culiacán": ["cln", "sinaloa"],
  "Villahermosa": ["villa hermosa,vhsa", "tabasco,tab"],
  "Reynosa": ["reinosa", "tamaulipas,tamps"],
  "Hermosillo": ["hmo", "sonora"],
};
// Lugares que existen y la página no cubre, por estado. Sirven para decirlo por su nombre y para no confundir "Benito Juárez" con Juárez.
const OTROS = {
  "Aguascalientes": "Jesús María", "Baja California": "Mexicali,Ensenada,Tecate,Rosarito", "Baja California Sur": "La Paz,Los Cabos,Cabo San Lucas,San José del Cabo",
  "Campeche": "Ciudad del Carmen", "Chiapas": "Tuxtla Gutiérrez,Tuxtla,Tapachula,San Cristóbal", "Chihuahua": "Parral,Delicias,Cuauhtémoc,Nuevo Casas Grandes",
  "Coahuila": "Monclova,Piedras Negras,Ciudad Acuña,Ramos Arizpe", "Colima": "Tecomán", "Durango": "Gómez Palacio,Ciudad Lerdo", "Estado de México": "Huehuetoca,Texcoco,Chalco,Atlacomulco,Lerma",
  "Guanajuato": "Celaya,Irapuato,Salamanca,Silao,San Miguel de Allende,San Luis de la Paz", "Guerrero": "Acapulco,Chilpancingo,Iguala,Zihuatanejo", "Hidalgo": "Tula,Tulancingo,Tepeji,Tizayuca",
  "Jalisco": "Zapopan,Tlaquepaque,Tlajomulco,El Salto,Lagos de Moreno,Tepatitlán,Ciudad Guzmán,Puerto Vallarta,Vallarta", "Michoacán": "Uruapan,Zamora,La Piedad,Apatzingán,Pátzcuaro", "Morelos": "Cuernavaca,Cuautla,Jiutepec",
  "Nayarit": "Tepic", "Nuevo León": "Juárez Nuevo León,Apodaca,Guadalupe,Santa Catarina,San Nicolás,Linares,Escobedo", "Oaxaca": "Oaxaca de Juárez,Salina Cruz,Tuxtepec,Juchitán", "Puebla": "Tehuacán,Texmelucan,San Martín Texmelucan,Atlixco,Teziutlán",
  "Querétaro": "San Juan del Río,El Marqués", "Quintana Roo": "Cancún,Benito Juárez,Puerto Juárez,Chetumal,Playa del Carmen,Tulum,Cozumel", "San Luis Potosí": "Matehuala,Ciudad Valles", "Sinaloa": "Mazatlán,Los Mochis,Guasave",
  "Sonora": "Nogales,Guaymas,Ciudad Obregón,Obregón,Navojoa,San Luis Río Colorado,Agua Prieta", "Tabasco": "Cárdenas,Paraíso", "Tamaulipas": "Tampico,Matamoros,Altamira,Ciudad Victoria,Ciudad Madero", "Tlaxcala": "Apizaco,Huamantla",
  "Veracruz": "Xalapa,Jalapa,Córdoba,Orizaba,Coatzacoalcos,Minatitlán,Poza Rica,Tuxpan,Boca del Río,Martínez de la Torre", "Yucatán": "Progreso,Valladolid", "Zacatecas": "Fresnillo",
  "": "Laredo Texas,El Paso Texas,Nuevo México,Texas,Houston,Dallas,San Antonio,McAllen,Los Ángeles,San Diego,Guatemala,Estados Unidos",
};
const partes = (s) => norma(s).split(" "), nombres = (s) => s.split(",").filter(Boolean);
const AJENOS = Object.entries(OTROS).flatMap(([edo, cs]) => [
  ...nombres(cs).map((n) => ({ p: partes(n), c: null, n, edos: edo ? [partes(edo)] : [] })),
  ...(edo && !(edo in APODOS) ? [{ p: partes(edo), c: null, n: edo, edos: [] }] : []),
]).concat(["edomex", "edo mex", "edo de mexico"].map((a) => ({ p: a.split(" "), c: null, n: "Estado de México", edos: [] })));

// Con la lista completa del país, cada lugar trae su estado y se dice también con su nombre corto ("Tepeji" por Tepeji del Río de Ocampo)
const ABREVIA = { 1: "ags", 2: "bc,b c,baja california norte", 3: "bcs,b c s", 4: "camp", 5: "coah", 6: "col", 7: "chis", 8: "chih", 9: "cdmx,df,d f,distrito federal", 10: "dgo", 11: "gto", 12: "gro", 13: "hgo", 14: "jal", 15: "edomex,edo mex,edo de mexico,edo de mex", 16: "mich", 17: "mor", 18: "nay", 19: "nl,n l", 20: "oax", 21: "pue", 22: "qro", 23: "q roo,qroo", 24: "slp,s l p", 25: "sin", 26: "son", 27: "tab", 28: "tamps,tam", 29: "tlax", 30: "ver", 31: "yuc", 32: "zac" };
const MAS = { "Cuautitlán Izcalli": "izcalli", "Xalapa": "jalapa", "Tepotzotlán": "tepozotlan", "Ciudad Obregón": "obregon", "Ciudad Victoria": "victoria", "Coatzacoalcos": "coatza", "Oaxaca de Juárez": "oaxaca", "Tuxtla Gutiérrez": "tuxtla", "Playa del Carmen": "playa", "Puerto Vallarta": "vallarta", "Ciudad del Carmen": "carmen,isla del carmen", "Los Mochis": "topolobampo,mochis", "Paraíso": "dos bocas", "Tapachula": "puerto chiapas", "Cancún": "aeropuerto de cancun" };
const VOCABLO = (p) => [COMUNES, UNIDADES, SALE, LLEGA, CARGA_EN, PARADA, CORRIGE, OTRO_COSTO, FLETE, LUGAR, MESES, HORAS, PESOS, DOLARES].some((L) => L.has(p)) || PARTES.has(p) || DIAS.has(p) || UNI.has(p) || DEC.has(p) || CEN.has(p);
const INDICES = new WeakMap();
// Lista de búsqueda, de nombres largos a cortos: "Nuevo Laredo" se prueba antes que "Laredo". g = qué tan probable es que hablen de ese lugar
function indice(ciudades) {
  if (INDICES.has(ciudades)) return INDICES.get(ciudades);
  const todas = ciudades.length > 100, dicho = new Map();
  if (todas) for (const { n, alias = [] } of ciudades) for (const a of [n, ...alias]) { const k = norma(a); dicho.set(k, (dicho.get(k) ?? 0) + 1); }
  const propias = ciudades.flatMap(({ n, e, estado, hab = 1, alias = [] }, c) => {
    const vieja = Object.hasOwn(APODOS, n) && (!todas || c < 26), [ap, edos] = vieja ? APODOS[n] : ["", ""], L = new Map(), pon = (a, g) => { const k = norma(a).replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim(); if (k && !(L.get(k) >= g)) L.set(k, g); };
    pon(n, 1); for (const a of nombres(ap)) if (!todas || !dicho.has(a)) pon(a, 1); if (todas) for (const a of nombres(MAS[n] ?? "")) pon(a, .9); for (const a of alias) pon(a, .7);
    if (todas) for (const a of [...L.keys()]) { const w = a.split(" "), k = w.findIndex((x, i) => i && (x === "de" || x === "del")); if (k > 0 && !(k === 1 && (w[0].length < 4 || PREFIJO.has(w[0]) || LUGAR.has(w[0])))) pon(w.slice(0, k).join(" "), .6); if (w.length > 1 && (w[0] === "ciudad" || w[0] === "heroica")) pon(w.slice(w[1] === "de" && w.length > 2 ? 2 : 1).join(" "), .8); }
    const E = todas ? [estado, ...nombres(ABREVIA[e] ?? "")].map(partes) : nombres(edos).map(partes), peso = (todas && c < 26 ? 1e6 : 1) * Math.max(1, hab);
    const suyo = norma(n); return [...L].map(([a, g]) => ({ p: a.split(" "), c, n, propio: a === suyo, edos: E, g: g * peso, vieja: c < 26, hab }));
  });
  const ajenos = todas ? AJENOS.filter((x) => !x.edos.length && !dicho.has(x.p.join(" ")) && !propias.some((y) => y.p.join(" ") === x.p.join(" "))) : AJENOS;
  const L = [...propias, ...ajenos].sort((a, b) => b.p.length - a.p.length || (b.g ?? 0) - (a.g ?? 0)); INDICES.set(ciudades, L); return L;
}

// Letras de diferencia entre dos palabras (cambiar, quitar, poner o voltear dos seguidas)
function distancia(a, b) {
  let ante = [], prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++) {
      fila[j] = Math.min(prev[j] + 1, fila[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) fila[j] = Math.min(fila[j], ante[j - 2] + 1);
    }
    ante = prev; prev = fila;
  }
  return prev[b.length];
}
// "monterey" es Monterrey. Solo palabras largas, con la misma inicial y que no sean de uso común.
const parecida = (x, y) => x === y || (y.length >= 6 && x.length >= 5 && x.length < 20 && x[0] === y[0] && !COMUNES.has(x) && distancia(x, y) <= (y.length >= 9 ? 2 : 1));

// ---------- texto a piezas ----------
// Pieza: o = como se escribió, t = sin acentos y en minúsculas, c = cifras, p = lleva signo de pesos, u = ya se usó
function piezas(texto) {
  const s = String(texto ?? "").slice(0, 500), T = [];
  for (const m of s.matchAll(/\p{L}[\p{L}\p{M}]*|\d{1,2}:\d{2}(?!\d)|\d+(?:[.,'’´]\d+)*/gu)) {
    const o = m[0], num = o[0] >= "0" && o[0] <= "9", antes = s.slice(0, m.index).trimEnd();
    const pega = num && T.length && /^a?las$/.test(T.at(-1).t) ? /^(\d{1,2}),(.+)$/.exec(o) : null;      // "a las 5,500 mil"
    for (const q of pega ? pega.slice(1) : [o]) T.push({ o: q, t: num ? q : norma(q), c: num ? q : null, p: num && antes.endsWith("$"), u: false });
  }
  return T;
}

// "1,500,000", "1'500,000", "3.5", "3,5" y "1.500.000" a número
function cifra(c) {
  c = c.replace(/['’´]/g, ",");
  const comas = c.split(",").length - 1, puntos = c.split(".").length - 1;
  if (puntos > 1) return Number(c.replaceAll(".", "").replace(",", "."));
  if (comas === 1 && !puntos && c.length - c.indexOf(",") !== 4) return Number(c.replace(",", "."));
  return Number(c.replaceAll(",", ""));
}

// Hora de 12 a hora de 24 según la parte del día
function conParte(h, p) {
  if (h > 12 || h === 0) return h % 24;
  if (p === "am" || p === "madrugada") return h % 12;
  if (p === "pm" || p === "tarde" || p === "atardecer" || p === "anochecer") return (h % 12) + 12;
  if (p === "noche" || p === "medianoche") return h === 12 ? 0 : h < 5 ? h : h + 12;
  if (p === "dia" || p === "mediodia") return h < 7 ? h + 12 : h;
  return h;                                                       // de la mañana
}

export function entender(texto, ciudades, { ahora = new Date(), previo = null } = {}) {
  const T = piezas(texto), IND = indice(ciudades);
  const w = (i) => T[i]?.t ?? "";                                  // palabra en i
  const t = (i) => (T[i] && !T[i].u ? T[i].t : "");                // palabra en i si nadie la ha usado
  const usar = (a, b) => { for (let i = a; i < b; i++) T[i].u = true; };
  const corrige = (a, b) => { for (let i = a; i < b; i++) if (CORRIGE.has(w(i)) && w(i + 1) !== "que") return true; return false; };
  const elegir = (L) => L.reduce((r, x) => (r && !corrige(r.i, x.i) ? r : x), null);      // la primera, o la última si se corrigió
  const reloj0 = new Date(ahora), ya = reloj0.getHours() + reloj0.getMinutes() / 60;

  // ----- números y dinero -----
  function numero(i) {
    if (!T[i] || T[i].u) return null;
    if (T[i].c) return T[i].c.includes(":") ? null : { v: cifra(T[i].c), f: i + 1, c: T[i].c };
    let k = i, v = 0;
    if (CEN.has(t(k))) v = CEN.get(t(k++));
    if (DEC.has(t(k))) { v += DEC.get(t(k++)); const u = UNI.get(t(k + 1)); if (t(k) === "y" && u > 0 && u < 10) { v += u; k += 2; } }
    else if (UNI.has(t(k))) v += UNI.get(t(k++));
    return k > i ? { v, f: k } : null;
  }
  const esHora = (k) => HORAS.has(t(k)) || /^[ap]m$/.test(t(k)) || (/^[ap]$/.test(t(k)) && t(k + 1) === "m") || (t(k) === "de" && t(k + 1) === "la");
  // Cantidad que empieza en i. v es null cuando son dólares, kilos o cajas: se salta para que nadie más la lea.
  function monto(i) {
    let n = numero(i), v, f, claro = true;
    const q = t(i) === "cuarto" ? [1, i + 1] : n?.v === 3 && t(n.f) === "cuartos" ? [3, n.f + 1] : null;
    if (t(i) === "medio" && t(i + 1) === "millon") { v = 5e5; f = i + 2; }
    else if (q && t(q[1]) === "de" && t(q[1] + 1) === "millon") { v = q[0] * 25e4; f = q[1] + 2; }
    else {
      if (!n && (t(i) === "mil" || t(i) === "millon")) n = { v: 1, f: i };
      if (!n) return null;
      ({ v, f } = n);
      if (t(f) === "y" && t(f + 1) === "medio" && MILLONES.has(t(f + 2))) { v += .5; f += 2; }        // dos y medio millones
      if (!n.c && v > 1 && t(f) === "millon") return null;                                            // "a las diez treinta, millón y medio"
      const resto = (k) => {
        const r = numero(k); if (!r || r.v >= 1000) return null;
        return !r.c && r.f > k + 1 && esHora(r.f) && CEN.has(t(k)) ? { v: CEN.get(t(k)), f: k + 1 } : r;       // "dos millones trescientos, diez de la noche"
      };
      const suelto = (r) => r && r.v >= 100 && !MILES.has(t(r.f)) && !MILLONES.has(t(r.f)) && !UNIDADES.has(t(r.f)) && !esHora(r.f);
      if (MILLONES.has(t(f)) && !(t(f) === "m" && t(f + 1) === "n")) {
        v *= 1e6; f++;
        const r = resto(t(f) === "y" ? f + 1 : f);
        if (t(f) === "y" && t(f + 1) === "medio") { v += 5e5; f += 2; }                               // millón y medio
        else if (r && MILES.has(t(r.f))) { v += r.v * 1e3; f = r.f + 1; }                             // dos millones trescientos mil
        else if (suelto(r)) { v += r.v * 1e3; f = r.f; }                                              // dos millones trescientos
      } else if (MILES.has(t(f))) {
        v *= 1e3; f++;
        const r = resto(f);
        if (MILLONES.has(t(f))) { v *= 1e6; f++; }
        else if (r && MILLONES.has(t(r.f))) { v = (v + r.v) * 1e6; f = r.f + 1; }                       // mil quinientos millones
        else if (suelto(r)) { v += r.v; f = r.f; }
        claro = !(t(i) === "mil" && v === 1000);                                                      // "mil" solo, nada más si dice pesos
      } else if (n.c) {
        let k = f, g = n.c; while (g.length < 12 && /^\d{3}$/.test(T[k]?.c ?? "") && !T[k].u) g += T[k++].c;     // 1 500 000
        if (k > f && n.c.length < 4 && g.endsWith("000")) { v = Number(g); f = k; }
        else if (/^\d{1,3}\.\d{3}$/.test(n.c)) v *= 1e3;                                              // 500.000
        claro = v >= 1e4 && v < 1e9;                                                                  // sin unidad, solo cifras de dinero
      } else claro = false;
      if (T[i].p) claro = true;
    }
    const g = t(f) === "de" ? f + 1 : f;
    if (DOLARES.has(t(g)) || UNIDADES.has(t(g))) return { v: null, f: g + 1 };
    if (PESOS.has(t(g))) { claro = true; f = g + 1; } else if (t(f) === "m" && t(f + 1) === "n") { claro = true; f += 2; }
    return claro && v < 1e12 ? { v: Math.round(v), f } : null;
  }

  // ----- horas -----
  // Parte del día pegada a la hora: "pm", "p. m.", "de la noche", "del mediodía"
  function parteTras(k, trasLas, cifras) {
    if (/^[ap]m$/.test(t(k))) return { p: t(k), f: k + 1 };
    if (/^[ap]$/.test(t(k)) && t(k + 1) === "m") return { p: t(k) + "m", f: k + 2 };
    let j = k; const une = t(j) === "de" || t(j) === "del" || (trasLas && (t(j) === "en" || t(j) === "por")); if (une) j++;
    const la = t(j) === "la"; if (la) j++;
    const doble = t(j) === "medio" && t(j + 1) === "dia" ? "mediodia" : t(j) === "media" && t(j + 1) === "noche" ? "medianoche" : null;
    if (doble) return { p: doble, f: j + 2 };
    if (!PARTES.has(t(j)) || (t(j) === "manana" && !la) || !(une || trasLas || cifras) || t(j) === "temprano") return null;
    return { p: t(j), f: j + 1 };
  }
  // Hora de reloj que empieza en i, con sus minutos y su parte del día
  function hora(i, trasLas) {
    const x = T[i]; if (!x || x.u) return null;
    let h, m = null, f = i + 1;
    if (x.c) {
      const r = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(x.c) ?? /^(\d{1,2})(\d{2})$/.exec(x.c); if (!r) return null;
      h = Number(r[1]); if (r[2]) m = Number(r[2]);
    } else if (UNI.has(x.t)) h = UNI.get(x.t); else return null;
    if (h > 24 || m > 59) return null;
    if (m === null) {
      const s = w(i - 1) === "entre" ? "" : t(f), k = s === "y" || s === "con" || s === "menos" ? f + 1 : f, n = numero(k);
      const fija = k > f && t(k) === "media" ? 30 : k > f && t(k) === "cuarto" && t(k + 2) !== "millon" ? 15 : null;
      const sirve = n && Number.isInteger(n.v) && n.v < 60 && !monto(k) && (k > f || (trasLas && (n.c ? n.c.length === 2 : n.v > 4)))
        && (s !== "con" || !T[n.f] || t(n.f) === "minutos" || parteTras(n.f, true, true));
      if (fija !== null || sirve) { m = (s === "menos" ? -1 : 1) * (fija ?? n.v); f = fija !== null ? k + 1 : n.f; }
    }
    if (t(f) === "minutos") f++;
    if (t(f) === "en" && t(f + 1) === "punto") f += 2;
    const dura = HORAS.has(t(f)) ? t(f++) : null, pt = parteTras(f, trasLas, !!x.c);
    return { i, h, m: m ?? 0, p: pt?.p ?? null, f: pt?.f ?? f, dura };
  }
  // ¿El verbo que manda sobre i es de llegada?
  const llegada = (i) => { for (let k = i - 1; k >= 0; k--) { if (LLEGA.has(w(k))) return true; if (SALE.has(w(k))) return false; } return false; };

  let dia = null, horaFija = null; const horas = [], montos = [];
  for (let i = 0; i < T.length; i++) {                              // 25 de diciembre
    const n = numero(i);
    if (n && n.v >= 1 && n.v <= 31 && t(n.f) === "de" && MESES.has(t(n.f + 1))) { dia = `${n.v} de ${t(n.f + 1)}`; usar(i, n.f + 2); }
  }
  for (let i = 0; i < T.length; i++) {                              // en dos horas, una hora antes
    const media = t(i) === "media", n = media ? { v: .5, f: i + 1 } : numero(i); if (!n) continue;
    const enH = t(n.f) === "hora" || t(n.f) === "horas", enM = t(n.f) === "minutos"; if (!enH && !enM) continue;
    const d = n.v / (enM ? 60 : 1), k = n.f + 1, mas = t(k) === "mas";
    const signo = t(k) === "antes" || (mas && t(k + 1) === "temprano") ? -1 : t(k) === "despues" || (mas && t(k + 1) === "tarde") ? 1 : 0;
    if (signo) { if (previo) horaFija = numeroO(previo.hora, 22) + signo * d; usar(i, k + (mas ? 2 : 1)); }
    else if (w(i - 1) === "en" || (w(i - 1) === "de" && w(i - 2) === "dentro")) { if (!llegada(i)) { horaFija = ya + d; dia ??= horaFija >= 24 ? "mañana" : "hoy"; } usar(i, k); }
  }
  for (let i = 0; i < T.length; i++) {                              // a las diez, a la una, cuarto para las ocho
    const las = t(i) === "las" || t(i) === "alas"; if (!las && t(i) !== "la") continue;
    const r = hora(i + 1, true); if (!r || (!las && r.h !== 1) || (!r.p && UNIDADES.has(t(r.f)))) continue;
    let a = i;
    if (t(i - 1) === "para") { const n = t(i - 2) === "cuarto" ? 15 : numero(i - 2)?.f === i - 1 ? numero(i - 2).v : 0; if (n > 0 && n <= 30) { r.m -= n; a = i - 2; } }
    usar(a, r.f); if (!llegada(i)) horas.push(r);
  }
  for (let i = 0; i < T.length; i++) {                              // dinero
    const m = monto(i); if (!m) continue;
    const antes = [w(i - 1), w(i - 2), w(i - 3)];
    usar(i, m.f); if (m.v !== null && !antes.some((p) => OTRO_COSTO.has(p))) montos.push({ i, v: m.v, flete: antes.some((p) => FLETE.has(p)) });
    i = m.f - 1;
  }
  for (let i = 0; i < T.length; i++) {                              // 22:30, 4am, diez de la noche, 22 hrs
    const r = hora(i, false); if (!r) continue;
    const duracion = lista("de en por son unas hace dura tarda toma casi mas").has(w(i - 1)) || (t(r.f) === "de" && lista("camino viaje manejo trayecto ruta carretera").has(t(r.f + 1)));
    const reloj = r.dura && !duracion && (!r.dura.startsWith("hora") || r.h > 12 || r.h === 0);
    if (!(r.p || T[i].c?.includes(":") || reloj || (lista("tipo hora salida").has(w(i - 1)) && !UNIDADES.has(t(r.f))))) continue;
    usar(i, r.f); if (!llegada(i)) horas.push(r); i = r.f - 1;
  }
  let suelta = null;                                                // parte del día sin número
  for (let i = 0; i < T.length; i++) {
    const p = t(i), a = w(i - 1);
    const doble = p === "medio" && t(i + 1) === "dia" ? "mediodia" : p === "media" && t(i + 1) === "noche" ? "medianoche" : null;
    if (doble) { suelta ??= doble; usar(i, i + 2); continue; }
    if (p === "pasado" && t(i + 1) === "manana") { dia = "pasado mañana"; usar(i, i + 2); continue; }
    if (p === "manana" && a !== "la") { dia ??= "mañana"; usar(i, i + 1); continue; }
    if (DIAS.has(p) && a !== "santo") { dia ??= DIAS.get(p); usar(i, i + 1); continue; }
    if (p === "fin" && t(i + 1) === "de" && t(i + 2) === "semana") { dia ??= "fin de semana"; usar(i, i + 3); continue; }
    if (!PARTES.has(p) || (p === "dia" && a !== "de") || (p === "tarde" && !lista("la esta de en media").has(a)) || (p === "temprano" && a === "mas") || a === "buena") continue;
    if (a === "esta") dia ??= "hoy";
    suelta ??= p; usar(i, i + 1);
  }
  const elegida = elegir(horas.sort((a, b) => a.i - b.i)); let sale = null;
  if (elegida) {
    let { h, m, p } = elegida; const sig = horas[horas.indexOf(elegida) + 1];
    p ??= sig && sig.h > h && sig.h <= h + 2 ? sig.p : null;        // "entre las 10 y las 11 de la noche"
    p ??= suelta;
    if (p) h = conParte(h, p);
    else if (dia === "hoy" && h >= 1 && h <= 12 && h + m / 60 < ya && h + 12 + m / 60 > ya) h += 12;
    sale = h + m / 60;
  } else if (horaFija !== null) sale = horaFija;
  else if (suelta) sale = PARTES.get(suelta);
  else {                                                            // ahorita. "Ahora" solo cuenta si no es muletilla ("¿y ahora con 8 millones?")
    const k = T.findIndex((x, i) => x.t === "ahorita" || x.t === "inmediatamente" || (x.t === "momento" && w(i - 1) === "este") || (x.t === "ahora" && (w(i + 1) === "mismo" || SALE.has(w(i - 1)) || (i > 0 && i === T.length - 1))));
    if (k >= 0) { sale = ya; dia ??= "hoy"; }
  }
  if (sale !== null) sale = Math.round((((sale % 24) + 24) % 24) * 1e4) / 1e4 % 24;
  const cargas = montos.filter((m) => !m.flete), valor = elegir(cargas.length ? cargas : montos)?.v ?? null;       // "flete de 30 mil y carga de 2 millones"

  // ----- ciudades -----
  const gritado = T.every((x) => x.o === x.o.toUpperCase()), mayus = (i) => !gritado && T[i] && !T[i].c && T[i].o[0] !== T[i].o[0].toLowerCase();
  const cabe = (p, i, igual) => p.every((x, k) => t(i + k) && igual(t(i + k), x));
  const todas = ciudades.length > 100, tal = (a, b) => a === b;
  function buscar(i) {
    if (!t(i)) return null; if (!todas) return IND.find((e) => cabe(e.p, i, tal)) ?? IND.find((e) => e.c !== null && cabe(e.p, i, parecida));
    const L = IND.filter((e) => e.p[0] === t(i) && cabe(e.p, i, tal)); if (!L.length) return IND.find((e) => e.c !== null && e.hab >= 60 && cabe(e.p, i, parecida)) ?? null;
    const largo = L[0].p.length, igual = L.filter((e) => e.p.length === largo), con = L.filter((e) => e.edos.some((p) => cabe(p, i + e.p.length, tal)) && !(igual[0].vieja && !e.vieja && !e.propio && e.hab < 60));
    // Si dice el estado, manda el estado. Si no, el lugar más grande con ese nombre, y se avisa cuando hay otro parecido en tamaño
    const e = con[0] && con[0].p.length >= largo - 1 ? con[0] : igual[0], otra = e === igual[0] && !con.length ? igual.find((x) => x.c !== null && x.c !== e.c && x.g > .2 * e.g) : null; return otra ? { ...e, otra: otra.c } : e;
  }
  // Papel según lo que va antes: "o" origen, "d" destino, "x" se ignora, "" no se dijo
  function papel(i, e) {
    let k = i - 1, art = false;
    for (;;) {
      if (ARTICULO.has(w(k))) { art = true; k--; } else if (LUGAR.has(w(k))) k--; else if (w(k) === "de" && LUGAR.has(w(k - 1))) k -= 2; else break;
    }
    if (lista("a es sea en").has(w(k)) && (w(k - 1) === "origen" || w(k - 1) === "destino")) k--;       // "cambia el origen a Toluca"
    const a = w(k), b = w(k - 1);
    if (["cambia", "cambiar", "quita"].includes(a) || (["de", "del"].includes(a) && (b === "vez" || b === "lugar"))) return "fuera";
    if (["de", "del"].includes(a) && lista("traves despues antes").has(b)) return "x";
    if (DE_DONDE.has(a) || SALE.has(a)) return "o";
    if (A_DONDE.has(a)) return "d";
    if (lista("por via x evitando evitar sin").has(a)) return art ? "x?" : "x";
    if (a === "en") {
      for (let j = k - 1; j >= Math.max(0, k - 4); j--) {
        if (PARADA.has(w(j))) return "x"; if (LLEGA.has(w(j))) return "d"; if (CARGA_EN.has(w(j)) || SALE.has(w(j))) return "o";
      }
      if (e.c === null || (w(i) === "mexico" && !art)) return "x";   // "la más peligrosa en México" es el país
    }
    return "";
  }
  const M = [];
  for (let i = 0; i < T.length; i++) {
    const e = buscar(i); if (!e) continue;
    const m = { i, f: i + e.p.length, c: e.c, n: e.n, r: papel(i, e), otra: e.otra ?? null }, s = e.edos.find((p) => cabe(p, m.f, (a, b) => a === b));
    // Un nombre chico que también es palabra común solo cuenta si va con mayúscula o donde va un lugar
    if (todas && !e.vieja && e.c !== null && !s && e.p.length === 1 && (VOCABLO(e.p[0]) || (m.r === "" && e.hab < 60 && T.length > 4)) && !mayus(i)) continue;
    if (s) { m.edo = [m.f, m.f + s.length]; m.f += s.length; }
    if (M.at(-1)?.r === "x?" && M.at(-1).f === i) M.at(-1).r = "";   // "por la México-Puebla" es el nombre de la carretera
    if (M.at(-1)?.r === "fuera" && w(i - 1) === "por") m.r = "";     // "cambia Puebla por Toluca"
    usar(i, m.f); M.push(m); i = m.f - 1;
  }

  // Un lugar que no está en ninguna lista. Se reconoce por la posición ("de puebla a huatusco") o por la mayúscula.
  const rara = (i) => t(i).length > 2 && !T[i].c && !COMUNES.has(t(i)) && (mayus(i) || !infinitivo(t(i)));
  function nombre(i) {
    let a = i; while (["la", "el", "los", "las"].includes(t(i))) i++;
    if (!rara(i) || (i > a && !mayus(i))) return null;
    let f = i + 1;
    while (f - i < 5) {
      let k = f; while (["de", "del", "la", "el", "los", "las"].includes(t(k)) && k - f < 2) k++;
      if (rara(k) && (mayus(k) || (k === f && PREFIJO.has(t(f - 1))))) f = k + 1; else break;
    }
    const n = T.slice(a, f).map((x, k) => (k && ["de", "del", "la", "el", "los", "las"].includes(x.t) ? x.o.toLowerCase() : x.o[0].toUpperCase() + x.o.slice(1).toLowerCase())).join(" ").slice(0, 40);
    return { i: a, f, c: null, n };
  }
  function desconocidos(hayOrigen) {
    const r = { o: null, d: null };
    for (let i = 0; i < T.length; i++) {
      const p = t(i), x = nombre(i + 1); if (!x) continue;
      if (A_DONDE.has(p) && (!p.startsWith("pa") || mayus(x.f - 1) || hayOrigen || r.o)) r.d ??= x;
      else if (p === "desde" || (DE_DONDE.has(p) && (SALE.has(w(i - 1)) || (A_DONDE.has(w(x.f)) && (mayus(x.f - 1) || !/^(carga|camion|trailer|flete|viaje|cargamento|caja|contenedor)s?$/.test(w(i - 1)) || w(i - 1) === "viaje"))))) r.o ??= x;
    }
    return r;
  }

  // "tehuacan puebla": si solo hay un lugar y lo que sigue es una ciudad además de un estado, son dos lugares
  if (todas && M.length === 1 && M[0].edo && M[0].r === "" && !previo) { const [a, b] = M[0].edo, k = T.slice(a, b).map((x) => x.t).join(" "), y = IND.find((e) => e.vieja && e.p.join(" ") === k); if (y && y.c !== M[0].c) { M[0].f = a; M.push({ i: a, f: b, c: y.c, n: y.n, r: "", otra: null }); } }
  let o = null, d = null, ultimo = "", corregido = false, desde = -1;
  for (const m of M) {
    if (desde >= 0 && corrige(desde, m.i)) corregido = true; desde = m.f;
    if (m.r === "d") { if (!d || ultimo === "d" || corregido) { d = m; ultimo = "d"; } }
    else if (m.r === "o") { if (o && d && !corregido) break; o = m; ultimo = "o"; }     // ya había un viaje completo: el segundo se ignora
  }
  if (d && !o) o = M.find((m) => m.r === "" && m.c !== null && m.c === d.c && m.i < d.i) ?? null;      // "Juárez a Juárez"
  const sueltas = M.filter((m, k) => m.r === "" && !(m.c !== null && (m.c === o?.c || m.c === d?.c || M.slice(0, k).some((x) => x.r === "" && x.c === m.c))));
  if (sueltas.length < !o + !d) {
    const x = desconocidos(!!o || sueltas.length > 0);
    if (!o && !d && sueltas.length === 1 && !x.o && !x.d) {         // "huatusco puebla"
      const s = sueltas[0], tras = nombre(s.f); let ant = null;
      for (let k = Math.max(0, s.i - 4); k < s.i && !ant; k++) { const y = nombre(k); if (y?.f === s.i) ant = y; }
      if (ant) x.o = ant; else if (tras) x.d = tras;
    }
    o ??= x.o; d ??= x.d;
  }

  // ----- lo que se dijo antes -----
  const vale = (c) => (Number.isInteger(c) && c >= 0 && c < ciudades.length ? c : null);
  let po = vale(previo?.origen), pd = vale(previo?.destino);
  const alReves = T.some((x, i) => ["reves", "viceversa", "inversa", "regreso", "regresa", "regresando", "retorno"].includes(x.t) || (x.t === "vuelta" && w(i - 1) !== "y") || (x.t === "contrario" && ["al", "sentido"].includes(w(i - 1))));
  if (alReves) [po, pd] = [pd, po];

  if (!o && !d && sueltas.length > 1) { o = sueltas[0]; d = sueltas.at(-1); }
  else if (!o && !d && sueltas.length) {
     const s = sueltas[0], cambia = M.find((m) => m.r === "fuera")?.c;
    if (po === null || (pd === null && po === s.c) || cambia === po) o = s; else d = s;
  }
  else if (!o && sueltas.length) o = sueltas[0];
  else if (!d && sueltas.length) d = sueltas.at(-1);

  // "Guadalupe a Fresnillo": entre dos lugares con el mismo nombre, el que está en el estado de la otra punta
  if (todas) for (const [x, y] of [[o, d], [d, o]]) if (x?.otra != null && y && y.c !== null && ciudades[x.otra].e === ciudades[y.c].e && ciudades[x.c].e !== ciudades[y.c].e) { x.c = x.otra; x.otra = null; }
  let origen = o ? o.c : po, destino = d ? d.c : pd;
  if (origen !== null && origen === destino) { if (d && !o) origen = null; else destino = null; }
  let desconocido = o && o.c === null ? o.n : d && d.c === null ? d.n : null;
  // Una a tres palabras que no dicen nada conocido: se toman como el intento de escribir un lugar
  if (!M.length && !desconocido && T.length && T.length < 4 && !alReves && T.every((x, i) => rara(i))) desconocido = nombre(0).n;

  return {
    origen, destino, hora: sale ?? numeroO(previo?.hora, null), valor: valor ?? numeroO(previo?.valor, null), dia: dia ?? previo?.dia ?? null,
    faltan: [origen === null && "origen", destino === null && "destino"].filter(Boolean), desconocido,
    dudas: [o, d].filter((x) => x && x.c !== null && x.otra != null).map((x) => [x.c, x.otra]),
  };
}

// ---------- respuesta ----------
// Mismas reglas que GeoRisk.opciones en el motor de Python.
const BAJA = .2, ALARGA = 1.25, REGISTRO = .03;                      // baja mínima de riesgo, tiempo máximo, tolerancia de mal registro
export function responder({ origen, destino, hora, valor } = {}, datosRutas) {
  if (!Number.isInteger(origen) || !Number.isInteger(destino)) return null;
  const clave = `${Math.min(origen, destino)}-${Math.max(origen, destino)}`, R = Object.hasOwn(datosRutas.rutas, clave) ? datosRutas.rutas[clave] : null;
  if (!R) return null;
  const h = ((numeroO(hora, 22) % 24) + 24) % 24, v = Math.max(0, numeroO(valor, 1e6));
  // Probabilidad a la hora de salida, en línea recta entre horas enteras
  const curva = (r) => (origen < destino ? r.p : r.q ?? r.p);              // la vuelta pasa por los mismos lugares a otras horas
  const prob = (r, x) => { const i = Math.floor(x) % 24, u = x - Math.floor(x), c = curva(r); return (c[i] * (1 - u) + c[(i + 1) % 24] * u) / 1e6; };
  const voltear = (g) => { const s = []; for (let i = g.length - 2; i >= 0; i -= 2) s.push(g[i], g[i + 1]); return s; };
  const ficha = (r) => {
    const p = prob(r, h);
    return {
      km: r.km, horas: r.h, diesel: r.die, casetas: r.cas, tiempo: r.tie, operacion: r.die + r.cas + r.tie,
      prob: p, unoEn: 1 / p, unoEnBajo: 1 / (p * r.alto), unoEnAlto: 1 / (p * r.bajo),       // de menor a mayor: unoEnBajo < unoEn < unoEnAlto
      perdida: p * v, mal: r.mal, sinDato: r.sin ?? 0, casetaEstimada: r.cest ?? 0, geo: origen < destino ? r.geo.slice() : voltear(r.geo),
    };
  };
  const principal = ficha(R.a), desvio = R.b ? ficha(R.b) : null;
  let conviene = "principal", valorDeCorte = null, bajaRiesgo = null, costoExtra = null, ahorroCasetas = null;     // son null si no hay desvío
  if (desvio) {
    bajaRiesgo = 1 - desvio.prob / principal.prob; ahorroCasetas = Math.max(0, principal.casetas - desvio.casetas);
    costoExtra = desvio.diesel - principal.diesel + desvio.tiempo - principal.tiempo + Math.max(0, desvio.casetas - principal.casetas);
    const cuesta = Math.max(0, costoExtra);                          // el ahorro en casetas se dice aparte, no justifica el desvío
    const util = desvio.prob < (1 - BAJA) * principal.prob && desvio.horas < ALARGA * principal.horas && desvio.mal < principal.mal + REGISTRO;
    if (util) {                                                      // si a esta hora no cumple, no hay valor desde el que convenga
      valorDeCorte = cuesta / (principal.prob - desvio.prob);
      if (principal.perdida - desvio.perdida > cuesta) conviene = "desvio";
    }
  }
  // Mejor y peor hora de la ruta que conviene
  const r = conviene === "desvio" ? R.b : R.a, c = curva(r), mejorHora = c.indexOf(Math.min(...c)), peorHora = c.indexOf(Math.max(...c));
  return {
    principal, desvio, conviene, mejorHora, peorHora, unoEnMejor: 1e6 / c[mejorHora], unoEnPeor: 1e6 / c[peorHora],
    ahorroHora: (prob(r, h) - c[mejorHora] / 1e6) * v, valorDeCorte, bajaRiesgo, costoExtra, ahorroCasetas,
  };
}

// Dos cifras significativas, o tres si empieza con 1, para no perder de más: 4,668 da 4,700 y 10,611 da 10,600
export function redondo(n) {
  if (!Number.isFinite(n)) return "—";
  const uno = Math.abs(n).toExponential()[0] === "1";
  return new Intl.NumberFormat("es-MX", { maximumSignificantDigits: uno ? 3 : 2 }).format(n);
}

// ---------- descansos ----------
// NOM-087-SCT-2-2017, numerales 4.1 y 4.6. Media hora tras cada 5 horas seguidas al volante y 8 horas seguidas al juntar 14.
// Recibe las horas de manejo y regresa en qué hora de manejo toca cada pausa y cuánto dura.
export function pausas(horas) {
  const s = []; let t = 0, junta = 0;
  for (;;) {
    const sigue = Math.min(5, 14 - junta); if (t + sigue >= horas - 1e-9) return s;
    t += sigue; junta += sigue; const larga = junta >= 14; s.push({ en: t, dura: larga ? 8 : .5 }); if (larga) junta = 0;
  }
}
