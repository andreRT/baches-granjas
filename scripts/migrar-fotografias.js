// Paso las fotos guardadas en la computadora a Cloudinary.

import {abrirBaseDatos} from '../server/db.js';
import {leerFotografia,guardarFotografiaRestaurada} from '../server/photos.js';
import {interpretarFotografia} from '../server/almacenamiento.js';

export async function migrarFotografias(baseDatos,{alAvanzar = () => {}} = {}) {
  const fotografias = await baseDatos.consultar('SELECT DISTINCT nombre_archivo FROM fotografias ORDER BY nombre_archivo');
  let migradas = 0;
  for (const fotografia of fotografias) {
    const original = fotografia.nombre_archivo;
    if (interpretarFotografia(original).proveedor === 'cloudinary') continue;
    const contenido = await leerFotografia(original);
    const referencia = await guardarFotografiaRestaurada(original,contenido,'cloudinary');
    // Se verifica la copia antes de cambiar la referencia. La copia local se conserva.
    if (!(await leerFotografia(referencia)).equals(contenido)) throw new Error('La copia en la nube no coincide con la fotografía original.');
    await baseDatos.ejecutar('UPDATE fotografias SET nombre_archivo = ? WHERE nombre_archivo = ?', [referencia,original]);
    migradas++;
    alAvanzar(migradas);
  }
  return {migradas,ya_en_nube:fotografias.length-migradas};
}

if (process.argv[1]?.replaceAll('\\','/').endsWith('/scripts/migrar-fotografias.js')) {
  const baseDatos = await abrirBaseDatos();
  try {
    const resultado = await migrarFotografias(baseDatos,{alAvanzar:cantidad => {
      if (cantidad % 10 === 0) console.log(`${cantidad} fotografías copiadas y verificadas.`);
    }});
    console.log(JSON.stringify(resultado));
  } finally {await baseDatos.cerrar();}
}
