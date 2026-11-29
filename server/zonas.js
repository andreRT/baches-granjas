// Organizo los grupos de reportes para ubicarlos mejor en el mapa.

import {distanciaMetros} from '../shared/distancias.js';

const RADIO_LOCAL_METROS = 150;
const RADIO_MAXIMO_GRUPO = 250;

// DBSCAN puede unir varias calles por cadenas de núcleos. Los avisos de grupos
// extensos se dividen en áreas locales, sin duplicar ni descartar sus reportes.
export function localizarZonas(resultado, puntos) {
  const porIdentificador = new Map(puntos.map(punto => [punto.id, punto]));
  const zonas = [];
  function agregar(integrantes) {
    const latitud = integrantes.reduce((suma, punto) => suma + punto.latitud, 0) / integrantes.length;
    const longitud = integrantes.reduce((suma, punto) => suma + punto.longitud, 0) / integrantes.length;
    zonas.push({id: zonas.length, ids_reportes: integrantes.map(punto => punto.id).sort(), cantidad: integrantes.length,
      latitud, longitud, radio_visual_metros: Math.max(60, ...integrantes.map(punto => distanciaMetros({latitud, longitud}, punto) + 30))});
  }
  for (const grupo of resultado.grupos) {
    const integrantes = grupo.ids_reportes.map(id => porIdentificador.get(id)).sort((primero, segundo) => primero.id.localeCompare(segundo.id));
    if (grupo.radio_visual_metros <= RADIO_MAXIMO_GRUPO) {agregar(integrantes); continue;}
    const vecindarios = integrantes.map(centro => ({centro, vecinos: integrantes.filter(punto => distanciaMetros(centro, punto) <= RADIO_LOCAL_METROS + 1e-7)}));
    const restantes = new Set(integrantes.map(punto => punto.id));
    const areas = [];
    while (restantes.size >= 3) {
      let mejor = [];
      for (const {centro, vecinos} of vecindarios) {
        if (!restantes.has(centro.id)) continue;
        const disponibles = vecinos.filter(punto => restantes.has(punto.id));
        if (disponibles.length > mejor.length) mejor = disponibles;
      }
      if (mejor.length < 3) break;
      areas.push(mejor);
      for (const punto of mejor) restantes.delete(punto.id);
    }
    const centros = areas.map(area => ({latitud: area.reduce((suma, punto) => suma + punto.latitud, 0) / area.length,
      longitud: area.reduce((suma, punto) => suma + punto.longitud, 0) / area.length}));
    for (const punto of integrantes.filter(elemento => restantes.has(elemento.id))) {
      let mejorArea = null, menorDistancia = Infinity;
      for (let indice = 0; indice < areas.length; indice++) {
        const distancia = distanciaMetros(punto, centros[indice]);
        if (distancia < menorDistancia) {menorDistancia = distancia; mejorArea = areas[indice];}
      }
      if (!mejorArea) throw new Error('No se pudo localizar un grupo de concentración.');
      mejorArea.push(punto);
    }
    for (const area of areas) agregar(area);
  }
  return {...resultado, grupos: zonas, cantidad_grupos_dbscan: resultado.grupos.length};
}
