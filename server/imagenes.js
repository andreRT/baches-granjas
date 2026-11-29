// Cargo la herramienta que prepara las imágenes antes de guardarlas.

let procesador;
try {procesador = (await import('sharp')).default;}
catch (error) {
  // Windows permite la versión previamente instalada. Esta alternativa solo existe en desarrollo.
  if (process.platform !== 'win32' || process.env.NODE_ENV === 'production' || !error.message.includes('Application Control policy')) throw error;
  procesador = (await import('sharp-local')).default;
}
export default procesador;
