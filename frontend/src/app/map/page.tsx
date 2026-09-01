"use client";

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { assessLocation } from '@/lib/api';
import type { LocationAssessment } from '@/lib/types';
import { riskColor } from '@/lib/utils';
import { Loader2, AlertCircle } from 'lucide-react';

const MapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => <div className="h-full w-full flex items-center justify-center bg-navy-800 rounded-lg text-gray-400">Loading map...</div>
});

export default function MapPage() {
  const [lat, setLat] = useState(27.4728);
  const [lon, setLon] = useState(94.912);
  const [radius, setRadius] = useState(10);
  const [depth, setDepth] = useState(3000);
  const [formation, setFormation] = useState('sandstone');
  const [trajectory, setTrajectory] = useState('vertical');

  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await assessLocation({
        lat,
        lon,
        radius_km: radius,
        total_depth: depth,
        target_formation: formation,
        well_trajectory: trajectory,
      });
      setAssessment(data);
    } catch (err) {
      console.error(err);
      setError('Failed to analyze location.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    handleAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-[calc(100vh-4rem)] bg-navy-950 text-gray-100">
      {/* Left Panel */}
      <div className="w-80 bg-navy-900 border-r border-navy-800 p-4 flex flex-col gap-4 overflow-y-auto">
        <h2 className="text-xl font-bold mb-2">Location Setup</h2>
        
        <div className="space-y-1">
          <label className="label">Latitude</label>
          <input 
            type="number" step="any" 
            className="input-field" 
            value={lat} onChange={(e) => setLat(Number(e.target.value))} 
          />
        </div>
        
        <div className="space-y-1">
          <label className="label">Longitude</label>
          <input 
            type="number" step="any" 
            className="input-field" 
            value={lon} onChange={(e) => setLon(Number(e.target.value))} 
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="label">Analysis Radius (km)</label>
            <span className="text-xs text-drill-cyan">{radius} km</span>
          </div>
          <input 
            type="range" min="1" max="50" 
            className="w-full accent-drill-cyan" 
            value={radius} onChange={(e) => setRadius(Number(e.target.value))} 
          />
        </div>

        <div className="space-y-1">
          <label className="label">Total Depth (m)</label>
          <input 
            type="number" step="100" 
            className="input-field" 
            value={depth} onChange={(e) => setDepth(Number(e.target.value))} 
          />
        </div>

        <div className="space-y-1">
          <label className="label">Target Formation</label>
          <select 
            className="input-field" 
            value={formation} onChange={(e) => setFormation(e.target.value)}
          >
            <option value="sandstone">Sandstone</option>
            <option value="shale">Shale</option>
            <option value="limestone">Limestone</option>
            <option value="carbonate">Carbonate</option>
            <option value="dolomite">Dolomite</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="label">Well Trajectory</label>
          <select 
            className="input-field" 
            value={trajectory} onChange={(e) => setTrajectory(e.target.value)}
          >
            <option value="vertical">Vertical</option>
            <option value="directional">Directional</option>
            <option value="horizontal">Horizontal</option>
            <option value="erd">ERD</option>
          </select>
        </div>

        <button 
          className="btn-primary mt-4 flex items-center justify-center gap-2"
          onClick={handleAnalyze}
          disabled={isLoading}
        >
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          Analyze Location
        </button>
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col p-4 overflow-y-auto space-y-4">
        {error && (
          <div className="bg-red-500/10 border border-red-500 text-red-500 p-3 rounded-lg flex items-center gap-2">
            <AlertCircle className="h-5 w-5" />
            {error}
          </div>
        )}

        {/* Top: Metrics Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="kpi-card">
            <h3 className="kpi-label">Risk Probability</h3>
            <div className="kpi-value">
              {isLoading ? <div className="h-8 w-16 bg-navy-800 animate-pulse rounded" /> : (
                assessment?.risk_prediction.high_risk_probability != null 
                  ? `${Math.round(assessment.risk_prediction.high_risk_probability * 100)}%`
                  : 'N/A'
              )}
            </div>
          </div>
          <div className="kpi-card">
            <h3 className="kpi-label">Predicted NPT</h3>
            <div className="kpi-value">
              {isLoading ? <div className="h-8 w-16 bg-navy-800 animate-pulse rounded" /> : (
                assessment?.risk_prediction.predicted_npt_hours != null 
                  ? `${Math.round(assessment.risk_prediction.predicted_npt_hours)} hrs`
                  : 'N/A'
              )}
            </div>
          </div>
          <div className="kpi-card">
            <h3 className="kpi-label">Risk Category</h3>
            <div className={`kpi-value ${assessment ? riskColor(assessment.risk_prediction.risk_category) : ''}`}>
              {isLoading ? <div className="h-8 w-24 bg-navy-800 animate-pulse rounded" /> : (
                assessment?.risk_prediction.risk_category || 'N/A'
              )}
            </div>
          </div>
        </div>

        {/* Middle: Leaflet Map */}
        <div className="card flex-1 min-h-[400px]">
          {assessment ? (
            <MapView center={[lat, lon]} wells={assessment.nearby_wells} radius={radius} />
          ) : (
            <div className="h-full w-full bg-navy-900 rounded-lg animate-pulse" />
          )}
        </div>

        {/* Bottom: Factors & Table */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold text-lg">Key Risk Factors</h3>
            </div>
            <div className="card-body max-h-[300px] overflow-y-auto">
              {isLoading ? (
                <div className="space-y-2">
                  <div className="h-10 bg-navy-800 animate-pulse rounded" />
                  <div className="h-10 bg-navy-800 animate-pulse rounded" />
                </div>
              ) : assessment?.risk_factors.map((factor, i) => (
                <div key={i} className="mb-3 p-3 bg-navy-800 rounded border border-navy-700 flex flex-col gap-1">
                  <div className="flex justify-between items-center">
                    <span className="font-medium">{factor.factor}</span>
                    <span className={`text-xs px-2 py-1 rounded-full uppercase tracking-wider font-semibold 
                      ${factor.severity === 'critical' ? 'badge-critical' : factor.severity === 'high' ? 'badge-high' : factor.severity === 'medium' ? 'badge-medium' : 'badge-low'}`}>
                      {factor.severity}
                    </span>
                  </div>
                  <p className="text-sm text-gray-400">{factor.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="font-semibold text-lg">Nearby Wells</h3>
            </div>
            <div className="card-body overflow-x-auto max-h-[300px] overflow-y-auto">
              {isLoading ? (
                <div className="h-32 bg-navy-800 animate-pulse rounded" />
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-gray-400 uppercase bg-navy-800/50 sticky top-0">
                    <tr>
                      <th className="px-4 py-2">Well Name</th>
                      <th className="px-4 py-2">Distance</th>
                      <th className="px-4 py-2">Events</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assessment?.nearby_wells.map(well => (
                      <tr key={well.well_id} className="border-b border-navy-800 hover:bg-navy-800/50">
                        <td className="px-4 py-2 font-medium">{well.name}</td>
                        <td className="px-4 py-2">{well.distance_km.toFixed(2)} km</td>
                        <td className="px-4 py-2">
                          <div className="flex flex-wrap gap-1">
                            {well.events.length > 0 ? well.events.map(e => (
                              <span key={e} className="text-xs bg-navy-900 border border-navy-700 px-1 py-0.5 rounded">
                                {e.replace('_', ' ')}
                              </span>
                            )) : <span className="text-gray-500">None</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
