import prueba from 'node:test';
import verificar from 'node:assert/strict';
import {mkdtemp as crearCarpetaTemporal, rm as eliminarCarpeta, readdir as listarArchivos, access as comprobarArchivo, readFile as leerArchivo} from 'node:fs/promises';
import sistemaOperativo from 'node:os';
import rutas from 'node:path';
import {randomUUID as generarIdentificador, createHash as crearResumen} from 'node:crypto';
import procesadorImagenes from '../server/imagenes.js';

const carpetaTemporal = await crearCarpetaTemporal(rutas.join(sistemaOperativo.tmpdir(), 'granjas-datos-prueba-'));
process.env.MOTOR_BASE_DATOS = 'sqlite';
process.env.RUTA_SQLITE = rutas.join(carpetaTemporal, 'pruebas.sqlite');
process.env.CARPETA_FOTOGRAFIAS = rutas.join(carpetaTemporal, 'fotografias');
process.env.NODE_ENV = 'test';
process.env.ALMACENAMIENTO_FOTOGRAFIAS = 'local';
const {abrirBaseDatos} = await import('../server/db.js');
const {integrarDatosPrueba, eliminarDatosPrueba, regenerarDatosPrueba, actualizarEjemplosPrueba} = await import('../scripts/datos-prueba-cluster.js');
const {CIUDADANOS_PRUEBA, obtenerFotografiaPrueba} = await import('../scripts/perfiles-prueba.js');
const {generarPuntosPrueba, ID_CIUDADANO_PRUEBA} = await import('../scripts/puntos-prueba-cluster.js');
const {crearServicioConcentraciones} = await import('../server/concentraciones.js');
const {resumirContrasena} = await import('../server/security.js');
const {guardarFotografia} = await import('../server/photos.js');
const {crearNotificacion} = await import('../server/notifications.js');

prueba('reduce el lote de 1000 a 200 sin tocar reportes, cuentas o fotos ajenos', async contexto => {
  const baseDatos = await abrirBaseDatos();
  const servicio = crearServicioConcentraciones(baseDatos);
  contexto.after(async () => {
    await servicio.detener();
    await baseDatos.cerrar();
    verificar.ok(carpetaTemporal.startsWith(rutas.join(sistemaOperativo.tmpdir(), 'granjas-datos-prueba-')));
    await eliminarCarpeta(carpetaTemporal, {recursive: true, force: true});
  });
  const fecha = new Date().toISOString();
  const idCiudadano = generarIdentificador(), idAdministracion = generarIdentificador();
  const resumen = await resumirContrasena('ClaveTemporal!2026');
  for (const [id, rol] of [[idCiudadano, 'ciudadano'], [idAdministracion, 'administracion']]) {
    await baseDatos.ejecutar('INSERT INTO usuarios VALUES (?,?,?,?,?,?)', [id, 'Cuenta que debe conservarse', `${rol}@conservar.invalid`, resumen, rol, fecha]);
  }
  const idReporte = generarIdentificador();
  const parametrosReporte = [idReporte, 'CONSERVAR-001', idCiudadano, null, 'Bache', 'Reporte anterior al lote', 'Calle existente', 'Cruces existentes', 'Granjas México I', 'Iztacalco', '08400', 'S/N', 'Referencia existente', 'ciudadano@conservar.invalid', '0000000000', 19.4, -99.105, 'Finalizado', fecha, fecha];
  const sentenciaReporte = 'INSERT INTO reportes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
  await baseDatos.ejecutar(sentenciaReporte, parametrosReporte);
  const imagen = await procesadorImagenes({create: {width: 10, height: 10, channels: 3, background: '#334455'}}).png().toBuffer();
  const fotografiaOriginal = await guardarFotografia({buffer: imagen});
  await baseDatos.ejecutar('INSERT INTO fotografias VALUES (?,?,?,?,?,?)', [generarIdentificador(), idReporte, 'incidencia', fotografiaOriginal, idCiudadano, fecha]);
  await baseDatos.ejecutar('INSERT INTO historial_reportes VALUES (?,?,?,?,?,?,?)', [generarIdentificador(), idReporte, null, 'Finalizado', idCiudadano, 'Historial que debe conservarse', fecha]);
  await crearNotificacion(baseDatos, idAdministracion, {id: idReporte}, 'Aviso que debe conservarse', fecha);

  const carga = await integrarDatosPrueba(baseDatos, 50);
  verificar.equal(carga.creados, 50);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM reportes')).cantidad, 51);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM fotografias')).cantidad, 51);
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length, 51);
  await servicio.solicitarActualizacion();
  const estado = await servicio.obtenerEstado();
  verificar.equal(estado.error, null);
  verificar.deepEqual(estado.grupos.map(grupo => grupo.cantidad).sort(), [10,10,10,10]);
  verificar.equal(estado.cantidad_aislados, 10);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad, 4);
  // Simula el lote anterior para comprobar su migración por identidad y folios exactos.
  await baseDatos.ejecutar('UPDATE usuarios SET nombre = ?, correo = ? WHERE id = ?', ['Ciudadano ficticio de prueba de clúster', 'cluster@pruebas.invalid', ID_CIUDADANO_PRUEBA]);
  for (const punto of generarPuntosPrueba(50)) await baseDatos.ejecutar('UPDATE reportes SET folio = ? WHERE id = ?', [punto.folio_anterior, punto.id]);

  await baseDatos.ejecutar('UPDATE reportes SET descripcion = ? WHERE id = ?', ['Edición que no debe sobrescribirse al repetir', generarPuntosPrueba()[0].id]);
  const fechaAnterior = (await baseDatos.obtener('SELECT fecha_creacion FROM reportes WHERE id = ?', [generarPuntosPrueba()[0].id])).fecha_creacion;
  const ampliacion = await integrarDatosPrueba(baseDatos, 300);
  verificar.equal(ampliacion.creados, 250);
  verificar.equal(ampliacion.existentes, 50);
  verificar.equal(ampliacion.total_lote, 300);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM reportes')).cantidad, 301);
  verificar.equal((await baseDatos.obtener('SELECT fecha_creacion FROM reportes WHERE id = ?', [generarPuntosPrueba()[0].id])).fecha_creacion, fechaAnterior);
  const fechas = await baseDatos.obtener(`SELECT MIN(fecha_creacion) AS primera, MAX(fecha_creacion) AS ultima, COUNT(DISTINCT fecha_creacion) AS diferentes FROM reportes WHERE id_ciudadano IN (${CIUDADANOS_PRUEBA.map(() => '?').join(',')})`, CIUDADANOS_PRUEBA.map(ciudadano => ciudadano.id));
  verificar.ok(Date.parse(fechas.ultima) - Date.parse(fechas.primera) >= 90 * 86400000);
  verificar.ok(fechas.diferentes > 30);
  verificar.deepEqual(await integrarDatosPrueba(baseDatos, 300), {creados: 0, existentes: 300});
  await verificar.rejects(integrarDatosPrueba(baseDatos), /otra distribución/);
  verificar.equal((await baseDatos.obtener('SELECT descripcion FROM reportes WHERE id = ?', [generarPuntosPrueba()[0].id])).descripcion, 'Edición que no debe sobrescribirse al repetir');
  await servicio.solicitarActualizacion();
  const estadoAmpliado = await servicio.obtenerEstado();
  verificar.deepEqual(estadoAmpliado.grupos.map(grupo => grupo.cantidad).sort((primero, segundo) => primero - segundo), [20,40,50,50,60,60]);
  verificar.equal(estadoAmpliado.cantidad_aislados, 20);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad, 10);
  await servicio.solicitarActualizacion();
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad, 10);
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length, 301);

  const regeneracion = await regenerarDatosPrueba(baseDatos, 1000);
  verificar.equal(regeneracion.reemplazados, 300);
  verificar.equal(regeneracion.creados, 1000);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM reportes')).cantidad, 1001);
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length, 1001);
  verificar.deepEqual(await integrarDatosPrueba(baseDatos, 1000), {creados: 0, existentes: 1000});
  await verificar.rejects(integrarDatosPrueba(baseDatos), /otra distribución o cantidad/);
  const reduccion = await regenerarDatosPrueba(baseDatos);
  verificar.equal(reduccion.reemplazados, 1000);
  verificar.equal(reduccion.creados, 200);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM reportes')).cantidad, 201);
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length, 201);
  verificar.deepEqual(await integrarDatosPrueba(baseDatos), {creados: 0, existentes: 200});
  const puntoAnterior = generarPuntosPrueba()[0];
  await baseDatos.ejecutar('UPDATE reportes SET latitud = ? WHERE id = ?', [puntoAnterior.latitud + .00005, puntoAnterior.id]);
  await verificar.rejects(integrarDatosPrueba(baseDatos), /otra distribución/);
  await baseDatos.ejecutar('UPDATE reportes SET latitud = ? WHERE id = ?', [puntoAnterior.latitud, puntoAnterior.id]);
  const identificadores = generarPuntosPrueba().map(punto => punto.id);
  const seleccion = identificadores.map(() => '?').join(',');
  const datosConservados = () => baseDatos.consultar(`SELECT id,folio,latitud,longitud,fecha_creacion,fecha_actualizacion,estado,id_ingeniero FROM reportes WHERE id IN (${seleccion}) ORDER BY id`, identificadores);
  const antes = await datosConservados();
  const fotosAnteriores = await baseDatos.consultar(`SELECT id,nombre_archivo,fecha_creacion FROM fotografias WHERE id_reporte IN (${seleccion}) ORDER BY id`, identificadores);
  // Recrea la identidad única anterior para verificar la migración sin regenerar los reportes.
  await baseDatos.ejecutar(`UPDATE reportes SET id_ciudadano = ?, correo_contacto = ? WHERE id IN (${seleccion})`, [ID_CIUDADANO_PRUEBA,'mariana.hernandez@example.com',...identificadores]);
  await baseDatos.ejecutar(`UPDATE fotografias SET id_autor = ? WHERE id_reporte IN (${seleccion})`, [ID_CIUDADANO_PRUEBA,...identificadores]);
  await baseDatos.ejecutar(`UPDATE historial_reportes SET id_responsable = ? WHERE id_reporte IN (${seleccion})`, [ID_CIUDADANO_PRUEBA,...identificadores]);
  await baseDatos.ejecutar('UPDATE usuarios SET correo = ? WHERE id = ?', ['mariana.hernandez@example.com',ID_CIUDADANO_PRUEBA]);
  for (const ciudadano of CIUDADANOS_PRUEBA.slice(1)) await baseDatos.ejecutar('DELETE FROM usuarios WHERE id = ?', [ciudadano.id]);
  verificar.deepEqual(await actualizarEjemplosPrueba(baseDatos), {actualizados:200,ciudadanos:20,fotografias_distintas:5});
  verificar.deepEqual(await datosConservados(), antes);
  const ciudadanos = await baseDatos.consultar(`SELECT u.id,u.nombre,u.correo,COUNT(*) AS cantidad FROM reportes r JOIN usuarios u ON u.id=r.id_ciudadano WHERE r.id IN (${seleccion}) GROUP BY u.id,u.nombre,u.correo`, identificadores);
  verificar.equal(ciudadanos.length,20);
  verificar.ok(ciudadanos.every(ciudadano => ciudadano.cantidad === 10 && ciudadano.correo.endsWith('@ejemplo.com')));
  const fotosActuales = await baseDatos.consultar(`SELECT f.id,f.nombre_archivo,f.fecha_creacion FROM fotografias f JOIN reportes r ON r.id=f.id_reporte WHERE r.id IN (${seleccion}) AND f.id_autor=r.id_ciudadano ORDER BY f.id`, identificadores);
  verificar.deepEqual(fotosActuales.map(({id,fecha_creacion}) => ({id,fecha_creacion})), fotosAnteriores.map(({id,fecha_creacion}) => ({id,fecha_creacion})));
  const contarFotos = new Map();
  for (const foto of fotosActuales) {
    const resumenFoto = crearResumen('sha256').update(await leerArchivo(rutas.join(process.env.CARPETA_FOTOGRAFIAS,foto.nombre_archivo))).digest('hex');
    contarFotos.set(resumenFoto,(contarFotos.get(resumenFoto) || 0) + 1);
  }
  verificar.deepEqual([...contarFotos.values()], [40,40,40,40,40]);
  for (let numero = 1; numero <= 5; numero++) {
    const original = await obtenerFotografiaPrueba(`4d9e0110-33b1-4b74-93f3-${String(numero).padStart(12,'0')}`);
    const esperada = await procesadorImagenes(original).rotate().resize(1800,1800,{fit:'inside',withoutEnlargement:true}).webp({quality:85}).toBuffer();
    verificar.ok(contarFotos.has(crearResumen('sha256').update(esperada).digest('hex')), 'debe utilizar cada foto adjunta');
  }
  for (const foto of fotosAnteriores) await verificar.rejects(comprobarArchivo(rutas.join(process.env.CARPETA_FOTOGRAFIAS,foto.nombre_archivo)));
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length,201);
  await servicio.solicitarActualizacion();
  const estadoDisperso = await servicio.obtenerEstado();
  verificar.equal(estadoDisperso.error, null);
  verificar.ok(estadoDisperso.grupos.length >= 6);
  const cantidades = estadoDisperso.grupos.map(grupo => grupo.cantidad);
  verificar.ok(Math.max(...cantidades) >= Math.min(...cantidades) * 2);
  verificar.ok(estadoDisperso.cantidad_aislados >= 20);
  verificar.equal(estadoDisperso.grupos.reduce((suma, grupo) => suma + grupo.cantidad, 0) + estadoDisperso.cantidad_aislados, 200);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad, estadoDisperso.grupos.length);
  verificar.ok(estadoDisperso.grupos.every(grupo => !/fictici|prueba|cluster/i.test(grupo.nombre_zona)));
  const avisos = await baseDatos.consultar('SELECT mensaje FROM notificaciones WHERE id IN (SELECT id_notificacion FROM notificaciones_concentracion)');
  verificar.ok(avisos.every(aviso => /Antigüedad máxima:/.test(aviso.mensaje)));
  verificar.deepEqual(await eliminarDatosPrueba(baseDatos), {eliminados: 200});
  await servicio.solicitarActualizacion();
  verificar.equal((await servicio.obtenerEstado()).grupos.length, 0);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM usuarios WHERE id = ?', [ID_CIUDADANO_PRUEBA])).cantidad, 0);
  for (const tabla of ['reportes','fotografias','historial_reportes','notificaciones','correos_pendientes']) {
    verificar.equal((await baseDatos.obtener(`SELECT COUNT(*) AS cantidad FROM ${tabla}`)).cantidad, 1);
  }
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM usuarios')).cantidad, 2);
  verificar.equal((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad, 0);
  verificar.deepEqual((await baseDatos.obtener('SELECT * FROM reportes WHERE id = ?', [idReporte])).folio, 'CONSERVAR-001');
  await comprobarArchivo(rutas.join(process.env.CARPETA_FOTOGRAFIAS, fotografiaOriginal));
  verificar.equal((await listarArchivos(process.env.CARPETA_FOTOGRAFIAS)).length, 1);
  verificar.deepEqual(await eliminarDatosPrueba(baseDatos), {eliminados: 0});
  const idOcupante = generarIdentificador();
  await baseDatos.ejecutar('INSERT INTO usuarios VALUES (?,?,?,?,?,?)', [idOcupante,'Cuenta ajena',CIUDADANOS_PRUEBA[3].correo,resumen,'ciudadano',fecha]);
  await verificar.rejects(integrarDatosPrueba(baseDatos,50), /cuenta reservada/);
  verificar.equal((await baseDatos.obtener('SELECT nombre FROM usuarios WHERE id = ?', [idOcupante])).nombre,'Cuenta ajena');
  await baseDatos.ejecutar('DELETE FROM usuarios WHERE id = ?', [idOcupante]);

  const puntoOcupado = generarPuntosPrueba()[0];
  await baseDatos.ejecutar(sentenciaReporte, parametrosReporte.map((valor, indice) => indice === 0 ? puntoOcupado.id : indice === 1 ? puntoOcupado.folio : valor));
  await verificar.rejects(eliminarDatosPrueba(baseDatos), /identificador de la prueba está ocupado/);
  verificar.equal((await baseDatos.obtener('SELECT id_ciudadano FROM reportes WHERE id = ?', [puntoOcupado.id])).id_ciudadano, idCiudadano);
});
