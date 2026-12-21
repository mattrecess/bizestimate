"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// The map for browsers without WebGL (graphics acceleration off, or a graphics card the browser has blocked:
// recent Chrome and Edge no longer fall back to software WebGL). Same imagery, pins and price tags as
// components/Map.tsx, drawn with Leaflet on a plain canvas. Loaded only when Map.tsx can't start, so other
// visitors never download it. No area drawing here.
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const PPP = "#0b3b75", AVG = "#5b6b82", HOT = "#1f6feb";
const MAX_TAGS = 60;

type Props = {
  points: GeoJSON.FeatureCollection | null;
  onBoundsChange?: (bbox: [number, number, number, number]) => void;
  center: [number, number];
  zoom: number;
  fitKey?: string;
  onSelect?: (id: number) => void;
  selected?: { lat: number; lon: number } | null;
  hoveredId?: number | null;
  onHover?: (id: number | null) => void;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export default function FallbackMap({ points, onBoundsChange, center, zoom, fitKey = "", onSelect, selected, hoveredId, onHover }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef<L.LayerGroup | null>(null);
  const tags = useRef<L.LayerGroup | null>(null);
  const sel = useRef<L.CircleMarker | null>(null);
  const hot = useRef<L.Marker | null>(null);
  const fitted = useRef("");
  const cb = useRef({ onBoundsChange, onSelect, onHover });
  cb.current = { onBoundsChange, onSelect, onHover };
  const latest = useRef<GeoJSON.FeatureCollection | null>(null);

  const tagIcon = (label: string, avg: boolean, hotTag = false, name?: string) => L.divIcon({
    className: "",
    html: `<div class="fm-tag${hotTag ? " hot" : ""}" style="--c:${hotTag ? HOT : avg ? AVG : PPP}">${name ? `${esc(name)} · ` : ""}${esc(label)}</div>`,
    iconSize: undefined, iconAnchor: [0, 0],
  });

  // Price tags for the biggest businesses in view, skipping any that would overlap one already placed.
  const drawTags = () => {
    const m = map.current, g = tags.current, data = latest.current;
    if (!m || !g || !data) return;
    g.clearLayers();
    const b = m.getBounds().pad(0.05);
    const placed: L.Bounds[] = [];
    const feats = data.features.filter((f) => f.properties?.label)
      .sort((a, z) => Number(z.properties!.rev) - Number(a.properties!.rev));
    for (const f of feats) {
      if (placed.length >= MAX_TAGS) break;
      const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
      if (!b.contains([lat, lon])) continue;
      const p = m.latLngToContainerPoint([lat, lon]);
      const w = 8 + String(f.properties!.label).length * 7;
      const box = L.bounds([p.x - w / 2, p.y - 26], [p.x + w / 2, p.y - 4]);
      if (placed.some((q) => q.intersects(box))) continue;
      placed.push(box);
      const mk = L.marker([lat, lon], { icon: tagIcon(String(f.properties!.label), f.properties!.avg === 1), keyboard: false });
      mk.on("click", () => click(f));
      mk.on("mouseover", () => cb.current.onHover?.(Number(f.properties!.id)));
      mk.on("mouseout", () => cb.current.onHover?.(null));
      g.addLayer(mk);
    }
  };

  const click = (f: GeoJSON.Feature) => {
    const p = f.properties!;
    if (cb.current.onSelect) { cb.current.onSelect(Number(p.id)); return; }
    const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
    L.popup().setLatLng([lat, lon]).setContent(`<a href="/business/${p.id}">${esc(String(p.name ?? ""))}</a>`).openOn(map.current!);
  };

  useEffect(() => {
    // Leaflet's 256-pixel tiles: one zoom level above the main map's for the same view.
    const m = L.map(el.current!, { center: [center[1], center[0]], zoom: zoom + 1, preferCanvas: true, zoomSnap: 0.5 });
    map.current = m;
    L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" }).addTo(m);
    const roads = L.tileLayer(`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, opacity: 0.7 });
    L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 }).addTo(m);
    const roadsAtZoom = () => { if (m.getZoom() >= 10) roads.addTo(m); else roads.remove(); };
    roadsAtZoom();
    pins.current = L.layerGroup().addTo(m);
    tags.current = L.layerGroup().addTo(m);
    m.on("zoomend", roadsAtZoom);
    // Like Map.tsx: report moves after the first view (an early report would cancel the page's first,
    // whole-state requests), including zooming to search results or a selected business.
    let started = false;
    m.whenReady(() => setTimeout(() => { started = true; }, 0));
    m.on("moveend", () => {
      drawTags();
      if (!started) return;
      const b = m.getBounds();
      cb.current.onBoundsChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    });
    return () => { m.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const m = map.current, g = pins.current;
    if (!m || !g || !points) return;
    latest.current = points;
    g.clearLayers();
    const renderer = L.canvas({ padding: 0.3 });
    for (const f of points.features) {
      const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
      const c = L.circleMarker([lat, lon], { renderer, radius: 3.5, weight: 1, color: "#fff", fillColor: f.properties?.avg === 1 ? AVG : PPP, fillOpacity: 0.95 });
      c.on("click", () => click(f));
      g.addLayer(c);
    }
    if (fitKey && fitKey !== fitted.current && points.features.length) {
      fitted.current = fitKey;
      const bounds = L.latLngBounds(points.features.map((f) => { const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates; return [lat, lon] as [number, number]; }));
      m.fitBounds(bounds, { padding: [60, 60], maxZoom: 16 });
    }
    if (!fitKey) fitted.current = "";
    drawTags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, fitKey]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    sel.current?.remove();
    sel.current = null;
    if (!selected) return;
    sel.current = L.circleMarker([selected.lat, selected.lon], { radius: 7, weight: 2.5, color: "#fff", fillColor: HOT, fillOpacity: 1 }).addTo(m);
    if (!m.getBounds().contains([selected.lat, selected.lon])) {
      m.setView([selected.lat, selected.lon], Math.max(m.getZoom(), 15));
    }
  }, [selected]);

  // The business hovered in the list: a bright tag with its name.
  useEffect(() => {
    const m = map.current;
    hot.current?.remove();
    hot.current = null;
    const f = hoveredId == null ? null : latest.current?.features.find((x) => x.properties?.id === hoveredId);
    if (!m || !f) return;
    const [lon, lat] = (f.geometry as GeoJSON.Point).coordinates;
    hot.current = L.marker([lat, lon], { icon: tagIcon(String(f.properties!.label ?? ""), false, true, String(f.properties!.name ?? "")), zIndexOffset: 1000, interactive: false }).addTo(m);
  }, [hoveredId, points]);

  return <div ref={el} style={{ position: "absolute", inset: 0 }} />;
}
