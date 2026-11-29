// Calculo las distancias entre las ubicaciones de los reportes.

export function distanciaMetros(primero, segundo) {
  const radianes = grados => grados * Math.PI / 180;
  const diferenciaLatitud = radianes(segundo.latitud - primero.latitud);
  const diferenciaLongitud = radianes(segundo.longitud - primero.longitud);
  const valor = Math.sin(diferenciaLatitud / 2) ** 2
    + Math.cos(radianes(primero.latitud)) * Math.cos(radianes(segundo.latitud)) * Math.sin(diferenciaLongitud / 2) ** 2;
  return 12742017.6 * Math.asin(Math.sqrt(Math.min(1, valor)));
}
