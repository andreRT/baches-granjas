import {randomBytes as generarBytes, randomUUID as generarIdentificador} from 'node:crypto';
import {pathToFileURL as convertirRutaAUrl} from 'node:url';
import rutas from 'node:path';
import {abrirBaseDatos} from '../server/db.js';
import {configuracion} from '../server/config.js';
import {resumirContrasena} from '../server/security.js';
import {guardarFotografia, descartarFotografia} from '../server/photos.js';
import {crearAnalizador} from '../server/agrupamiento.js';
import {crearServicioConcentraciones} from '../server/concentraciones.js';
import {ESTADOS} from '../shared/domain.js';
import {localizarZonas} from '../server/zonas.js';
import {obtenerCalleCercana} from './calles-prueba.js';
import {CIUDADANOS_PRUEBA, obtenerCiudadanoPrueba, obtenerFotografiaPrueba} from './perfiles-prueba.js';
import {generarPuntosPrueba, CANTIDAD_PRUEBA, CANTIDAD_MAXIMA_PRUEBA, ID_CIUDADANO_PRUEBA} from './puntos-prueba-cluster.js';

function comprobarEntornoLocal() {
  if (process.env.NODE_ENV === 'production'
      || configuracion.motor === 'mysql' && !['127.0.0.1', 'localhost', '::1'].includes(process.env.MYSQL_SERVIDOR || '127.0.0.1')) {
    throw new Error('Los datos ficticios solo se permiten en una base local fuera de producción.');
  }
}

async function comprobarPropiedad(baseDatos, puntos) {
  const ciudadanos = [];
  for (const perfil of CIUDADANOS_PRUEBA) {
    const legados = perfil.id === ID_CIUDADANO_PRUEBA ? ['mariana.hernandez@example.com','cluster@pruebas.invalid'] : [];
    const correos = [perfil.correo, ...legados];
    const cuentas = await baseDatos.consultar(`SELECT id,nombre,correo,rol FROM usuarios WHERE id = ? OR correo IN (${correos.map(() => '?').join(',')})`, [perfil.id,...correos]);
    const ciudadano = cuentas[0];
    const identidadConocida = ciudadano && (ciudadano.nombre === perfil.nombre && [perfil.correo,...legados.filter(correo => correo !== 'cluster@pruebas.invalid')].includes(ciudadano.correo)
      || perfil.id === ID_CIUDADANO_PRUEBA && ciudadano.nombre === 'Ciudadano ficticio de prueba de clúster' && ciudadano.correo === 'cluster@pruebas.invalid');
    if (cuentas.length > 1 || ciudadano && (ciudadano.id !== perfil.id || !identidadConocida || ciudadano.rol !== 'ciudadano')) {
      throw new Error('Una cuenta reservada para la prueba ya está ocupada por otro registro.');
    }
    if (ciudadano) ciudadanos.push(ciudadano);
  }
  const existentes = [];
  for (const punto of puntos) {
    const registros = await baseDatos.consultar('SELECT id,folio,id_ciudadano,latitud,longitud,fecha_creacion FROM reportes WHERE id = ? OR folio IN (?,?)', [punto.id, punto.folio, punto.folio_anterior]);
    if (!registros.length) continue;
    const reporte = registros[0];
    const folioConocido = reporte.folio === punto.folio_anterior || new RegExp(`^GM-\\d{4}-${punto.folio.split('-')[2]}$`).test(reporte.folio);
    if (registros.length > 1 || reporte.id !== punto.id || !folioConocido || ![ID_CIUDADANO_PRUEBA,obtenerCiudadanoPrueba(punto.id).id].includes(reporte.id_ciudadano)) {
      throw new Error('Un identificador de la prueba está ocupado. No se modificará ese reporte.');
    }
    existentes.push(reporte);
  }
  return {ciudadanos, existentes};
}

async function prepararContrasenas() {
  return new Map(await Promise.all(CIUDADANOS_PRUEBA.map(async perfil => [perfil.id, await resumirContrasena(generarBytes(32).toString('hex'))])));
}

async function asegurarCiudadanos(transaccion, ciudadanos, resumenes, fechaMasAntigua) {
  const existentes = new Set(ciudadanos.map(ciudadano => ciudadano.id));
  for (const perfil of CIUDADANOS_PRUEBA) {
    if (!existentes.has(perfil.id)) await transaccion.ejecutar('INSERT INTO usuarios (id,nombre,correo,resumen_contrasena,rol,fecha_creacion) VALUES (?,?,?,?,?,?)',
      [perfil.id,perfil.nombre,perfil.correo,resumenes.get(perfil.id),'ciudadano',fechaMasAntigua]);
    else {
      await transaccion.ejecutar('UPDATE usuarios SET nombre = ?, correo = ? WHERE id = ?', [perfil.nombre,perfil.correo,perfil.id]);
      await transaccion.ejecutar('UPDATE usuarios SET fecha_creacion = ? WHERE id = ? AND fecha_creacion > ?', [fechaMasAntigua,perfil.id,fechaMasAntigua]);
    }
  }
}

async function validarDistribucion(puntos) {
  const distribucion = localizarZonas(await crearAnalizador()(puntos), puntos);
  const identificadores = distribucion.grupos.flatMap(grupo => grupo.ids_reportes);
  if (new Set(identificadores).size !== identificadores.length || identificadores.length + distribucion.cantidad_aislados !== puntos.length
      || distribucion.grupos.some(grupo => grupo.cantidad < 3 || grupo.cantidad !== grupo.ids_reportes.length)) {
    throw new Error('La distribución no conserva correctamente los reportes del lote.');
  }
  const cantidadesEsperadas = distribucion.grupos.map(grupo => grupo.cantidad).sort((primero, segundo) => primero - segundo);
  return {distribucion, cantidadesEsperadas};
}

export async function integrarDatosPrueba(baseDatos, cantidad = CANTIDAD_PRUEBA) {
  comprobarEntornoLocal();
  const puntos = generarPuntosPrueba(cantidad);
  const {existentes} = await comprobarPropiedad(baseDatos, generarPuntosPrueba(CANTIDAD_MAXIMA_PRUEBA));
  const porIdentificador = new Map(puntos.map(punto => [punto.id, punto]));
  if (existentes.some(reporte => !porIdentificador.has(reporte.id))) {
    throw new Error('El lote existente usa otra distribución o cantidad. Ejecuta datos:regenerar para reemplazar únicamente los datos ficticios.');
  }
  if (existentes.some(reporte => Math.abs(reporte.latitud - porIdentificador.get(reporte.id).latitud) > 1e-9
      || Math.abs(reporte.longitud - porIdentificador.get(reporte.id).longitud) > 1e-9)) {
    throw new Error('El lote existente usa otra distribución. Ejecuta datos:regenerar para reemplazar únicamente los datos ficticios.');
  }
  if (existentes.length === cantidad) return {creados: 0, existentes: cantidad};
  const identificadoresExistentes = new Set(existentes.map(reporte => reporte.id));
  const pendientes = puntos.filter(punto => !identificadoresExistentes.has(punto.id));
  const {distribucion, cantidadesEsperadas} = await validarDistribucion(puntos);
  const fotografias = [];
  try {
    for (const punto of pendientes) {
      fotografias.push({punto, nombre: await guardarFotografia({buffer: await obtenerFotografiaPrueba(punto.id)})});
    }
    const resumenes = await prepararContrasenas();
    const fecha = new Date().toISOString();
    const fechaMasAntigua = new Date(Date.parse(fecha) - Math.max(...puntos.map(punto => punto.antiguedad_dias)) * 86400000).toISOString();
    await baseDatos.transaccion(async transaccion => {
      const {ciudadanos, existentes: actuales} = await comprobarPropiedad(transaccion, puntos);
      if (actuales.length !== existentes.length || actuales.some(reporte => !identificadoresExistentes.has(reporte.id))) throw new Error('Otra ejecución cambió el lote. Vuelve a ejecutar el comando; no se duplicará.');
      await asegurarCiudadanos(transaccion, ciudadanos, resumenes, fechaMasAntigua);
      for (const {punto, nombre} of fotografias) {
        const ciudadano = obtenerCiudadanoPrueba(punto.id);
        const fechaReporte = new Date(Date.parse(fecha) - punto.antiguedad_dias * 86400000).toISOString();
        await transaccion.ejecutar(`INSERT INTO reportes
          (id,folio,id_ciudadano,id_ingeniero,tipo,descripcion,calle,entre_calles,colonia,alcaldia,codigo_postal,
           numero_exterior,referencias,correo_contacto,telefono,latitud,longitud,estado,fecha_creacion,fecha_actualizacion)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [punto.id, punto.folio, ciudadano.id, null,
          punto.tipo, `${punto.tipo === 'Socavón' ? 'Hundimiento' : 'Bache'} en la superficie de rodamiento sobre ${punto.calle}.`, punto.calle,
          punto.entre_calles, punto.colonia, 'Iztacalco', '08400', 'S/N',
          punto.referencias, ciudadano.correo,
          '0000000000', punto.latitud, punto.longitud, ESTADOS.PENDIENTE, fechaReporte, fechaReporte]);
        await transaccion.ejecutar('INSERT INTO fotografias (id,id_reporte,categoria,nombre_archivo,id_autor,fecha_creacion) VALUES (?,?,?,?,?,?)',
          [generarIdentificador(), punto.id, 'incidencia', nombre, ciudadano.id, fechaReporte]);
        await transaccion.ejecutar('INSERT INTO historial_reportes (id,id_reporte,estado_anterior,estado_nuevo,id_responsable,observaciones,fecha_creacion) VALUES (?,?,?,?,?,?,?)',
          [generarIdentificador(), punto.id, null, ESTADOS.PENDIENTE, ciudadano.id, 'Reporte registrado.', fechaReporte]);
      }
    });
  } catch (error) {
    await Promise.all(fotografias.map(({nombre}) => descartarFotografia(nombre)));
    throw error;
  }
  return {creados: pendientes.length, existentes: existentes.length, total_lote: cantidad, grupos_previstos: cantidadesEsperadas.length,
    reportes_por_grupo: cantidadesEsperadas, puntos_aislados: distribucion.cantidad_aislados};
}

// Cambia únicamente los ejemplos: conserva folios, fechas, ubicación, estado y avisos.
export async function actualizarEjemplosPrueba(baseDatos) {
  comprobarEntornoLocal();
  const puntos = generarPuntosPrueba(CANTIDAD_MAXIMA_PRUEBA);
  const {existentes} = await comprobarPropiedad(baseDatos, puntos);
  if (existentes.length !== CANTIDAD_PRUEBA) throw new Error(`Se requieren ${CANTIDAD_PRUEBA} reportes del lote para actualizar sus ejemplos.`);
  const anteriores = new Map(existentes.map(reporte => [reporte.id,reporte.id_ciudadano]));
  const fotografias = [], retiradas = new Set();
  const identificadoresCiudadanos = CIUDADANOS_PRUEBA.map(ciudadano => ciudadano.id);
  try {
    for (const reporte of existentes) fotografias.push({reporte,nombre:await guardarFotografia({buffer:await obtenerFotografiaPrueba(reporte.id)})});
    const resumenes = await prepararContrasenas();
    const fechaMasAntigua = existentes.map(reporte => reporte.fecha_creacion).sort()[0];
    await baseDatos.transaccion(async transaccion => {
      const {ciudadanos,existentes:actuales} = await comprobarPropiedad(transaccion, puntos);
      if (actuales.length !== existentes.length || actuales.some(reporte => anteriores.get(reporte.id) !== reporte.id_ciudadano)) throw new Error('Otra ejecución cambió el lote. Vuelve a ejecutar la actualización.');
      await asegurarCiudadanos(transaccion, ciudadanos, resumenes, fechaMasAntigua);
      for (const {reporte,nombre} of fotografias) {
        const ciudadano = obtenerCiudadanoPrueba(reporte.id);
        const evidencia = await transaccion.consultar("SELECT id,nombre_archivo,id_autor FROM fotografias WHERE id_reporte = ? AND categoria = 'incidencia'", [reporte.id]);
        if (evidencia.length > 1 || evidencia.some(fotografia => !identificadoresCiudadanos.includes(fotografia.id_autor))) throw new Error('La evidencia del lote contiene cambios ajenos a los ejemplos. No se reemplazará.');
        if (evidencia.length) {
          retiradas.add(evidencia[0].nombre_archivo);
          await transaccion.ejecutar('UPDATE fotografias SET nombre_archivo = ?, id_autor = ? WHERE id = ?', [nombre,ciudadano.id,evidencia[0].id]);
        } else await transaccion.ejecutar('INSERT INTO fotografias (id,id_reporte,categoria,nombre_archivo,id_autor,fecha_creacion) VALUES (?,?,?,?,?,?)',
          [generarIdentificador(),reporte.id,'incidencia',nombre,ciudadano.id,reporte.fecha_creacion]);
        await transaccion.ejecutar('UPDATE reportes SET id_ciudadano = ?, correo_contacto = ? WHERE id = ? AND id_ciudadano = ?', [ciudadano.id,ciudadano.correo,reporte.id,reporte.id_ciudadano]);
        await transaccion.ejecutar(`UPDATE historial_reportes SET id_responsable = ? WHERE id_reporte = ? AND estado_anterior IS NULL AND id_responsable IN (${identificadoresCiudadanos.map(() => '?').join(',')})`,
          [ciudadano.id,reporte.id,...identificadoresCiudadanos]);
      }
    });
  } catch (error) {
    await Promise.all(fotografias.map(({nombre}) => descartarFotografia(nombre)));
    throw error;
  }
  for (const nombre of retiradas) if (/^(cloudinary:)?[0-9a-f-]{36}\.webp$/i.test(nombre) && !await baseDatos.obtener('SELECT id FROM fotografias WHERE nombre_archivo = ? LIMIT 1', [nombre])) await descartarFotografia(nombre);
  return {actualizados:existentes.length, ciudadanos:CIUDADANOS_PRUEBA.length, fotografias_distintas:5};
}

export async function eliminarDatosPrueba(baseDatos) {
  comprobarEntornoLocal();
  const nombresFotografias = new Set();
  let cantidad = 0;
  await baseDatos.transaccion(async transaccion => {
    // Revisa también los identificadores de lotes anteriores más grandes.
    const {ciudadanos, existentes} = await comprobarPropiedad(transaccion, generarPuntosPrueba(CANTIDAD_MAXIMA_PRUEBA));
    for (const reporte of existentes) {
      for (const fotografia of await transaccion.consultar('SELECT nombre_archivo FROM fotografias WHERE id_reporte = ?', [reporte.id])) {
        nombresFotografias.add(fotografia.nombre_archivo);
      }
      const notificaciones = await transaccion.consultar('SELECT id FROM notificaciones WHERE id_reporte = ?', [reporte.id]);
      for (const notificacion of notificaciones) {
        await transaccion.ejecutar('DELETE FROM correos_pendientes WHERE id_notificacion = ?', [notificacion.id]);
        await transaccion.ejecutar('DELETE FROM notificaciones_concentracion WHERE id_notificacion = ?', [notificacion.id]);
        await transaccion.ejecutar('DELETE FROM notificaciones WHERE id = ?', [notificacion.id]);
      }
      await transaccion.ejecutar('DELETE FROM fotografias WHERE id_reporte = ?', [reporte.id]);
      await transaccion.ejecutar('DELETE FROM historial_reportes WHERE id_reporte = ?', [reporte.id]);
      await transaccion.ejecutar('DELETE FROM reportes WHERE id = ? AND folio = ? AND id_ciudadano = ?', [reporte.id, reporte.folio, reporte.id_ciudadano]);
    }
    cantidad = existentes.length;
    for (const ciudadano of ciudadanos) {
      const referencias = await transaccion.obtener(`SELECT
        (SELECT COUNT(*) FROM reportes WHERE id_ciudadano = ? OR id_ingeniero = ?)
        + (SELECT COUNT(*) FROM fotografias WHERE id_autor = ?)
        + (SELECT COUNT(*) FROM historial_reportes WHERE id_responsable = ?)
        + (SELECT COUNT(*) FROM notificaciones WHERE id_usuario = ?)
        + (SELECT COUNT(*) FROM sesiones WHERE id_usuario = ?) AS cantidad`, Array(6).fill(ciudadano.id));
      if (!Number(referencias.cantidad)) await transaccion.ejecutar('DELETE FROM usuarios WHERE id = ?', [ciudadano.id]);
    }
  });
  for (const nombre of nombresFotografias) {
    if (/^(cloudinary:)?[0-9a-f-]{36}\.webp$/i.test(nombre) && !await baseDatos.obtener('SELECT id FROM fotografias WHERE nombre_archivo = ? LIMIT 1', [nombre])) {
      await descartarFotografia(nombre);
    }
  }
  return {eliminados: cantidad};
}

export async function regenerarDatosPrueba(baseDatos, cantidad = CANTIDAD_PRUEBA) {
  comprobarEntornoLocal();
  await validarDistribucion(generarPuntosPrueba(cantidad));
  const limpieza = await eliminarDatosPrueba(baseDatos);
  await baseDatos.transaccion(async transaccion => {
    for (const zona of await transaccion.consultar('SELECT id,nombre_zona,latitud,longitud FROM concentraciones')) {
      if (!/^(Sector ficticio|Zona ficticia|Punto ficticio)/i.test(zona.nombre_zona)) continue;
      const calle = obtenerCalleCercana(zona.latitud, zona.longitud);
      if (!calle) continue;
      const nombre = `${calle} · Granjas México`;
      await transaccion.ejecutar('UPDATE concentraciones SET nombre_zona = ? WHERE id = ?', [nombre, zona.id]);
      for (const aviso of await transaccion.consultar('SELECT n.id,n.mensaje FROM notificaciones n JOIN notificaciones_concentracion nc ON nc.id_notificacion=n.id WHERE nc.id_concentracion = ?', [zona.id])) {
        await transaccion.ejecutar('UPDATE notificaciones SET mensaje = ? WHERE id = ?', [aviso.mensaje.replaceAll(zona.nombre_zona, nombre), aviso.id]);
      }
    }
  });
  const servicio = crearServicioConcentraciones(baseDatos);
  try {
    await servicio.solicitarActualizacion();
    const estado = await servicio.obtenerEstado();
    if (estado.error) throw new Error(`Se retiró el lote anterior, pero no se pudo actualizar el análisis: ${estado.error}`);
  } finally {await servicio.detener();}
  return {...await integrarDatosPrueba(baseDatos, cantidad), reemplazados: limpieza.eliminados};
}

async function ejecutarComando() {
  const accion = process.argv[2];
  if (!['generar', 'eliminar', 'regenerar', 'actualizar'].includes(accion)) throw new Error('Utiliza npm run datos:prueba, datos:regenerar, datos:actualizar o datos:limpiar.');
  comprobarEntornoLocal();
  const baseDatos = await abrirBaseDatos();
  const servicio = crearServicioConcentraciones(baseDatos);
  try {
    const resultado = await (accion === 'generar' ? integrarDatosPrueba(baseDatos, Number(process.argv[3] || CANTIDAD_PRUEBA))
      : accion === 'regenerar' ? regenerarDatosPrueba(baseDatos, Number(process.argv[3] || CANTIDAD_PRUEBA))
      : accion === 'actualizar' ? actualizarEjemplosPrueba(baseDatos) : eliminarDatosPrueba(baseDatos));
    console.log(JSON.stringify(resultado, null, 2));
    await servicio.solicitarActualizacion();
    const estado = await servicio.obtenerEstado();
    if (estado.error) throw new Error(`Los datos se guardaron, pero el análisis no se actualizó: ${estado.error}`);
    console.log(`Mapa actualizado: ${estado.grupos.length} concentraciones y ${estado.cantidad_aislados} puntos aislados.`);
  } finally {
    await servicio.detener();
    await baseDatos.cerrar();
  }
}

if (process.argv[1] && convertirRutaAUrl(rutas.resolve(process.argv[1])).href === import.meta.url) {
  await ejecutarComando().catch(error => {console.error(error.message); process.exitCode = 1;});
}
