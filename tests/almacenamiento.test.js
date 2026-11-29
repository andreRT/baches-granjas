import prueba from 'node:test';
import verificar from 'node:assert/strict';
import {Writable as FlujoEscritura} from 'node:stream';
import {mkdtemp as crearCarpeta, rm as eliminarCarpeta, readdir as listarArchivos} from 'node:fs/promises';
import rutas from 'node:path';
import sistema from 'node:os';
import procesadorImagenes from '../server/imagenes.js';
import {crearAlmacenCloudinary,crearAlmacenFotografias,interpretarFotografia} from '../server/almacenamiento.js';

prueba('la nube conserva las fotos privadas y lee las locales durante la migración', async contexto => {
  const carpeta = await crearCarpeta(rutas.join(sistema.tmpdir(),'granjas-almacenamiento-'));
  contexto.after(async () => {
    verificar.ok(carpeta.startsWith(rutas.join(sistema.tmpdir(),'granjas-almacenamiento-')));
    await eliminarCarpeta(carpeta,{recursive:true,force:true});
  });
  const imagen = await procesadorImagenes({create:{width:10,height:10,channels:3,background:'#567856'}}).webp().toBuffer();
  const guardadas = new Map(), opcionesSubida = [], opcionesLectura = [], opcionesBorrado = [];
  const cliente = {
    uploader:{
      upload_stream(opciones,alTerminar) {
        opcionesSubida.push(opciones);
        const partes = [];
        return new FlujoEscritura({write(parte,_,continuar) {partes.push(parte);continuar();}, final(continuar) {
          const existente = guardadas.has(opciones.public_id);
          if (!existente) guardadas.set(opciones.public_id,Buffer.concat(partes));
          alTerminar(null,{public_id:opciones.public_id,type:opciones.type,existing:existente});
          continuar();
        }});
      },
      async destroy(identificador,opciones) {
        opcionesBorrado.push(opciones);
        return {result:guardadas.delete(identificador) ? 'ok' : 'not found'};
      }
    },
    utils:{private_download_url(identificador,formato,opciones) {
      opcionesLectura.push({formato,...opciones});
      return `https://api.cloudinary.com/descargar/${identificador}`;
    }}
  };
  const nube = crearAlmacenCloudinary({cloud_name:'nube-local',api_key:'clave-local',api_secret:'secreto-local'}, {cliente,
    solicitar:async direccion => {
      const identificador = direccion.split('/descargar/')[1];
      return guardadas.has(identificador) ? new Response(guardadas.get(identificador)) : new Response('',{status:404});
    }});
  const local = crearAlmacenFotografias({carpetaLocal:carpeta});
  const nombre = '50cfaed4-4559-44cb-a97c-63e43d68c506.webp';
  await local.guardar(nombre,imagen);
  const almacen = crearAlmacenFotografias({carpetaLocal:carpeta,proveedor:'cloudinary',obtenerNube:() => nube});
  verificar.deepEqual(await almacen.leer(nombre),imagen,'las referencias anteriores continúan funcionando');
  const referencia = await almacen.guardar(nombre,imagen);
  verificar.equal(referencia,`cloudinary:${nombre}`);
  verificar.deepEqual(await almacen.leer(referencia),imagen);
  verificar.deepEqual(await listarArchivos(carpeta),[nombre]);
  for (const opciones of opcionesSubida) {
    verificar.equal(opciones.type,'authenticated');
    verificar.equal(opciones.overwrite,false);
    verificar.equal(opciones.resource_type,'image');
  }
  verificar.ok(opcionesLectura.every(opciones => opciones.type === 'authenticated' && opciones.expires_at <= Date.now()/1000+61));
  verificar.equal(await almacen.guardar(nombre,imagen),referencia,'repetir una migración no duplica el archivo');
  await verificar.rejects(almacen.guardar(nombre,Buffer.from('contenido distinto')),error => error.status === 503);
  await almacen.eliminar(referencia);
  await almacen.eliminar(referencia);
  verificar.equal(opcionesBorrado[0].type,'authenticated');
  await verificar.rejects(almacen.leer(referencia),error => error.status === 404);
  verificar.deepEqual(await local.leer(nombre),imagen,'la copia local se conserva');
});

prueba('rechaza rutas y respuestas de nube inválidas sin exponer secretos', async () => {
  for (const referencia of ['../secreto.webp','cloudinary:../../foto.webp','https://otro-servidor/foto.webp','foto.png']) {
    verificar.throws(() => interpretarFotografia(referencia),error => error.status === 400);
  }
  verificar.throws(() => crearAlmacenCloudinary({}),error => error.status === 503);
  const nube = crearAlmacenCloudinary({cloud_name:'nube-local',api_key:'clave',api_secret:'secreto'}, {
    cliente:{utils:{private_download_url:() => 'https://api.cloudinary.com/imagen'}},
    solicitar:async () => new Response('<html>error interno con secreto</html>')
  });
  await verificar.rejects(nube.leer('foto.webp'),error => error.status === 503 && !error.message.includes('secreto'));
});
