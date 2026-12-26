// mapLayers.js — Leaflet tile layers and markers. Nothing here touches a map instance.

import L from 'leaflet';
import { categoryMeta } from './categories.js';

const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const TILE_LAYERS = {
  osm: {
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: { attribution: OSM, maxZoom: 19 },
  },
  satellite: {
    label: 'Satellite (Esri)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: { attribution: '© Esri', maxZoom: 19 },
  },
  amap: {
    label: 'Amap / 高德 (CN)',
    url: 'https://webrd01.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    options: { attribution: '© <a href="https://www.amap.com">高德地图 Amap</a>', maxZoom: 18 },
  },
};

// Tooltip and icon content is HTML, and place names come from files.
export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The hotel starts and ends most days. Its visits share one pin, labelled "1·6·9".
export function stopPins(stops) {
  const byRef = new Map();
  for (const stop of stops) {
    const pin = byRef.get(stop.ref);
    if (pin) pin.numbers.push(stop.number);
    else byRef.set(stop.ref, { stop, numbers: [stop.number] });
  }
  return [...byRef.values()];
}

export function stopIcon({ stop, numbers }, selected) {
  const label = numbers.join('·');
  const classes = ['tp-stop', stop.isHotel && 'tp-stop-hotel', stop.source.optional && 'tp-stop-optional',
    selected && 'tp-selected'].filter(Boolean).join(' ');
  const star = stop.source.anchor ? '<span class="tp-star">★</span>' : '';
  const width = Math.max(28, 14 + label.length * 8);
  return L.divIcon({
    className: '',
    html: `<div class="${classes}" style="width:${width}px">${label}${star}</div>`,
    iconSize: [width, 28],
    iconAnchor: [width / 2, 14],
  });
}

export function candidateIcon(place, selected) {
  const { emoji, color } = categoryMeta(place.category);
  const classes = ['tp-candidate', place.pick === 'keep' && 'tp-candidate-keep', selected && 'tp-selected']
    .filter(Boolean).join(' ');
  return L.divIcon({
    className: '',
    html: `<div class="${classes}" style="border-color:${color}">${emoji}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}
