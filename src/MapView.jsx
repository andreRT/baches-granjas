// Muestro los reportes en el mapa y marco sus zonas de calor.

import { useEffect as usarEfecto, useRef as usarReferencia, useState as usarEstado } from 'react';
import mapasLeaflet from 'leaflet';
import './MapaReportes.css';
import { ZONA_COBERTURA, CENTRO_MAPA, ESTADOS, puntoDentroZona } from '../shared/domain.js';
import {calcularAntiguedadDias, prepararPuntosCalor, obtenerOpcionesCalor} from '../shared/calor.js';
const colores = {
  [ESTADOS.PENDIENTE]: "#be8524",
  [ESTADOS.EN_PROCESO]: "#497dba",
  [ESTADOS.RESUELTO]: "#188366"
};
function MapaReportes({
  puntos = [],
  seleccionado: seleccionado,
  alSeleccionar: alSeleccionar,
  alAbrirReporte: alAbrirReporte,
  mostrarCalor = false,
  foco,
  ampliado = false
}) {
  const elementoMapa = usarReferencia(null),
    mapa = usarReferencia(null),
    marcadores = usarReferencia(null),
    seleccion = usarReferencia(null),
    capaCalor = usarReferencia(null),
    capaBase = usarReferencia(null);
  const gestorSeleccion = usarReferencia(alSeleccionar),
    gestorReporte = usarReferencia(alAbrirReporte);
  gestorSeleccion.current = alSeleccionar;
  gestorReporte.current = alAbrirReporte;
  const [errorCartografia, establecerErrorCartografia] = usarEstado(false),
    [errorSeleccion, establecerErrorSeleccion] = usarEstado("");
  const [fechaCalor, establecerFechaCalor] = usarEstado(Date.now());
  usarEfecto(() => {
    if (!mostrarCalor) return;
    const actualizar = () => {if (document.visibilityState === 'visible') establecerFechaCalor(Date.now());};
    const temporizador = setInterval(actualizar, 60000);
    document.addEventListener('visibilitychange', actualizar);
    actualizar();
    return () => {clearInterval(temporizador); document.removeEventListener('visibilitychange', actualizar);};
  }, [mostrarCalor]);
  usarEfecto(() => {
    const instancia = mapasLeaflet.map(elementoMapa.current, {
      zoomControl: false,
      scrollWheelZoom: false,
      preferCanvas: true
    }).setView(CENTRO_MAPA, 15);
    mapa.current = instancia;
    mapasLeaflet.control.zoom({
      position: "bottomright"
    }).addTo(instancia);
    const teselas = mapasLeaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(instancia);
    capaBase.current = teselas;
    teselas.on('tileerror', () => establecerErrorCartografia(true));
    const cobertura = mapasLeaflet.geoJSON(ZONA_COBERTURA, {
      attribution: 'Límites: <a href="https://scmgpc.iecm.mx/Cartografia_SCMGPC.php" target="_blank" rel="noreferrer">IECM</a>',
      style: unidad => ({
        color: unidad.properties.clave === '06-050' ? '#286b53' : '#386c9c',
        weight: 2,
        fillColor: unidad.properties.clave === '06-050' ? '#5f9b77' : '#6f9fc5',
        fillOpacity: 0.10
      }),
      onEachFeature: (unidad, capa) => capa.bindTooltip(`${unidad.properties.nombre} · ${unidad.properties.clave}`, {sticky: true})
    }).addTo(instancia);
    instancia.fitBounds(cobertura.getBounds(), {padding: [24, 24], maxZoom: 15});
    marcadores.current = mapasLeaflet.layerGroup().addTo(instancia);
    seleccion.current = mapasLeaflet.layerGroup().addTo(instancia);
    instancia.on('click', evento => {
      if (!gestorSeleccion.current) return;
      if (!puntoDentroZona(evento.latlng.lat, evento.latlng.lng)) {
        establecerErrorSeleccion("Elige un punto dentro de Granjas México I o II.");
        return;
      }
      establecerErrorSeleccion("");
      gestorSeleccion.current([evento.latlng.lat, evento.latlng.lng]);
    });
    const observador = new ResizeObserver(() => instancia.invalidateSize());
    observador.observe(elementoMapa.current);
    return () => {
      observador.disconnect();
      instancia.remove();
      mapa.current = null;
    };
  }, []);
  usarEfecto(() => {
    if (!mapa.current) return;
    marcadores.current.clearLayers();
    capaBase.current?.setOpacity(mostrarCalor ? .78 : 1);
    if (mostrarCalor) return;
    for (const punto of puntos) {
      const marcador = mapasLeaflet.circleMarker([punto.latitud, punto.longitud], {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: colores[punto.estado] || '#173f37',
        fillOpacity: 1
      }).addTo(marcadores.current);
      const etiqueta = document.createElement("div");
      const dias = Math.floor(calcularAntiguedadDias(punto.fecha_creacion));
      etiqueta.textContent = `${punto.folio} · ${punto.tipo} · ${punto.calle} · ${dias === 0 ? 'Registrado hoy' : dias === 1 ? '1 día de antigüedad' : `${dias} días de antigüedad`}`;
      marcador.bindTooltip(etiqueta);
      marcador.on('click', () => gestorReporte.current?.(punto.id));
    }
  }, [puntos, mostrarCalor]);
  usarEfecto(() => {
    if (!mapa.current) return;
    if (!foco) {
      const [oeste, sur, este, norte] = ZONA_COBERTURA.bbox;
      mapa.current.fitBounds([[sur, oeste], [norte, este]], {padding: [24,24], maxZoom: 15});
      return;
    }
    if (!Number.isFinite(foco.latitud) || !Number.isFinite(foco.longitud)) return;
    mapa.current.fitBounds(mapasLeaflet.latLng(foco.latitud, foco.longitud).toBounds((foco.radio_visual_metros || 150) * 2 + 100), {padding: [30,30], maxZoom: 17});
  }, [foco]);
  usarEfecto(() => {
    seleccion.current?.clearLayers();
    if (seleccionado && puntoDentroZona(...seleccionado)) establecerErrorSeleccion("");
    if (seleccionado && seleccionado.every(Number.isFinite)) mapasLeaflet.circleMarker(seleccionado, {
      radius: 10,
      color: '#fff',
      weight: 3,
      fillColor: '#173f37',
      fillOpacity: 1
    }).addTo(seleccion.current);
  }, [seleccionado]);
  usarEfecto(() => {
    let cancelado = false, capaActual = null;
    const instancia = mapa.current;
    if (capaCalor.current) {
      capaCalor.current.remove();
      capaCalor.current = null;
    }
    const puntosCalor = prepararPuntosCalor(puntos, fechaCalor);
    const actualizarEscala = () => capaActual?.setOptions(obtenerOpcionesCalor(instancia.getZoom(), instancia.getCenter().lat));
    if (mostrarCalor && puntosCalor.length && instancia) {
      window.L = mapasLeaflet;
      import("leaflet.heat").then(() => {
        if (cancelado || !mapa.current) return;
        capaActual = mapasLeaflet.heatLayer(puntosCalor, obtenerOpcionesCalor(instancia.getZoom(), instancia.getCenter().lat)).addTo(instancia);
        capaCalor.current = capaActual;
        instancia.on('zoomend', actualizarEscala);
      }).catch(() => establecerErrorSeleccion("No se pudo cargar la capa de calor. Los puntos siguen disponibles."));
    }
    return () => {
      cancelado = true;
      instancia?.off('zoomend', actualizarEscala);
      capaActual?.remove();
      if (capaCalor.current === capaActual) capaCalor.current = null;
    };
  }, [mostrarCalor, puntos, fechaCalor]);
  return <><div className={`map-shell ${ampliado ? 'large' : ''} ${alSeleccionar ? 'selectable' : ''}`}>
    <div ref={elementoMapa} className="leaflet-map" aria-label={alSeleccionar ? "Mapa para seleccionar la ubicación del reporte" : "Mapa de reportes activos en Granjas México"} />
    {(errorCartografia || errorSeleccion) && <div className="map-warning" role="status">{errorSeleccion || "No se pudo cargar parte del mapa. Revisa tu conexión e intenta de nuevo."}</div>}
  </div><div className="coverage-legend" aria-label="Zona de cobertura"><span><i className="coverage-swatch first" />Granjas México I</span><span><i className="coverage-swatch second" />Granjas México II</span></div>{mostrarCalor && <div className="heat-legend" aria-label="Calor por cantidad y antigüedad"><span>Cantidad y antigüedad</span><span>Menor</span><i aria-hidden="true" /><span>Mayor</span></div>}</>;
}
export { MapaReportes as default };
