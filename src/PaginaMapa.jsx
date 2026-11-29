// Organiza el mapa y los filtros para consultar las incidencias.

import {useState as usarEstado} from 'react';
import {ESTADOS, LISTA_ESTADOS} from '../shared/domain.js';
import MapaReportes from './MapView.jsx';

export default function PaginaMapa({puntos, abrirReporte, foco}) {
  const [mostrarCalor, establecerMostrarCalor] = usarEstado(true);
  const [estado, establecerEstado] = usarEstado(''), [tipo, establecerTipo] = usarEstado('');
  const [fechaDesde, establecerFechaDesde] = usarEstado(''), [fechaHasta, establecerFechaHasta] = usarEstado('');
  const filtrados = puntos.filter(punto => (!estado || punto.estado === estado) && (!tipo || punto.tipo === tipo)
    && (!fechaDesde || punto.fecha_creacion >= `${fechaDesde}T06:00:00.000Z`)
    && (!fechaHasta || new Date(punto.fecha_creacion).getTime() < Date.parse(`${fechaHasta}T00:00:00-06:00`) + 86400000));
  return <>
    <section className="panel full-map-panel"><div className="map-tools"><div><h2>Incidencias activas</h2><p>{filtrados.length} reportes</p></div><div className="segmented"><button className={!mostrarCalor ? 'selected' : ''} onClick={() => establecerMostrarCalor(false)}>Puntos</button><button className={mostrarCalor ? 'selected' : ''} onClick={() => establecerMostrarCalor(true)}>Calor</button></div></div>
      <div className="map-filters"><label>Estado<select value={estado} onChange={evento => establecerEstado(evento.target.value)}><option value="">Todos los activos</option>{LISTA_ESTADOS.filter(segmento => segmento !== ESTADOS.FINALIZADO).map(segmento => <option key={segmento}>{segmento}</option>)}</select></label><label>Incidencia<select value={tipo} onChange={evento => establecerTipo(evento.target.value)}><option value="">Todos los tipos</option><option>Bache</option><option>Socavón</option></select></label><label>Desde<input type="date" value={fechaDesde} max={fechaHasta || undefined} onChange={evento => establecerFechaDesde(evento.target.value)} /></label><label>Hasta<input type="date" value={fechaHasta} min={fechaDesde || undefined} onChange={evento => establecerFechaHasta(evento.target.value)} /></label></div>
      <MapaReportes ampliado puntos={filtrados} mostrarCalor={mostrarCalor} alAbrirReporte={abrirReporte} foco={foco} />
    </section>
  </>;
}
