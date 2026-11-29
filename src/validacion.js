// Preparo los mensajes en español para revisar los datos de los formularios.

export function obtenerMensajeValidacion(campo) {
  const etiqueta = campo.getAttribute('aria-label') || campo.labels?.[0]?.querySelector('span')?.textContent?.trim() || 'este campo';
  const tipo = campo.type;
  const valor = String(campo.value || '');
  const texto = tipo === 'password' ? valor : valor.trim();
  const validez = campo.validity;
  if (campo.required && (tipo === 'file' ? !campo.files?.length : ['checkbox', 'radio'].includes(tipo) ? !campo.checked : !texto)) {
    return tipo === 'file' ? 'Adjunta una fotografía en formato JPG, PNG o WebP.'
      : tipo?.startsWith('select') ? `Selecciona una opción en «${etiqueta}».` : `Completa el campo «${etiqueta}».`;
  }
  if (!valor && !validez.badInput) return '';
  if (tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) return 'Escribe un correo electrónico válido, por ejemplo nombre@correo.com.';
  if (campo.name === 'telefono' && (!/^[+\d\s()-]+$/.test(texto) || texto.replace(/\D/g, '').length < 10 || texto.replace(/\D/g, '').length > 15)) {
    return 'Escribe un teléfono de entre 10 y 15 dígitos.';
  }
  if (tipo === 'file') {
    const archivo = campo.files?.[0];
    if (archivo && !['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) return 'Selecciona una fotografía en formato JPG, PNG o WebP.';
    if (archivo?.size > 5 * 1024 * 1024) return 'La fotografía debe pesar como máximo 5 MB.';
  }
  if (campo.minLength > 0 && texto.length < campo.minLength) return `«${etiqueta}»: escribe al menos ${campo.minLength} caracteres.`;
  if (campo.maxLength > 0 && texto.length > campo.maxLength) return `«${etiqueta}»: escribe como máximo ${campo.maxLength} caracteres.`;
  if (validez.badInput) return `Escribe un valor válido en «${etiqueta}».`;
  if (validez.rangeUnderflow) return `«${etiqueta}»: el valor mínimo es ${campo.min}.`;
  if (validez.rangeOverflow) return `«${etiqueta}»: el valor máximo es ${campo.max}.`;
  if (validez.patternMismatch || validez.typeMismatch || validez.stepMismatch) return `Revisa el formato del campo «${etiqueta}».`;
  return '';
}
