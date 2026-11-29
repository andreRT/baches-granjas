// Muestra en español los avisos de los campos que faltan o tienen errores.

import {obtenerMensajeValidacion} from './validacion.js';

export default function FormularioValidado({onSubmit: alEnviar, children: hijos, ...propiedades}) {
  function enviar(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    for (const campo of formulario.elements) {
      if (!campo.willValidate || typeof campo.setCustomValidity !== 'function') continue;
      campo.setCustomValidity('');
      campo.setCustomValidity(obtenerMensajeValidacion(campo));
    }
    if (formulario.reportValidity()) alEnviar(evento);
  }
  return <form {...propiedades} noValidate onSubmit={enviar}
    onInputCapture={evento => evento.target.setCustomValidity?.('')}
    onInvalidCapture={evento => {
      const campo = evento.target;
      campo.setCustomValidity('');
      campo.setCustomValidity(obtenerMensajeValidacion(campo));
    }}>{hijos}</form>;
}
