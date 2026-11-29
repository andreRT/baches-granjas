// Reviso las fotos de los reportes y las preparo para guardarlas.

import procesadorImagenes from './imagenes.js';
import { randomUUID as generarIdentificador } from 'node:crypto';
import { configuracion } from './config.js';
import { ErrorHttp } from './security.js';
import {crearAlmacenFotografias, crearAlmacenCloudinary, interpretarFotografia} from './almacenamiento.js';
let nube;
const obtenerNube = () => nube ||= crearAlmacenCloudinary({cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
  api_key:process.env.CLOUDINARY_API_KEY,api_secret:process.env.CLOUDINARY_API_SECRET,carpeta:process.env.CLOUDINARY_CARPETA || 'baches-granjas'});
const almacen = crearAlmacenFotografias({carpetaLocal:configuracion.carpetaFotografias,
  proveedor:process.env.ALMACENAMIENTO_FOTOGRAFIAS || 'local',obtenerNube});
export const leerFotografia = referencia => almacen.leer(referencia);
export const guardarFotografiaRestaurada = (referencia,contenido,destino) => almacen.guardar(interpretarFotografia(referencia).nombre,contenido,destino);
export function verificarAlmacenamientoFotografias() {
  if (process.env.ALMACENAMIENTO_FOTOGRAFIAS === 'cloudinary') obtenerNube();
  if (configuracion.produccion && process.env.RENDER && process.env.ALMACENAMIENTO_FOTOGRAFIAS !== 'cloudinary') throw new Error('Configura Cloudinary: el disco local de Render no es persistente.');
}
async function guardarFotografia(archivo) {
  if (!archivo) throw new ErrorHttp(400, "Adjunta una fotografía en formato JPG, PNG o WebP (máximo 5 MB).");
  let contenido;
  try {
    const entrada = procesadorImagenes(archivo.buffer, {
      limitInputPixels: 40_000_000,
      failOn: 'error'
    });
    const metadatos = await entrada.metadata();
    if (!["jpeg", "png", "webp"].includes(metadatos.format) || (metadatos.pages || 1) > 1) throw new Error("Formato no permitido");
    // Decodifica y vuelve a codificar la imagen para retirar metadatos y el nombre original.
    contenido = await entrada.rotate().resize(1800, 1800, {
      fit: "inside",
      withoutEnlargement: true
    }).webp({
      quality: 85
    }).toBuffer();
  } catch {
    throw new ErrorHttp(400, "No se pudo leer la fotografía. Utiliza un archivo JPG, PNG o WebP válido.");
  }
  return almacen.guardar(`${generarIdentificador()}.webp`,contenido);
}
export { guardarFotografia };
async function descartarFotografia(nombreArchivo) {
  if (nombreArchivo) await almacen.eliminar(nombreArchivo);
}
export { descartarFotografia };
