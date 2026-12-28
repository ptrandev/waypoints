// MapPane.jsx — one map: numbered stops with their legs, plus optional candidate pins.

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import '../styles/map.css';
import { Box, useTheme } from '@mui/material';
import { hasPin, withoutFarPoints } from '../lib/geo.js';
import { MODES } from '../lib/travel.js';
import { TILE_LAYERS, candidateIcon, escapeHtml, stopIcon, stopPins } from '../lib/mapLayers.js';
import { useMapResize } from '../hooks/useMapResize.js';
import { useMapThemeVars } from '../hooks/useMapThemeVars.js';

const NONE = [];

function useLeaflet(elementRef, city, tileKeys) {
  const [map, setMap] = useState(null);
  const layerRef = useRef(null);

  // The map is built once. Later city changes arrive through the bounds effect.
  useEffect(() => {
    const instance = L.map(elementRef.current, { center: city?.center ?? [0, 0], zoom: city?.zoom ?? 4 });
    const base = {};
    ['osm', ...(tileKeys ?? NONE).filter(key => key !== 'osm' && TILE_LAYERS[key])].forEach((key, i) => {
      const { label, url, options } = TILE_LAYERS[key];
      base[label] = L.tileLayer(url, options);
      if (i === 0) base[label].addTo(instance);
    });
    L.control.layers(base, {}, { position: 'topright' }).addTo(instance);
    layerRef.current = L.layerGroup().addTo(instance);
    setMap(instance);
    return () => { instance.remove(); setMap(null); };
  }, []);

  return { map, layerRef };
}

function addPin(layer, point, icon, label, onClick) {
  const marker = L.marker([point.lat, point.lng], { icon, keyboard: true, riseOnHover: true })
    .bindTooltip(escapeHtml(label), { className: 'tp-tooltip', direction: 'top', offset: [0, -14] })
    .on('click', onClick)
    .addTo(layer);
  // Leaflet names image pins only. These pins are HTML, so a screen reader needs the name here.
  marker.getElement()?.setAttribute('aria-label', label);
}

function addLegs(layer, legs, stops, dark) {
  for (const leg of legs) {
    const mode = MODES[leg.mode];
    const points = leg.stops.map(i => stops[i]?.source).filter(hasPin).map(p => [p.lat, p.lng]);
    L.polyline(points, {
      color: dark ? mode.dark : mode.light, weight: 4, opacity: 0.85, dashArray: mode.dash, lineCap: 'round',
    }).addTo(layer);
  }
}

export default function MapPane({
  city, tileKeys, stops = NONE, legs = NONE, candidates = NONE, selectedId, onSelect, fitKey,
}) {
  const elementRef = useRef(null);
  const theme = useTheme();
  const { map, layerRef } = useLeaflet(elementRef, city, tileKeys);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  useMapThemeVars(elementRef, theme);
  useMapResize(map, elementRef);

  useEffect(() => {
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    addLegs(layer, legs, stops, theme.palette.mode === 'dark');
    for (const place of candidates.filter(hasPin)) {
      addPin(layer, place, candidateIcon(place, place.id === selectedId), place.name,
        () => selectRef.current?.(place.id));
    }
    for (const pin of stopPins(stops.filter(s => hasPin(s.source)))) {
      addPin(layer, pin.stop.source, stopIcon(pin, pin.stop.ref === selectedId),
        `${pin.numbers.join(', ')}. ${pin.stop.source.name}`, () => selectRef.current?.(pin.stop.ref));
    }
  }, [map, layerRef, stops, legs, candidates, selectedId, theme]);

  // Move the map only when the subject changes, never on a file refresh.
  useEffect(() => {
    if (!map) return;
    const points = [...stops.map(s => s.source), ...(stops.length ? NONE : candidates)].filter(hasPin);
    if (points.length) map.fitBounds(withoutFarPoints(points).map(p => [p.lat, p.lng]), { padding: [44, 44], maxZoom: 16 });
    else if (city) map.setView(city.center, city.zoom);
  }, [map, fitKey]);

  // The place details narrow the map when they open, so the open place can end up outside it.
  useEffect(() => {
    if (!map || !selectedId) return;
    const point = [...stops.map(s => s.source), ...candidates].find(p => p.id === selectedId && hasPin(p));
    if (!point) return;
    map.invalidateSize();
    map.panInside([point.lat, point.lng], { padding: [60, 60] });
  }, [map, selectedId]);

  return <Box ref={elementRef} role="region" aria-label="Map" sx={{ width: '100%', height: '100%' }} />;
}
