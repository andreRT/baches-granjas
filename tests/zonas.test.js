import prueba from 'node:test';
import verificar from 'node:assert/strict';
import {mkdtemp as crearCarpeta, rm as eliminarCarpeta} from 'node:fs/promises';
import sistema from 'node:os';
import rutas from 'node:path';
import {localizarZonas} from '../server/zonas.js';

const carpeta = await crearCarpeta(rutas.join(sistema.tmpdir(), 'granjas-zonas-'));
process.env.MOTOR_BASE_DATOS = 'sqlite';
process.env.RUTA_SQLITE = rutas.join(carpeta, 'pruebas.sqlite');
process.env.NODE_ENV = 'test';
process.env.ALMACENAMIENTO_FOTOGRAFIAS = 'local';
const {crearAnalizador} = await import('../server/agrupamiento.js');
const {abrirBaseDatos} = await import('../server/db.js');
const {crearAplicacion} = await import('../server/app.js');
const {resumirContrasena} = await import('../server/security.js');

prueba('las cadenas extensas generan varias zonas locales sin perder ni duplicar integrantes', async () => {
  const puntos = Array.from({length: 60}, (_, indice) => ({id: String(indice).padStart(3,'0'), latitud: 19.4,
    longitud: -99.11 + indice * 70 / (111195 * Math.cos(19.4 * Math.PI / 180))}));
  const resultado = await crearAnalizador()(puntos);
  verificar.equal(resultado.grupos.length, 1);
  const localizado = localizarZonas(resultado, puntos);
  verificar.ok(localizado.grupos.length > 5);
  const integrantes = localizado.grupos.flatMap(grupo => grupo.ids_reportes);
  verificar.deepEqual([...integrantes].sort(), puntos.map(punto => punto.id).sort());
  verificar.ok(localizado.grupos.every(grupo => grupo.cantidad >= 3 && grupo.radio_visual_metros <= 250));
  verificar.deepEqual(localizarZonas(resultado, puntos), localizado);
});

prueba('las zonas compactas conservan todos sus puntos y el ruido sigue fuera de los avisos', async () => {
  const puntos = [{id:'uno',latitud:19.4,longitud:-99.105}, {id:'dos',latitud:19.4001,longitud:-99.105},
    {id:'tres',latitud:19.4002,longitud:-99.105}, {id:'aislado',latitud:19.401,longitud:-99.084}];
  const resultado = localizarZonas(await crearAnalizador()(puntos), puntos);
  verificar.equal(resultado.grupos.length, 1);
  verificar.equal(resultado.cantidad_aislados, 1);
  verificar.deepEqual(resultado.grupos[0].ids_reportes, ['dos','tres','uno']);
});

prueba('los avisos incluyen antigüedad, crecen sin esperar a duplicarse y siguen accesibles tras 100 mensajes', async contexto => {
  const baseDatos = await abrirBaseDatos();
  const aplicacion = crearAplicacion(baseDatos);
  const servicio = aplicacion.locals.concentraciones;
  const servidor = aplicacion.listen(0, '127.0.0.1');
  await new Promise(resolver => servidor.once('listening', resolver));
  contexto.after(async () => {
    await new Promise(resolver => servidor.close(resolver));
    await servicio.detener();
    await baseDatos.cerrar();
    verificar.ok(carpeta.startsWith(rutas.join(sistema.tmpdir(), 'granjas-zonas-')));
    await eliminarCarpeta(carpeta, {recursive:true, force:true});
  });
  const fecha = new Date().toISOString(), contrasena = 'ClaveTemporal!2026';
  const resumen = await resumirContrasena(contrasena);
  for (const [id,rol] of [['ciudadano','ciudadano'],['alcaldia','administracion']]) {
    await baseDatos.ejecutar('INSERT INTO usuarios VALUES (?,?,?,?,?,?)', [id,'Cuenta local',`${id}@example.com`,resumen,rol,fecha]);
  }
  async function agregar(desde,hasta) {
    for (let indice = desde; indice <= hasta; indice++) {
      const fechaReporte = new Date(Date.parse(fecha) - (indice === 1 ? 30 : 0) * 86400000).toISOString();
      await baseDatos.ejecutar('INSERT INTO reportes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [`reporte-${indice}`,`GM-ZONA-${indice}`,'ciudadano',null,'Bache','Daño en pavimento','Calle Añil','Calle Brea y Calle Goma',
          'Granjas México I','Iztacalco','08400','S/N','Sobre Calle Añil','ciudadano@example.com','0000000000',
          19.4 + indice * .00001,-99.105,'Pendiente',fechaReporte,fechaReporte]);
    }
    await servicio.solicitarActualizacion();
    verificar.equal((await servicio.obtenerEstado()).error, null);
  }
  const contar = async () => Number((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM notificaciones_concentracion')).cantidad);
  await agregar(1,3);
  verificar.equal(await contar(), 1);
  const inicial = await baseDatos.obtener('SELECT * FROM notificaciones');
  verificar.match(inicial.mensaje, /Calle Añil.*3 reportes.*3 pendientes.*30 días.*1 con 30 días/s);
  await baseDatos.ejecutar('UPDATE notificaciones SET fecha_lectura = ? WHERE id = ?', [fecha,inicial.id]);
  await agregar(4,4);
  verificar.equal(await contar(), 1);
  const actualizado = await baseDatos.obtener('SELECT * FROM notificaciones WHERE id = ?', [inicial.id]);
  verificar.match(actualizado.mensaje, /4 reportes/);
  verificar.equal(actualizado.fecha_lectura, fecha);
  await agregar(5,6);
  verificar.equal(await contar(), 2);
  await agregar(7,9);
  verificar.equal(await contar(), 3, 'de seis a nueve debe avisar sin esperar doce');
  verificar.equal(Number((await baseDatos.obtener('SELECT COUNT(*) AS cantidad FROM correos_pendientes')).cantidad), 0);
  const posterior = new Date(Date.parse(fecha) + 86400000).toISOString();
  for (let indice = 0; indice < 101; indice++) await baseDatos.ejecutar('INSERT INTO notificaciones VALUES (?,?,?,?,?,?)',
    [`reciente-${indice}`,'alcaldia','reporte-1',`Seguimiento ${indice}`,null,posterior]);
  async function consultarComo(cuenta) {
    const base = `http://127.0.0.1:${servidor.address().port}/api`;
    const acceso = await fetch(`${base}/autenticacion/ingresar`, {method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({correo:`${cuenta}@example.com`,contrasena})});
    verificar.equal(acceso.status, 200);
    const respuesta = await fetch(`${base}/notificaciones`, {headers:{Cookie:acceso.headers.get('set-cookie').split(';')[0]}});
    verificar.equal(respuesta.status, 200);
    return respuesta.json();
  }
  const avisos = await consultarComo('alcaldia');
  verificar.equal(avisos.length, 101);
  const zonas = avisos.filter(aviso => aviso.concentracion_vigente);
  verificar.equal(zonas.length, 1);
  verificar.match(zonas[0].mensaje, /Aumentó.*9 reportes/);
  verificar.ok((await consultarComo('ciudadano')).every(aviso => !aviso.id_concentracion));
  await servicio.solicitarActualizacion();
  verificar.equal(await contar(), 3);
  await baseDatos.ejecutar('INSERT INTO usuarios VALUES (?,?,?,?,?,?)', ['otra-alcaldia','Otra cuenta','otra-alcaldia@example.com',resumen,'administracion',fecha]);
  await servicio.solicitarActualizacion();
  verificar.equal(await contar(), 4, 'una cuenta nueva recibe todas las zonas actuales');
});
