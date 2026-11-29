import {obtenerUnidadTerritorial, ZONA_COBERTURA} from '../shared/domain.js';
import {generarSobreCalles, crearPuntoSimulado} from './calles-prueba.js';
import {CIUDADANOS_PRUEBA} from './perfiles-prueba.js';

export const ID_CIUDADANO_PRUEBA = CIUDADANOS_PRUEBA[0].id;
export const CORREO_CIUDADANO_PRUEBA = CIUDADANOS_PRUEBA[0].correo;
export const NOMBRE_CIUDADANO_PRUEBA = CIUDADANOS_PRUEBA[0].nombre;

function distanciaMetros(primero, segundo) {
  const radianes = grados => grados * Math.PI / 180;
  const diferenciaLatitud = radianes(segundo.latitud - primero.latitud);
  const diferenciaLongitud = radianes(segundo.longitud - primero.longitud);
  const valor = Math.sin(diferenciaLatitud / 2) ** 2
    + Math.cos(radianes(primero.latitud)) * Math.cos(radianes(segundo.latitud)) * Math.sin(diferenciaLongitud / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, valor)));
}

export const CANTIDAD_PRUEBA = 200;
export const CANTIDAD_MAXIMA_PRUEBA = 1000;
export const CANTIDADES_POR_GRUPO = [60, 60, 50, 50, 40, 20];

export function generarPuntosPrueba(cantidad = CANTIDAD_PRUEBA) {
  if ([CANTIDAD_PRUEBA, CANTIDAD_MAXIMA_PRUEBA].includes(cantidad)) return generarSobreCalles(cantidad);
  if (![50, 300].includes(cantidad)) throw new Error('El lote admite 50, 200, 300 o 1000 reportes de prueba.');
  const centros = [
    {latitud: 19.4000, longitud: -99.1050},
    {latitud: 19.4050, longitud: -99.1000},
    {latitud: 19.4010, longitud: -99.0890},
    {latitud: 19.3950, longitud: -99.0900},
    {latitud: 19.4065, longitud: -99.0880},
    {latitud: 19.4030, longitud: -99.1100}
  ];
  const puntos = [];
  function agregar(latitud, longitud, grupo, antiguedadDias = 0) {
    const unidad = obtenerUnidadTerritorial(latitud, longitud);
    if (!unidad) throw new Error('Una ubicación ficticia quedó fuera de la cobertura.');
    const numero = puntos.length + 1;
    puntos.push(crearPuntoSimulado(numero, {latitud, longitud}, antiguedadDias, grupo));
  }
  function agregarGrupo(centro, grupo, desde, hasta, obtenerAntiguedad) {
    for (let indice = desde; indice < hasta; indice++) {
      const angulo = indice * Math.PI * 2 / 10;
      const radio = 30 + indice % 3 * 10;
      agregar(centro.latitud + Math.sin(angulo) * radio / 111195,
        centro.longitud + Math.cos(angulo) * radio / (111195 * Math.cos(centro.latitud * Math.PI / 180)), grupo, obtenerAntiguedad(indice));
    }
  }
  // Conserva las posiciones e identificadores de los primeros 50 del lote anterior.
  centros.slice(0, 4).forEach((centro, indice) => agregarGrupo(centro, indice + 1, 0, 10, () => 0));
  const [oeste, sur, este, norte] = ZONA_COBERTURA.bbox;
  function agregarAislados(limite, reservarCentros) {
    for (let latitud = sur + 0.0005; latitud < norte && puntos.length < limite; latitud += 0.00125) {
      for (let longitud = oeste + 0.0005; longitud < este && puntos.length < limite; longitud += 0.00125) {
        const candidato = {latitud, longitud};
        if (obtenerUnidadTerritorial(latitud, longitud)
            && puntos.every(punto => distanciaMetros(punto, candidato) > 230)
            && (!reservarCentros || centros.every(centro => distanciaMetros(centro, candidato) > 300))) {
          agregar(latitud, longitud, null, puntos.length < 50 ? 0 : (puntos.length - 290) * 15);
        }
      }
    }
  }
  agregarAislados(50, false);
  if (puntos.length !== 50) throw new Error('No se pudieron distribuir los primeros 50 puntos ficticios.');
  if (cantidad === 300) {
    const antiguedades = [indice => indice % 8, indice => 45 + indice % 31, indice => 8 + indice % 14,
      indice => 90 + indice % 61, indice => 22 + indice % 23, indice => indice % 4];
    centros.forEach((centro, indice) => agregarGrupo(centro, indice + 1, indice < 4 ? 10 : 0, CANTIDADES_POR_GRUPO[indice], antiguedades[indice]));
    agregarAislados(300, true);
  }
  if (puntos.length !== cantidad) throw new Error(`No se pudieron distribuir los ${cantidad} puntos ficticios.`);
  return puntos;
}
