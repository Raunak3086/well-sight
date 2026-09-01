import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { NearbyWell } from '@/lib/types';
import { MapLegend } from './MapLegend';

// Fix Leaflet's default icon issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface MapViewProps {
  center: [number, number];
  wells: NearbyWell[];
  radius: number;
  onWellClick?: (wellId: string) => void;
  selectedWellId?: string;
}

// Component to recenter map when center changes
function RecenterMap({ center, radius }: { center: [number, number], radius: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
    // Optionally fit bounds based on radius
    const bounds = L.latLng(center).toBounds(radius * 2000); // approximate meters
    map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
  }, [center, map, radius]);
  return null;
}

export default function MapView({ center, wells, radius, onWellClick, selectedWellId }: MapViewProps) {
  
  const getRiskColor = (events: string[]) => {
    if (!events || events.length === 0) return '#22C55E'; // success (green)
    const hasHighRisk = events.some(e => e.includes('kick') || e.includes('blowout'));
    if (hasHighRisk) return '#EF4444'; // danger (red)
    return '#F59E0B'; // warning (amber)
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden border border-default z-0">
      <MapContainer 
        center={center} 
        zoom={11} 
        style={{ height: '100%', width: '100%', zIndex: 0 }}
        attributionControl={false}
      >
        <TileLayer
          // CARTO Positron's public raster tiles do not need an API key. Sending
          // an empty `api_key` parameter makes CARTO reject the tile request.
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
        />
        
        <RecenterMap center={center} radius={radius} />

        {/* Analysis Radius Circle */}
        <Circle 
          center={center} 
          radius={radius * 1000} // km to meters
          pathOptions={{ 
            color: '#2563EB', 
            fillColor: '#2563EB', 
            fillOpacity: 0.06,
            dashArray: '5, 5',
            weight: 2
          }}
        />

        {/* Current Location Marker */}
        <CircleMarker
          center={center}
          radius={10}
          pathOptions={{
            color: '#2563EB',
            fillColor: '#2563EB',
            fillOpacity: 0.8,
            weight: 2,
            className: 'animate-pulse'
          }}
        >
          <Popup className="custom-popup">
            <div className="p-1">
              <div className="font-semibold text-heading mb-1">Target Location</div>
              <div className="text-xs text-muted">
                {center[0].toFixed(4)}, {center[1].toFixed(4)}
              </div>
            </div>
          </Popup>
        </CircleMarker>

        {/* Nearby Wells Markers */}
        {wells.map(well => {
          const riskColor = getRiskColor(well.events);
          const isSelected = selectedWellId === well.well_id;
          
          return (
            <CircleMarker
              key={well.well_id}
              center={[well.lat, well.lon]}
              radius={isSelected ? 8 : 6}
              pathOptions={{
                color: isSelected ? '#000000' : '#FFFFFF',
                fillColor: riskColor,
                fillOpacity: 1,
                weight: isSelected ? 2 : 1
              }}
              eventHandlers={{
                click: () => onWellClick && onWellClick(well.well_id)
              }}
            >
              <Popup className="custom-popup">
                <div className="min-w-[180px]">
                  <h4 className="font-semibold text-heading text-sm mb-1">{well.name}</h4>
                  <div className="text-xs text-muted mb-2 space-y-1">
                    <div>Distance: <span className="font-medium text-heading">{well.distance_km.toFixed(2)} km</span></div>
                    {well.total_depth_m && <div>Depth: <span className="font-medium text-heading">{well.total_depth_m} m</span></div>}
                  </div>
                  
                  {well.events && well.events.length > 0 && (
                    <div className="mb-2">
                      <div className="text-[10px] uppercase text-muted font-bold mb-1">Historical Events</div>
                      <div className="flex flex-wrap gap-1">
                        {well.events.map((e, i) => (
                          <span key={i} className="text-[10px] px-1.5 py-0.5 bg-section border border-default rounded text-heading">
                            {e.replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <button 
                    className="mt-2 w-full text-xs text-primary font-medium hover:underline text-left"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onWellClick) onWellClick(well.well_id);
                    }}
                  >
                    View Details &rarr;
                  </button>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
      
      <MapLegend />
    </div>
  );
}
