import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import type { RoadFeatureCollection } from '../types';

interface MapViewProps {
  roads: RoadFeatureCollection | null;
  selectedRoadId: number | null;
  onSelectRoad: (roadId: number) => void;
  userLocation: { lat: number; lon: number } | null;
}

const ORTONA_CENTER: [number, number] = [14.4036, 42.3556];

export function MapView({
  roads,
  selectedRoadId,
  onSelectRoad,
  userLocation,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const onSelectRef = useRef(onSelectRoad);
  onSelectRef.current = onSelectRoad;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: ORTONA_CENTER,
      zoom: 13.5,
      minZoom: 11,
      maxZoom: 19,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: [
              'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
              'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
              'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
              'https://d.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
            ],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors © CARTO',
          },
        },
        layers: [
          {
            id: 'osm-tiles',
            type: 'raster',
            source: 'osm',
          },
        ],
      },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('ortona-roads', {
        type: 'geojson',
        data: roads ?? { type: 'FeatureCollection', features: [] },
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
          'line-opacity': 0.75,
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
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 6, 16, 12],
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

      map.on('mouseenter', 'roads-line', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'roads-line', () => {
        map.getCanvas().style.cursor = '';
      });

      map.on('click', 'roads-line', (e) => {
        const feature = e.features?.[0];
        const roadId = feature?.properties?.id;
        if (typeof roadId === 'number') {
          onSelectRef.current(roadId);
        }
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
      if (src) {
        src.setData(roads as GeoJSON.FeatureCollection);
      }
    };
    if (map.isStyleLoaded()) {
      updateSource();
    } else {
      map.once('load', updateSource);
    }
  }, [roads]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer('roads-selected')) return;
    map.setFilter('roads-selected', ['==', ['get', 'id'], selectedRoadId ?? -1]);
  }, [selectedRoadId]);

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

    map.flyTo({ center: [userLocation.lon, userLocation.lat], zoom: 16, duration: 900 });
  }, [userLocation]);

  return <div ref={containerRef} className="h-full w-full" />;
}
