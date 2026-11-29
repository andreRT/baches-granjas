// Calculo el calor del mapa según la cantidad y la antigüedad de los reportes.

import {ESTADOS, puntoDentroZona} from './domain.js';

export const RADIO_CALOR_METROS = 180;
export const DIAS_ANTIGUEDAD_MAXIMA = 30;
export const INTENSIDAD_REFERENCIA = 3;
const MILISEGUNDOS_DIA = 86400000;

export function calcularAntiguedadDias(fechaCreacion, fechaActual = Date.now()) {
  const fecha = typeof fechaCreacion === 'string' && fechaCreacion.trim() ? Date.parse(fechaCreacion) : NaN;
  const actual = typeof fechaActual === 'string' ? Date.parse(fechaActual) : Number(fechaActual);
  return Number.isFinite(fecha) && Number.isFinite(actual) ? Math.max(0, (actual - fecha) / MILISEGUNDOS_DIA) : 0;
}

export function calcularPesoAntiguedad(fechaCreacion, fechaActual = Date.now()) {
  return 1 + 2 * Math.min(calcularAntiguedadDias(fechaCreacion, fechaActual), DIAS_ANTIGUEDAD_MAXIMA) / DIAS_ANTIGUEDAD_MAXIMA;
}

export function prepararPuntosCalor(puntos, fechaActual = Date.now()) {
  return puntos.filter(punto => [ESTADOS.PENDIENTE, ESTADOS.EN_PROCESO].includes(punto.estado)
    && puntoDentroZona(punto.latitud, punto.longitud))
    .map(punto => [punto.latitud, punto.longitud, calcularPesoAntiguedad(punto.fecha_creacion, fechaActual)]);
}

export function obtenerOpcionesCalor(zoom, latitud) {
  const metrosPorPixel = 40075016.68557849 * Math.cos(latitud * Math.PI / 180) / (256 * 2 ** zoom);
  const radioPixeles = RADIO_CALOR_METROS / metrosPorPixel;
  return {
    radius: Math.max(1, radioPixeles * .35), blur: Math.max(1, radioPixeles * .65),
    max: INTENSIDAD_REFERENCIA, maxZoom: 0, minOpacity: .03,
    gradient: {.1: '#fde68a', .35: '#fbbf24', .6: '#f97316', 1: '#dc2626'}
  };
}
