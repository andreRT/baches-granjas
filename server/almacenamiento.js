// Guardo y recupero las fotos en la computadora o en Cloudinary.

import {mkdir as crearDirectorio, readFile as leerArchivo, writeFile as escribirArchivo, unlink as eliminarArchivo} from 'node:fs/promises';
import rutas from 'node:path';
import {v2 as clienteCloudinary} from 'cloudinary';
import {ErrorHttp} from './security.js';

export function interpretarFotografia(referencia) {
  const coincidencia = /^(cloudinary:)?([a-zA-Z0-9-]+\.webp)$/.exec(referencia || '');
  if (!coincidencia) throw new ErrorHttp(400,'La referencia de la fotografía no es válida.');
  return {proveedor:coincidencia[1] ? 'cloudinary' : 'local', nombre:coincidencia[2]};
}

export function crearAlmacenCloudinary(configuracion, {cliente = clienteCloudinary, solicitar = fetch} = {}) {
  const {cloud_name:nube,api_key:clave,api_secret:secreto,carpeta = 'baches-granjas'} = configuracion;
  if (!/^[a-zA-Z0-9_-]+$/.test(nube || '') || !clave || !secreto || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(carpeta)) {
    throw new ErrorHttp(503,'Falta configurar el almacenamiento de fotografías en el servidor.');
  }
  const credenciales = {cloud_name:nube,api_key:clave,api_secret:secreto,signature_algorithm:'sha256'};
  const identificador = nombre => `${carpeta}/${interpretarFotografia(nombre).nombre.slice(0,-5)}`;
  async function leer(nombre) {
    try {
      const direccion = cliente.utils.private_download_url(identificador(nombre),'webp',{
        ...credenciales,type:'authenticated',expires_at:Math.floor(Date.now()/1000)+60,attachment:false
      });
      const respuesta = await solicitar(direccion,{signal:AbortSignal.timeout(20000),redirect:'error'});
      if (respuesta.status === 404) throw new ErrorHttp(404,'No se encontró la fotografía.');
      if (!respuesta.ok || Number(respuesta.headers.get('content-length') || 0) > 10*1024*1024) throw new Error('Descarga fallida');
      const contenido = Buffer.from(await respuesta.arrayBuffer());
      if (contenido.length > 10*1024*1024 || contenido.toString('ascii',0,4) !== 'RIFF' || contenido.toString('ascii',8,12) !== 'WEBP') throw new Error('Imagen no válida');
      return contenido;
    } catch (error) {
      if (error instanceof ErrorHttp && error.status === 404) throw error;
      throw new ErrorHttp(503,'No se pudo recuperar la fotografía. Intenta de nuevo.');
    }
  }
  return {
    leer,
    async guardar(nombre,contenido) {
      try {
        const resultado = await new Promise((resolver,rechazar) => {
          const flujo = cliente.uploader.upload_stream({...credenciales,resource_type:'image',type:'authenticated',
            public_id:identificador(nombre),format:'webp',overwrite:false,timeout:20000},
          (error,valor) => error ? rechazar(error) : resolver(valor));
          flujo.on('error',rechazar);
          flujo.end(contenido);
        });
        if (resultado?.public_id !== identificador(nombre) || resultado.type !== 'authenticated') throw new Error('Respuesta no válida');
        if (resultado.existing && !(await leer(nombre)).equals(contenido)) throw new Error('La imagen existente es diferente');
      } catch {throw new ErrorHttp(503,'No se pudo guardar la fotografía en la nube. Intenta de nuevo.');}
    },
    async eliminar(nombre) {
      try {
        const resultado = await cliente.uploader.destroy(identificador(nombre),{...credenciales,resource_type:'image',type:'authenticated',invalidate:true,timeout:20000});
        if (!['ok','not found'].includes(resultado?.result)) throw new Error('Eliminación fallida');
      } catch {throw new ErrorHttp(503,'No se pudo eliminar la fotografía de la nube. Intenta de nuevo.');}
    }
  };
}

export function crearAlmacenFotografias({carpetaLocal,proveedor = 'local',obtenerNube}) {
  if (!['local','cloudinary'].includes(proveedor)) throw new Error('ALMACENAMIENTO_FOTOGRAFIAS debe ser local o cloudinary.');
  return {
    async guardar(nombre,contenido,destino = proveedor) {
      nombre = interpretarFotografia(nombre).nombre;
      if (destino === 'cloudinary') {
        await obtenerNube().guardar(nombre,contenido);
        return `cloudinary:${nombre}`;
      }
      if (destino !== 'local') throw new Error('Almacenamiento de fotografías no válido.');
      await crearDirectorio(carpetaLocal,{recursive:true});
      const ubicacion = rutas.join(carpetaLocal,nombre);
      try {await escribirArchivo(ubicacion,contenido,{flag:'wx'});}
      catch (error) {if (error.code !== 'EEXIST' || !(await leerArchivo(ubicacion)).equals(contenido)) throw error;}
      return nombre;
    },
    async leer(referencia) {
      const {nombre,proveedor:origen} = interpretarFotografia(referencia);
      if (origen === 'cloudinary') return obtenerNube().leer(nombre);
      try {return await leerArchivo(rutas.join(carpetaLocal,nombre));}
      catch (error) {if (error.code === 'ENOENT') throw new ErrorHttp(404,'No se encontró la fotografía.'); throw error;}
    },
    async eliminar(referencia) {
      const {nombre,proveedor:origen} = interpretarFotografia(referencia);
      if (origen === 'cloudinary') return obtenerNube().eliminar(nombre);
      try {await eliminarArchivo(rutas.join(carpetaLocal,nombre));}
      catch (error) {if (error.code !== 'ENOENT') throw error;}
    }
  };
}
