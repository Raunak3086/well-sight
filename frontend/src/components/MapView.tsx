"use client";

import React, { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Circle } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import type { NearbyWell } from '@/lib/types';
import { riskColor } from '@/lib/utils';
import { Target } from 'lucide-react';

interface MapViewProps {
  center: [number, number];
  wells: NearbyWell[];
  radius: number;
}

export default function MapView({ center, wells, radius }: MapViewProps) {
  // Fix Leaflet marker icon issue in Next.js
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    delete L.Icon.Default.prototype._getIconUrl;
    L.Icon.Default.mergeOptions({
      iconRetinaUrl: '/leaflet/marker-icon-2x.png',
      iconUrl: '/leaflet/marker-icon.png',
      shadowUrl: '/leaflet/marker-shadow.png',
    });
  }, []);

  const getMarkerColor = (events: string[]) => {
    if (events.includes('kick') || events.includes('blowout')) return '#ef4444'; // Red
    if (events.includes('loss_circulation') || events.includes('stuck_pipe')) return '#f97316'; // Orange
    return '#22c55e'; // Green
  };

  return (
    <MapContainer center={center} zoom={11} style={{ height: '100%', width: '100%', borderRadius: '0.5rem' }}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      
      {/* Target Location */}
      <CircleMarker center={center} radius={8} pathOptions={{ color: '#0ea5e9', fillColor: '#0ea5e9', fillOpacity: 0.8 }}>
        <Popup>
          <div className="text-gray-900 font-medium">Target Location</div>
        </Popup>
      </CircleMarker>

      {/* Analysis Radius */}
      <Circle 
        center={center} 
        radius={radius * 1000} // km to meters
        pathOptions={{ color: '#0ea5e9', fillOpacity: 0.1, weight: 1, dashArray: '5, 5' }} 
      />

      {/* Nearby Wells */}
      {wells.map((well) => (
        <CircleMarker
          key={well.well_id}
          center={[well.lat, well.lon]}
          radius={6}
          pathOptions={{
            color: getMarkerColor(well.events),
            fillColor: getMarkerColor(well.events),
            fillOpacity: 0.6,
            weight: 2
          }}
        >
          <Popup>
            <div className="text-sm">
              <strong className="block mb-1 text-gray-900">{well.name}</strong>
              <div className="text-gray-600">ID: {well.well_id}</div>
              <div className="text-gray-600">Distance: {well.distance_km.toFixed(2)} km</div>
              <div className="text-gray-600">Depth: {well.total_depth_m} m</div>
              {well.events.length > 0 && (
                <div className="mt-2 text-xs">
                  <strong>Events:</strong>
                  <ul className="list-disc pl-4 mt-1">
                    {well.events.map(e => <li key={e}>{e.replace('_', ' ')}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
