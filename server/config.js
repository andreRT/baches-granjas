// Reune la configuración del servidor, la base de datos y las fotos.

import rutas from 'node:path';
import { fileURLToPath as convertirUrlARuta } from 'node:url';
const RAIZ = rutas.resolve(rutas.dirname(convertirUrlARuta(import.meta.url)), "..");
export { RAIZ };
const produccion = process.env.NODE_ENV === "production";
const configuracion = {
  produccion: produccion,
  servidor: process.env.SERVIDOR || (produccion ? '0.0.0.0' : '127.0.0.1'),
  puerto: Number(process.env.PORT || process.env.PUERTO || 3001),
  origen: process.env.ORIGEN_APLICACION || process.env.RENDER_EXTERNAL_URL || (produccion ? "http://127.0.0.1:3001" : "http://127.0.0.1:5173"),
  confiarProxy:process.env.CONFIAR_PROXY === '1' ? 1 : false,
  motor: process.env.MOTOR_BASE_DATOS || "mysql",
  rutaSqlite: rutas.resolve(RAIZ, process.env.RUTA_SQLITE || "data/baches.sqlite"),
  carpetaFotografias: rutas.resolve(RAIZ, process.env.CARPETA_FOTOGRAFIAS || "data/fotografias")
};
export { configuracion };
