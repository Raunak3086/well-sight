'use client'

import { useState, useEffect } from 'react'
import { generateReport } from '@/lib/api'
import { FileDown, FileText, AlertTriangle } from 'lucide-react'

export default function ReportsPage() {
  const [lat, setLat] = useState('52.1')
  const [lon, setLon] = useState('4.3')
  const [radius, setRadius] = useState('10')
  const [depth, setDepth] = useState('3000')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<{date: string, params: string}[]>([])

  useEffect(() => {
    const saved = localStorage.getItem('nwis_report_history')
    if (saved) setHistory(JSON.parse(saved))
  }, [])

  const saveHistory = () => {
    const newHist = [{ date: new Date().toLocaleString(), params: `${radius}km around ${lat}, ${lon}` }, ...history].slice(0, 10)
    setHistory(newHist)
    localStorage.setItem('nwis_report_history', JSON.stringify(newHist))
  }

  const handleGenerate = async () => {
    setGenerating(true)
    setError('')
    try {
      await generateReport({
        lat: Number(lat),
        lon: Number(lon),
        radius_km: Number(radius),
        total_depth: Number(depth),
      })
      saveHistory()
    } catch (err: any) {
      const errMsg = typeof err?.message === 'string' ? err.message : 'Failed to generate report'
      setError(errMsg)
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="flex gap-6 p-4 h-full max-w-6xl mx-auto">
      <div className="flex-1 flex flex-col gap-6">
        <h2 className="text-xl font-bold">Risk Assessment Reports</h2>
        
        <div className="card p-6 flex flex-col gap-4">
          <h3 className="text-lg font-semibold border-b border-navy-800 pb-2">Target Location Configuration</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Target Latitude</label>
              <input type="number" className="input-field" value={lat} onChange={e => setLat(e.target.value)} />
            </div>
            <div>
              <label className="label">Target Longitude</label>
              <input type="number" className="input-field" value={lon} onChange={e => setLon(e.target.value)} />
            </div>
            <div>
              <label className="label">Search Radius (km)</label>
              <input type="number" className="input-field" value={radius} onChange={e => setRadius(e.target.value)} />
            </div>
            <div>
              <label className="label">Target Depth (m)</label>
              <input type="number" className="input-field" value={depth} onChange={e => setDepth(e.target.value)} />
            </div>
          </div>
          
          <div className="mt-4 flex gap-4">
            <button className="btn-primary flex items-center gap-2" onClick={handleGenerate} disabled={generating}>
              <FileDown size={18} /> {generating ? 'Generating PDF...' : 'Generate Report PDF'}
            </button>
          </div>
          {error && <div className="text-drill-red mt-2 text-sm">{error}</div>}
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="kpi-card">
            <div className="kpi-label">Offset Wells Analyzed</div>
            <div className="kpi-value text-drill-cyan">14</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">High Risk Incidents</div>
            <div className="kpi-value text-drill-red">3</div>
          </div>
          <div className="kpi-card border border-drill-orange">
             <div className="kpi-label flex items-center gap-2 text-drill-orange"><AlertTriangle size={16} /> Primary Risk Factor</div>
             <div className="text-xl font-bold mt-1 text-gray-100">Loss of Circulation</div>
          </div>
        </div>
        
        <div className="card p-4">
           <h3 className="font-semibold mb-3">Report Contents Preview</h3>
           <ul className="list-disc pl-5 text-gray-300 space-y-2 text-sm">
             <li>Geological Overview & Offset Well Analysis within {radius}km</li>
             <li>Historical NPT (Non-Productive Time) Breakdown</li>
             <li>Predicted Lithology Column to {depth}m</li>
             <li>Drilling Hazards & Risk Mitigation Recommendations</li>
             <li>Casing Design Implications</li>
           </ul>
        </div>
      </div>

      <div className="w-80 flex flex-col gap-4">
        <div className="card p-4 h-full">
          <h3 className="font-bold mb-4">Report History</h3>
          <div className="flex flex-col gap-3">
            {history.length === 0 && <p className="text-gray-500 text-sm">No reports generated yet.</p>}
            {history.map((h, i) => (
              <div key={i} className="flex items-start gap-3 p-3 bg-navy-950 rounded border border-navy-800">
                <FileText size={20} className="text-drill-cyan mt-1 flex-shrink-0" />
                <div>
                  <div className="text-sm font-medium text-gray-100 mb-1">{h.params}</div>
                  <div className="text-xs text-gray-500">{h.date}</div>
                  <button className="text-xs text-drill-cyan hover:underline mt-2">Download Again</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
