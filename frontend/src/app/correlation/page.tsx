'use client'

import { useState } from 'react'
import { getWellCorrelation } from '@/lib/api'
import { CorrelationWell, CorrelationResponse } from '@/lib/types'
import { lithologyColor, eventIcon } from '@/lib/utils'

export default function CorrelationPage() {
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [radius, setRadius] = useState('10')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<CorrelationWell[]>([])
  const [maxDepth, setMaxDepth] = useState(5000)
  
  const handleLoad = async () => {
    if (!lat || !lon || !radius) return
    setLoading(true)
    setError('')
    try {
      const result: CorrelationResponse = await getWellCorrelation(Number(lat), Number(lon), Number(radius))
      setData(result.wells || [])
      setMaxDepth(result.max_depth_m || 5000)
    } catch (err: any) {
      const errMsg = typeof err?.message === 'string' ? err.message : 'Failed to load correlation data'
      setError(errMsg)
    } finally {
      setLoading(false)
    }
  }

  // Compute display max depth from wells if available
  const displayMaxDepth = data.length > 0
    ? Math.max(...data.map(w => w.total_depth_m || 0), maxDepth)
    : maxDepth
  
  return (
    <div className="flex flex-col h-full gap-4 p-4">
      <div className="card p-4">
        <h2 className="text-xl font-bold mb-4">Well Correlation</h2>
        <div className="flex gap-4 items-end">
          <div>
            <label className="label">Latitude</label>
            <input type="number" className="input-field" value={lat} onChange={e => setLat(e.target.value)} placeholder="e.g. 52.12" />
          </div>
          <div>
            <label className="label">Longitude</label>
            <input type="number" className="input-field" value={lon} onChange={e => setLon(e.target.value)} placeholder="e.g. 4.3" />
          </div>
          <div>
            <label className="label">Radius (km)</label>
            <input type="number" className="input-field" value={radius} onChange={e => setRadius(e.target.value)} placeholder="10" />
          </div>
          <button className="btn-primary h-10 px-6" onClick={handleLoad} disabled={loading}>
            {loading ? 'Loading...' : 'Load Wells'}
          </button>
        </div>
        {error && <div className="text-drill-red mt-2">{error}</div>}
      </div>

      <div className="card-body overflow-auto flex-1 flex flex-col relative bg-navy-950 p-4 border border-navy-800 rounded-xl min-h-[500px]">
        {data.length > 0 ? (
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-gray-100">Found {data.length} Wells</h3>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400">
            Enter location and click Load Wells to view correlation
          </div>
        )}
        
        {data.length > 0 && (
          <div className="flex relative">
            {/* Depth Scale */}
            <div className="w-16 flex-shrink-0 flex flex-col mr-4 border-r border-navy-800 text-xs text-gray-400 relative" style={{ height: '500px' }}>
              {[0, 1000, 2000, 3000, 4000, 5000].map(d => {
                if (d > displayMaxDepth) return null
                const topPct = (d / displayMaxDepth) * 100
                return (
                  <div key={d} className="absolute w-full border-t border-navy-700 right-0" style={{ top: `${topPct}%` }}>
                    <span className="absolute -top-3 right-2">{d}m</span>
                  </div>
                )
              })}
            </div>

            {/* Well Columns */}
            <div className="flex gap-8 overflow-x-auto pb-4">
              {data.map(well => (
                <div key={well.well_id} className="w-[200px] flex-shrink-0 flex flex-col">
                  <div className="text-center font-semibold mb-2 truncate text-sm" title={well.name || well.well_id}>
                    {well.name || well.well_id}
                  </div>
                  <div className="relative w-full border border-navy-700 bg-navy-900 rounded overflow-hidden" style={{ height: '500px' }}>
                    {/* Formations */}
                    {well.formations?.map((f, i) => {
                      const topPct = ((f.top_depth_m || 0) / displayMaxDepth) * 100
                      const heightPct = (((f.base_depth_m || 0) - (f.top_depth_m || 0)) / displayMaxDepth) * 100
                      return (
                        <div key={i} className="absolute w-full flex items-center justify-center opacity-80 border-b border-navy-950 text-xs font-bold text-navy-950" style={{ top: `${topPct}%`, height: `${heightPct}%`, backgroundColor: lithologyColor(f.lithology) }}>
                           {heightPct > 2 && f.name}
                        </div>
                      )
                    })}
                    {/* Events */}
                    {well.events?.map((e, i) => {
                      const topPct = ((e.depth_m || 0) / displayMaxDepth) * 100
                      const icon = eventIcon(e.type)
                      return (
                        <div key={i} className="absolute left-2 z-10 bg-navy-900 rounded-full p-0.5 border border-drill-cyan shadow text-drill-red text-sm" style={{ top: `calc(${topPct}% - 12px)` }} title={`${e.type}: ${e.description || ''}`}>
                           {icon}
                        </div>
                      )
                    })}
                    {/* Casing Shoes */}
                    {well.casings?.map((cs, i) => {
                      const topPct = ((cs.depth_m || 0) / displayMaxDepth) * 100
                      return (
                        <div key={i} className="absolute w-full border-t-2 border-gray-100 z-10" style={{ top: `${topPct}%` }} title={`Casing: ${cs.size_in}" at ${cs.depth_m}m`} />
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      
      <div className="card p-4">
        <h4 className="font-bold mb-2">Legend</h4>
        <div className="flex gap-4 flex-wrap text-sm text-gray-300">
           <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-full" style={{ backgroundColor: lithologyColor('sandstone') }}></div> Sandstone</div>
           <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-full" style={{ backgroundColor: lithologyColor('shale') }}></div> Shale</div>
           <div className="flex items-center gap-2"><div className="w-4 h-4 rounded-full" style={{ backgroundColor: lithologyColor('limestone') }}></div> Limestone</div>
           <div className="flex items-center gap-2 ml-4"><div className="w-4 h-0 border-t-2 border-gray-100"></div> Casing Shoe</div>
        </div>
      </div>
    </div>
  )
}
