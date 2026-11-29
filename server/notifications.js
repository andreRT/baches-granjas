// Guarda los avisos que se muestran dentro del sistema.

import { randomUUID as generarIdentificador } from 'node:crypto';
async function crearNotificacion(transaccion, idUsuario, reporte, mensaje, fechaActual = new Date().toISOString()) {
  const usuario = await transaccion.obtener("SELECT id FROM usuarios WHERE id = ?", [idUsuario]);
  if (!usuario) return;
  const id = generarIdentificador();
  await transaccion.ejecutar("INSERT INTO notificaciones (id,id_usuario,id_reporte,mensaje,fecha_creacion) VALUES (?,?,?,?,?)", [id, idUsuario, reporte.id, mensaje, fechaActual]);
  return id;
}
export { crearNotificacion };
