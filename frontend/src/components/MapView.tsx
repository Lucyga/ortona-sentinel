import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import type { ReportGeoJsonCollection, ReportItem, RoadFeatureCollection } from '../types';

interface MapViewProps {
  roads: RoadFeatureCollection | null;
  reportsGeoJson: ReportGeoJsonCollection | null;
  selectedRoadId: number | null;
  selectedRoadReports?: ReportItem[];
  onSelectRoad: (roadId: number) => void;
  userLocation: { lat: number; lon: number } | null;
  flyToTarget: { lat: number; lon: number; zoom?: number; ts: number } | null;
  pickMode: boolean;
  pickedLocation: { lat: number; lon: number } | null;
  onPickLocation: (coords: { lat: number; lon: number }) => void;
}

const ORTONA_CENTER: [number, number] = [14.4036, 42.3556];

export function MapView({
  roads,
  reportsGeoJson,
  selectedRoadId,
  selectedRoadReports = [],
  onSelectRoad,
  userLocation,
  flyToTarget,
  pickMode,
  pickedLocation,
  onPickLocation,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const selectedReportMarkersRef = useRef<maplibregl.Marker[]>([]);

  const onSelectRef = useRef(onSelectRoad);
  onSelectRef.current = onSelectRoad;
  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;

  const roadsRef = useRef(roads);
  roadsRef.current = roads;
  const reportsRef = useRef(reportsGeoJson);
  reportsRef.current = reportsGeoJson;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        center: ORTONA_CENTER,
        zoom: 13.5,
        minZoom: 11,
        maxZoom: 19,
        style: 'https://tiles.openfreemap.org/styles/positron',
      });
    } catch (err) {
      console.error('Errore inizializzazione WebGL/MapLibre:', err);
      return;
    }

    map.on('error', (e) => {
      console.warn('MapLibre warning:', e.error?.message || e);
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    map.on('load', () => {
      map.addSource('ortona-roads', {
        type: 'geojson',
        data: roadsRef.current ?? { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'roads-casing',
        type: 'line',
        source: 'ortona-roads',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#020617',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 4, 16, 10],
          'line-opacity': 0.5,
        },
      });

      map.addLayer({
        id: 'roads-selected',
        type: 'line',
        source: 'ortona-roads',
        filter: ['==', ['get', 'id'], -1],
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#0f172a',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 7, 16, 14],
          'line-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'roads-line',
        type: 'line',
        source: 'ortona-roads',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'stato_attuale'],
            'ottimo',
            '#10b981',
            'ripristinato',
            '#22c55e',
            'discreto',
            '#84cc16',
            'usurato',
            '#f59e0b',
            'critico',
            '#ef4444',
            'in_lavorazione',
            '#3b82f6',
            '#10b981',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 2.5, 16, 6.5],
          'line-opacity': 0.95,
        },
      });

      // Active reports source with clustering
      map.addSource('ortona-reports', {
        type: 'geojson',
        data: reportsRef.current ?? { type: 'FeatureCollection', features: [] },
        cluster: true,
        clusterMaxZoom: 15,
        clusterRadius: 42,
      });

      map.addLayer({
        id: 'reports-clusters',
        type: 'circle',
        source: 'ortona-reports',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': [
            'step',
            ['get', 'point_count'],
            '#f59e0b',
            5,
            '#f97316',
            15,
            '#ef4444',
          ],
          'circle-radius': ['step', ['get', 'point_count'], 16, 5, 20, 15, 24],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'reports-cluster-count',
        type: 'symbol',
        source: 'ortona-reports',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'reports-unclustered',
        type: 'circle',
        source: 'ortona-reports',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': [
            'match',
            ['get', 'gravita'],
            'buca_singola',
            '#f59e0b',
            'asfalto_dissestato',
            '#f97316',
            'cedimento_grave',
            '#ef4444',
            '#ef4444',
          ],
          'circle-radius': 7,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });

      // Exact unclustered points for the currently selected road
      map.addSource('selected-road-reports', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'selected-reports-halo',
        type: 'circle',
        source: 'selected-road-reports',
        paint: {
          'circle-color': '#ffffff',
          'circle-radius': 14,
          'circle-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'selected-reports-point',
        type: 'circle',
        source: 'selected-road-reports',
        paint: {
          'circle-color': [
            'match',
            ['get', 'gravita'],
            'buca_singola',
            '#f59e0b',
            'asfalto_dissestato',
            '#f97316',
            'cedimento_grave',
            '#ef4444',
            '#ef4444',
          ],
          'circle-radius': 10,
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#0f172a',
        },
      });

      map.addLayer({
        id: 'selected-reports-label',
        type: 'symbol',
        source: 'selected-road-reports',
        layout: {
          'text-field': ['get', 'idx_label'],
          'text-size': 11,
          'text-allow-overlap': true,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });

      for (const layerId of ['roads-line', 'reports-clusters', 'reports-unclustered']) {
        map.on('mouseenter', layerId, () => {
          if (!pickModeRef.current) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          if (!pickModeRef.current) map.getCanvas().style.cursor = '';
        });
      }

      map.on('click', 'reports-clusters', async (e) => {
        if (pickModeRef.current) return;
        const feature = e.features?.[0];
        const clusterId = feature?.properties?.cluster_id;
        const src = map.getSource('ortona-reports') as maplibregl.GeoJSONSource | undefined;
        if (!src || !feature || typeof clusterId !== 'number') return;
        try {
          const zoom = await src.getClusterExpansionZoom(clusterId);
          const coords = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
          map.easeTo({ center: coords, zoom });
        } catch {
          // ignore cluster zoom error
        }
      });

      map.on('click', 'reports-unclustered', (e) => {
        if (pickModeRef.current) return;
        const roadId = e.features?.[0]?.properties?.road_id;
        if (typeof roadId === 'number') {
          onSelectRef.current(roadId);
        }
      });

      map.on('click', 'roads-line', (e) => {
        if (pickModeRef.current) return;
        // Avoid double-triggering if user clicked directly on a report pin above the road
        const reportHits = map.queryRenderedFeatures(e.point, {
          layers: ['reports-clusters', 'reports-unclustered'],
        });
        if (reportHits.length > 0) return;

        const roadId = e.features?.[0]?.properties?.id;
        if (typeof roadId === 'number') {
          onSelectRef.current(roadId);
        }
      });

      map.on('click', (e) => {
        if (!pickModeRef.current) return;
        onPickRef.current({ lat: e.lngLat.lat, lon: e.lngLat.lng });
      });
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !roads) return;
    const updateSource = () => {
      const src = map.getSource('ortona-roads') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(roads as GeoJSON.FeatureCollection);
    };
    if (map.isStyleLoaded()) updateSource();
    else map.once('load', updateSource);
  }, [roads]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !reportsGeoJson) return;
    const updateSource = () => {
      const src = map.getSource('ortona-reports') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(reportsGeoJson as GeoJSON.FeatureCollection);
    };
    if (map.isStyleLoaded()) updateSource();
    else map.once('load', updateSource);
  }, [reportsGeoJson]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('roads-selected')) return;
    map.setFilter('roads-selected', ['==', ['get', 'id'], selectedRoadId ?? -1]);

    if (selectedRoadId && roads) {
      const feature = roads.features.find((f) => f.properties.id === selectedRoadId);
      const coords = feature?.geometry.coordinates;
      if (coords && coords.length > 0) {
        const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
        for (const pt of coords) bounds.extend(pt);
        map.fitBounds(bounds, {
          padding: { top: 130, left: 48, right: 48, bottom: 340 },
          maxZoom: 17.5,
          duration: 750,
        });
      }
    }
  }, [selectedRoadId, roads]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear previous HTML markers for selected road reports
    for (const m of selectedReportMarkersRef.current) {
      m.remove();
    }
    selectedReportMarkersRef.current = [];

    const colorBySeverity: Record<string, string> = {
      buca_singola: '#f59e0b',
      asfalto_dissestato: '#f97316',
      cedimento_grave: '#ef4444',
    };

    for (let idx = 0; idx < selectedRoadReports.length; idx++) {
      const rep = selectedRoadReports[idx];
      const el = document.createElement('div');
      el.className =
        'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-[0_2px_10px_rgba(0,0,0,0.55)]';
      el.style.backgroundColor = colorBySeverity[rep.gravita] ?? '#ef4444';
      el.style.zIndex = '10';
      el.textContent = String(idx + 1);
      el.title = `#${idx + 1} (${rep.gravita.replace('_', ' ')})`;

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([rep.lon, rep.lat])
        .addTo(map);
      selectedReportMarkersRef.current.push(marker);
    }

    const fc: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: selectedRoadReports.map((rep, idx) => ({
        type: 'Feature',
        id: rep.id,
        geometry: {
          type: 'Point',
          coordinates: [rep.lon, rep.lat],
        },
        properties: {
          id: rep.id,
          gravita: rep.gravita,
          idx_label: String(idx + 1),
        },
      })),
    };
    const updateSelectedSource = () => {
      const src = map.getSource('selected-road-reports') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(fc);
    };
    if (map.isStyleLoaded()) updateSelectedSource();
    else map.once('load', updateSelectedSource);
  }, [selectedRoadReports]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    if (!userMarkerRef.current) {
      const el = document.createElement('div');
      el.className =
        'h-4 w-4 rounded-full border-2 border-white bg-sky-500 shadow-[0_0_0_6px_rgba(14,165,233,0.3)]';
      userMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([userLocation.lon, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lon, userLocation.lat]);
    }
  }, [userLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: [flyToTarget.lon, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? 16,
      duration: 900,
    });
  }, [flyToTarget]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickMode ? 'crosshair' : '';

    if (pickMode && pickedLocation) {
      if (!pickMarkerRef.current) {
        const marker = new maplibregl.Marker({ color: '#10b981', draggable: true })
          .setLngLat([pickedLocation.lon, pickedLocation.lat])
          .addTo(map);
        marker.on('dragend', () => {
          const ll = marker.getLngLat();
          onPickRef.current({ lat: ll.lat, lon: ll.lng });
        });
        pickMarkerRef.current = marker;
      } else {
        pickMarkerRef.current.setLngLat([pickedLocation.lon, pickedLocation.lat]);
      }
    } else if (!pickMode && pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }
  }, [pickMode, pickedLocation]);

  return <div ref={containerRef} className="h-full w-full" />;
}
