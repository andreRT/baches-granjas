import {createHash as crearResumen} from 'node:crypto';
import cartografia from './datos/calles-granjas.json' with {type: 'json'};
import {obtenerUnidadTerritorial, ZONA_COBERTURA} from '../shared/domain.js';

const [oeste, sur, este, norte] = ZONA_COBERTURA.bbox;
const escalaLatitud = 111195, escalaLongitud = escalaLatitud * Math.cos((sur + norte) * Math.PI / 360);
const proyectar = (longitud, latitud) => ({x: (longitud - oeste) * escalaLongitud, y: (latitud - sur) * escalaLatitud});
const nombreCalle = valor => /^\d+$/.test(valor) ? `Calle ${valor}` : valor.trim().replace(/\s+/g, ' ').slice(0, 160);
const callesPorNodo = new Map();
const segmentos = [];
for (const calle of cartografia.calles) {
  const nombre = nombreCalle(calle.nombre);
  for (const coordenadas of calle.coordenadas) {
    const clave = coordenadas.join(',');
    if (!callesPorNodo.has(clave)) callesPorNodo.set(clave, new Set());
    callesPorNodo.get(clave).add(nombre);
  }
  for (let indice = 1; indice < calle.coordenadas.length; indice++) {
    const primero = calle.coordenadas[indice - 1], segundo = calle.coordenadas[indice];
    if (Math.max(primero[0], segundo[0]) < oeste || Math.min(primero[0], segundo[0]) > este
        || Math.max(primero[1], segundo[1]) < sur || Math.min(primero[1], segundo[1]) > norte) continue;
    const inicio = proyectar(...primero), fin = proyectar(...segundo);
    const longitud = Math.hypot(fin.x - inicio.x, fin.y - inicio.y);
    if (longitud > .1) segmentos.push({nombre, primero, segundo, inicio, fin, longitud});
  }
}
const cruces = [];
for (const [clave, nombres] of callesPorNodo) if (nombres.size > 1) {
  const [longitud, latitud] = clave.split(',').map(Number);
  if (longitud >= oeste && longitud <= este && latitud >= sur && latitud <= norte) {
    cruces.push({...proyectar(longitud, latitud), nombres: [...nombres]});
  }
}

function distanciaSegmento(posicion, segmento) {
  const dx = segmento.fin.x - segmento.inicio.x, dy = segmento.fin.y - segmento.inicio.y;
  const fraccion = Math.max(0, Math.min(1, ((posicion.x - segmento.inicio.x) * dx + (posicion.y - segmento.inicio.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(posicion.x - segmento.inicio.x - fraccion * dx, posicion.y - segmento.inicio.y - fraccion * dy);
}

export function obtenerCalleCercana(latitud, longitud) {
  const posicion = proyectar(longitud, latitud);
  let mejor = null, menor = Infinity;
  for (const segmento of segmentos) {
    const distancia = distanciaSegmento(posicion, segmento);
    if (distancia < menor) {mejor = segmento.nombre; menor = distancia;}
  }
  return mejor;
}

export function crearPuntoSimulado(numero, posicion, dias, grupo = null, calle = obtenerCalleCercana(posicion.latitud, posicion.longitud)) {
  const unidad = obtenerUnidadTerritorial(posicion.latitud, posicion.longitud);
  if (!unidad || !calle) throw new Error('No se pudo identificar una calle de la cobertura.');
  const id = `4d9e0110-33b1-4b74-93f3-${String(numero).padStart(12, '0')}`;
  const sufijoFolio = crearResumen('sha256').update(id).digest('hex').slice(0, 12).toUpperCase();
  const anio = new Intl.DateTimeFormat('es-MX', {timeZone: 'America/Mexico_City', year: 'numeric'}).format(new Date(Date.now() - dias * 86400000));
  const lugar = proyectar(posicion.longitud, posicion.latitud);
  const referencias = cruces.filter(cruce => cruce.nombres.includes(calle))
    .map(cruce => ({...cruce, distancia: Math.hypot(cruce.x - lugar.x, cruce.y - lugar.y)}))
    .filter(cruce => cruce.distancia < 500).sort((primero, segundo) => primero.distancia - segundo.distancia);
  const otrasCalles = [...new Set(referencias.flatMap(cruce => cruce.nombres.filter(nombre => nombre !== calle)))].slice(0, 2);
  return {id, folio: `GM-${anio}-${sufijoFolio}`, folio_anterior: `PRUEBA-CLUSTER-${String(numero).padStart(3, '0')}`,
    ...posicion, colonia: unidad.nombre, grupo, antiguedad_dias: dias, calle,
    entre_calles: otrasCalles.length > 1 ? otrasCalles.join(' y ') : otrasCalles.length ? `Cruce con ${otrasCalles[0]}` : `Tramo de ${calle}`,
    referencias: otrasCalles.length ? `Sobre ${calle}, cerca del cruce con ${otrasCalles[0]}.` : `Sobre el tramo de ${calle}.`,
    tipo: numero % 5 === 0 ? 'Socavón' : 'Bache'};
}

const distanciaCuadrada = (primero, segundo) => (primero.x - segundo.x) ** 2 + (primero.y - segundo.y) ** 2;

function seleccionarSeparados(candidatos, cantidad, separacion = 0, inicial = 0) {
  const distancias = new Float64Array(candidatos.length).fill(Infinity);
  const seleccionados = [], indicesUsados = new Set();
  let siguiente = inicial;
  for (let numero = 0; numero < cantidad; numero++) {
    if (siguiente < 0) break;
    const elegido = candidatos[siguiente];
    seleccionados.push(elegido); indicesUsados.add(siguiente);
    let mayor = separacion ** 2;
    siguiente = -1;
    for (let indice = 0; indice < candidatos.length; indice++) {
      distancias[indice] = Math.min(distancias[indice], distanciaCuadrada(candidatos[indice], elegido));
      if (!indicesUsados.has(indice) && distancias[indice] > mayor) {mayor = distancias[indice]; siguiente = indice;}
    }
  }
  return seleccionados;
}

function distribuirConcentraciones(candidatos) {
  const perfiles = [
    {cantidad:32, radio:130, edades:[30,31,45]}, {cantidad:28, radio:145, edades:[15,21,30]},
    {cantidad:24, radio:160, edades:[0,1,7]}, {cantidad:22, radio:160, edades:[14,15,16]},
    {cantidad:18, radio:130, edades:[29,30,31]}, {cantidad:14, radio:145, edades:[0,1,7]},
    {cantidad:12, radio:120, edades:[15,16,21]}, {cantidad:10, radio:130, edades:[0,1,7]}
  ];
  const opciones = candidatos.filter((_, indice) => indice % 6 === 0).map(centro => ({centro,
    vecinos:candidatos.filter(punto => distanciaCuadrada(centro, punto) <= 160 ** 2)}));
  const centros = [], seleccionados = [];
  for (const [indice, perfil] of perfiles.entries()) {
    const disponibles = opciones.filter(opcion => opcion.vecinos.length >= perfil.cantidad
      && centros.every(centro => distanciaCuadrada(centro, opcion.centro) >= 520 ** 2))
      .map(opcion => ({...opcion, distancia:centros.length ? Math.min(...centros.map(centro => distanciaCuadrada(centro, opcion.centro))) : opcion.vecinos.length}))
      .sort((primero, segundo) => segundo.distancia - primero.distancia);
    let elegido = null, integrantes = [];
    for (const opcion of disponibles) {
      const cercanos = opcion.vecinos.filter(punto => distanciaCuadrada(opcion.centro, punto) <= perfil.radio ** 2);
      if (cercanos.length < perfil.cantidad) continue;
      integrantes = seleccionarSeparados(cercanos, perfil.cantidad, 20, cercanos.indexOf(opcion.centro));
      if (integrantes.length === perfil.cantidad) {elegido = opcion.centro; break;}
    }
    if (!elegido) throw new Error('No se pudo distribuir una concentración sobre calles.');
    centros.push(elegido);
    seleccionados.push(...integrantes.map((punto, numero) => ({...punto, grupo:indice + 1, dias:perfil.edades[numero % perfil.edades.length]})));
  }
  const libres = candidatos.filter(punto => seleccionados.every(otro => distanciaCuadrada(punto, otro) > 160 ** 2));
  const aislados = seleccionarSeparados(libres, 40, 160);
  if (aislados.length !== 40) throw new Error('No se pudieron distribuir los reportes aislados sobre calles.');
  const edades = [0,7,15,21,30,45];
  return [...seleccionados, ...aislados.map((punto, indice) => ({...punto, grupo:null, dias:edades[indice % edades.length]}))];
}

const puntosGuardados = new Map();
export function generarSobreCalles(cantidad) {
  if (puntosGuardados.has(cantidad)) return structuredClone(puntosGuardados.get(cantidad));
  const candidatos = [], usados = new Set();
  for (const segmento of segmentos) {
    const pasos = Math.max(1, Math.ceil(segmento.longitud / 16));
    for (let paso = 0; paso < pasos; paso++) {
      const fraccion = (paso + .5) / pasos;
      const longitud = segmento.primero[0] + (segmento.segundo[0] - segmento.primero[0]) * fraccion;
      const latitud = segmento.primero[1] + (segmento.segundo[1] - segmento.primero[1]) * fraccion;
      if (!obtenerUnidadTerritorial(latitud, longitud)) continue;
      const posicion = proyectar(longitud, latitud);
      const clave = `${Math.round(posicion.x)},${Math.round(posicion.y)}`;
      if (usados.has(clave)) continue;
      usados.add(clave);
      candidatos.push({latitud, longitud, ...posicion, calle: segmento.nombre});
    }
  }
  if (!Number.isInteger(cantidad) || cantidad < 1 || candidatos.length < cantidad) throw new Error('La cantidad solicitada no es válida para las ubicaciones viales disponibles.');
  const seleccionados = cantidad === 200 ? distribuirConcentraciones(candidatos) : seleccionarSeparados(candidatos, cantidad);
  const edades = [0,1,7,14,15,16,21,29,30,31,45];
  const puntos = seleccionados.map((punto, indice) => crearPuntoSimulado(indice + 1,
    {latitud: punto.latitud, longitud: punto.longitud}, punto.dias ?? edades[(indice * 7 + Math.floor(punto.x / 400) * 3 + Math.floor(punto.y / 400)) % edades.length], punto.grupo ?? null, punto.calle));
  puntosGuardados.set(cantidad, puntos);
  return structuredClone(puntos);
}
