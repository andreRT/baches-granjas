import prueba from 'node:test';
import verificar from 'node:assert/strict';
import {calcularAntiguedadDias, calcularPesoAntiguedad, prepararPuntosCalor, obtenerOpcionesCalor, RADIO_CALOR_METROS} from '../shared/calor.js';
import {generarPuntosPrueba} from '../scripts/puntos-prueba-cluster.js';
import {ESTADOS, puntoDentroZona, ZONA_COBERTURA} from '../shared/domain.js';
import {distanciaMetros} from '../shared/distancias.js';

const ahora = Date.parse('2026-11-28T18:00:00.000Z');
const haceDias = dias => new Date(ahora - dias * 86400000).toISOString();
const reporte = (dias, cambios = {}) => ({latitud: 19.4, longitud: -99.1, estado: ESTADOS.PENDIENTE, fecha_creacion: haceDias(dias), ...cambios});

prueba('el peso aumenta de uno hoy a dos a los 15 días y tres desde los 30 días', () => {
  verificar.equal(calcularPesoAntiguedad(haceDias(0), ahora), 1);
  verificar.equal(calcularPesoAntiguedad(haceDias(7.5), ahora), 1.5);
  verificar.equal(calcularPesoAntiguedad(haceDias(15), ahora), 2);
  verificar.equal(calcularPesoAntiguedad(haceDias(30), ahora), 3);
  verificar.equal(calcularPesoAntiguedad(haceDias(3650), ahora), 3);
  verificar.equal(calcularPesoAntiguedad(haceDias(-1), ahora), 1);
  for (const fecha of [null, undefined, '', 'fecha inválida']) verificar.equal(calcularPesoAntiguedad(fecha, ahora), 1);
  verificar.equal(calcularAntiguedadDias(haceDias(1.5), ahora), 1.5);
});

prueba('el calor suma pesos de reportes próximos y excluye resueltos, finalizados y ubicaciones ajenas', () => {
  const uno = prepararPuntosCalor([reporte(0)], ahora);
  const varios = prepararPuntosCalor([reporte(0), reporte(15), reporte(30)], ahora);
  verificar.deepEqual(varios, [[19.4,-99.1,1], [19.4,-99.1,2], [19.4,-99.1,3]]);
  verificar.ok(varios.reduce((suma, punto) => suma + punto[2], 0) > uno[0][2]);
  verificar.deepEqual(prepararPuntosCalor([
    reporte(90, {estado: ESTADOS.RESUELTO}), reporte(90, {estado: ESTADOS.FINALIZADO}),
    reporte(90, {latitud: 0, longitud: 0}), reporte(90, {latitud: NaN}),
    reporte(15, {estado: ESTADOS.EN_PROCESO})
  ], ahora), [[19.4,-99.1,2]]);
});

prueba('la escala del calor conserva 180 metros de alcance al cambiar el zoom y una referencia fija', () => {
  for (const zoom of [13,14,15,16,17,18,19]) {
    const opciones = obtenerOpcionesCalor(zoom, 19.4);
    const metrosPorPixel = 40075016.68557849 * Math.cos(19.4 * Math.PI / 180) / (256 * 2 ** zoom);
    verificar.ok(Math.abs((opciones.radius + opciones.blur) * metrosPorPixel - RADIO_CALOR_METROS) < 1e-8);
    verificar.equal(opciones.max, 3);
    verificar.equal(opciones.maxZoom, 0);
  }
});

prueba('los 200 reportes combinan concentraciones de distintas densidades y puntos aislados sobre calles', () => {
  const puntos = generarPuntosPrueba();
  verificar.equal(puntos.length, 200);
  verificar.equal(new Set(puntos.map(punto => punto.id)).size, 200);
  verificar.equal(new Set(puntos.map(punto => `${punto.latitud},${punto.longitud}`)).size, 200);
  verificar.ok(new Set(puntos.map(punto => punto.calle)).size >= 25);
  verificar.ok(puntos.every(punto => /^GM-\d{4}-[0-9A-F]{12}$/.test(punto.folio)));
  verificar.ok(puntos.every(punto => !/fictici|prueba|cluster/i.test([punto.calle,punto.referencias,punto.entre_calles].join(' '))));
  const vecinos = puntos.map(() => 0);
  for (let indice = 0; indice < puntos.length; indice++) for (let otro = 0; otro < indice; otro++) {
    const distancia = distanciaMetros(puntos[indice], puntos[otro]);
    verificar.ok(distancia >= 20);
    if (distancia <= 150) {vecinos[indice]++; vecinos[otro]++;}
  }
  verificar.ok(vecinos.filter(cantidad => cantidad === 0).length >= 20, 'debe haber calles con reportes aislados');
  verificar.ok(Math.max(...vecinos) >= 20, 'debe haber zonas de mayor densidad para contrastar el calor');
  const [oeste, sur, este, norte] = ZONA_COBERTURA.bbox;
  verificar.ok(Math.max(...puntos.map(punto => punto.latitud)) - Math.min(...puntos.map(punto => punto.latitud)) > (norte - sur) * .8);
  verificar.ok(Math.max(...puntos.map(punto => punto.longitud)) - Math.min(...puntos.map(punto => punto.longitud)) > (este - oeste) * .8);
  verificar.ok(puntos.every(punto => puntoDentroZona(punto.latitud, punto.longitud)));
  for (const dias of [0,15,30]) verificar.ok(puntos.some(punto => punto.antiguedad_dias === dias));
  verificar.throws(() => generarPuntosPrueba(301), /50, 200, 300 o 1000/);
});

prueba('un reporte aislado contribuye al calor sin necesitar un grupo DBSCAN', () => {
  const puntos = [reporte(0, {latitud: 19.4,longitud: -99.105}), reporte(30, {latitud: 19.401,longitud: -99.084})];
  verificar.equal(prepararPuntosCalor(puntos, ahora).length, 2);
  verificar.deepEqual(prepararPuntosCalor([puntos[0]], ahora), [[19.4,-99.105,1]]);
});
