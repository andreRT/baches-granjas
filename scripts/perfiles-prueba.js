import {readFile as leerArchivo} from 'node:fs/promises';

const perfiles = [
  ['Mariana Hernández López','mariana.hernandez'], ['José Luis Ramírez Soto','jose.ramirez'],
  ['Ana Sofía García Pérez','ana.garcia'], ['Carlos Alberto López Ruiz','carlos.lopez'],
  ['Lucía Martínez Torres','lucia.martinez'], ['Miguel Ángel Sánchez Díaz','miguel.sanchez'],
  ['Daniela Cruz Flores','daniela.cruz'], ['Fernando Morales Reyes','fernando.morales'],
  ['Valeria Jiménez Castro','valeria.jimenez'], ['Ricardo Mendoza Vargas','ricardo.mendoza'],
  ['Gabriela Ortiz Navarro','gabriela.ortiz'], ['Alejandro Romero Silva','alejandro.romero'],
  ['Paola Gutiérrez Luna','paola.gutierrez'], ['Jorge Eduardo Rojas Vega','jorge.rojas'],
  ['Natalia Flores Aguilar','natalia.flores'], ['Sergio Castillo Méndez','sergio.castillo'],
  ['Fernanda Salazar Núñez','fernanda.salazar'], ['Diego Herrera Campos','diego.herrera'],
  ['Adriana Vázquez León','adriana.vazquez'], ['Óscar Daniel Reyes Molina','oscar.reyes']
];
export const CIUDADANOS_PRUEBA = Object.freeze(perfiles.map(([nombre, correo], indice) => Object.freeze({
  id:`4d9e0110-33b1-4b74-93f3-${100000000000 + indice}`, nombre, correo:`${correo}@ejemplo.com`
})));

export function numeroReportePrueba(identificador) {
  if (!/^4d9e0110-33b1-4b74-93f3-\d{12}$/.test(identificador)) throw new Error('El reporte no pertenece al lote de ejemplos.');
  const numero = Number(identificador.slice(-12));
  if (numero < 1 || numero > 1000) throw new Error('El reporte no pertenece al lote de ejemplos.');
  return numero;
}

export function obtenerCiudadanoPrueba(identificador) {
  return CIUDADANOS_PRUEBA[(numeroReportePrueba(identificador) - 1) % CIUDADANOS_PRUEBA.length];
}

const fotografias = new Map();
export async function obtenerFotografiaPrueba(identificador) {
  const posicion = numeroReportePrueba(identificador) - 1;
  const numero = (posicion + Math.floor(posicion / CIUDADANOS_PRUEBA.length)) % 5 + 1;
  if (!fotografias.has(numero)) fotografias.set(numero, leerArchivo(new URL(`./datos/fotografias/bache-${numero}.png`, import.meta.url)));
  return fotografias.get(numero);
}
