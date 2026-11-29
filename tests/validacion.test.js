import prueba from 'node:test';
import verificar from 'node:assert/strict';
import {obtenerMensajeValidacion} from '../src/validacion.js';

const campo = (etiqueta, propiedades = {}) => ({getAttribute: () => etiqueta, type: 'text', value: '', validity: {}, ...propiedades});

prueba('los campos obligatorios tienen mensajes en español, incluidos foto y supervisor', () => {
  verificar.equal(obtenerMensajeValidacion(campo('Teléfono', {required: true})), 'Completa el campo «Teléfono».');
  verificar.equal(obtenerMensajeValidacion(campo('Calle', {required: true, value: '   '})), 'Completa el campo «Calle».');
  verificar.match(obtenerMensajeValidacion(campo('Fotografía', {required: true, type: 'file', files: []})), /^Adjunta una fotografía/);
  verificar.match(obtenerMensajeValidacion(campo('Ingeniero supervisor', {required: true, type: 'select-one'})), /^Selecciona una opción/);
});

prueba('correo, teléfono y longitudes validan los mismos límites que el servidor', () => {
  verificar.match(obtenerMensajeValidacion(campo('Correo', {type: 'email', value: 'persona@dominio'})), /^Escribe un correo electrónico válido/);
  verificar.equal(obtenerMensajeValidacion(campo('Correo', {type: 'email', value: 'persona@dominio.com'})), '');
  for (const value of ['123456789', '1234567890123456', 'abcdefghij', '(((((((((((']) {
    verificar.equal(obtenerMensajeValidacion(campo('Teléfono', {name: 'telefono', value})), 'Escribe un teléfono de entre 10 y 15 dígitos.');
  }
  verificar.equal(obtenerMensajeValidacion(campo('Teléfono', {name: 'telefono', value: '+52 (55) 1234-5678'})), '');
  verificar.match(obtenerMensajeValidacion(campo('Contraseña', {type: 'password', value: 'corta', minLength: 10})), /al menos 10 caracteres/);
  verificar.match(obtenerMensajeValidacion(campo('Descripción', {value: '123456', maxLength: 5})), /como máximo 5 caracteres/);
});

prueba('fotos inválidas y valores numéricos incorrectos producen mensajes en español', () => {
  verificar.match(obtenerMensajeValidacion(campo('Fotografía', {type: 'file', value: 'foto', files: [{type: 'image/svg+xml', size: 20}]})), /^Selecciona una fotografía/);
  verificar.match(obtenerMensajeValidacion(campo('Fotografía', {type: 'file', value: 'foto', files: [{type: 'image/png', size: 5 * 1024 * 1024 + 1}]})), /como máximo 5 MB/);
  verificar.equal(obtenerMensajeValidacion(campo('Fotografía', {type: 'file', value: 'foto', files: [{type: 'image/jpeg', size: 1024}]})), '');
  verificar.equal(obtenerMensajeValidacion(campo('Número', {type: 'number', validity: {badInput: true}})), 'Escribe un valor válido en «Número».');
});
