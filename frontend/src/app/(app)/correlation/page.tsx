'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs';
import {
  getWellCorrelation,
  getCorrelationDrillingParameters,
  getFormationRisks
} from '@/lib/api';
import {
  CorrelationResponse,
  CorrelationDrillingParametersResponse,
  FormationRisksResponse,
  FormationRiskRecord
} from '@/lib/types';
import { cn, lithologyColor, eventIcon } from '@/lib/utils';
import {
  Loader2,
  Layers,
  Activity,
  AlertTriangle,
  Table2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Info
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid
} from 'recharts';

const WELL_COLORS = [
  '#2563eb', '#16a34a', '#d97706', '#dc2626',
  '#9333ea', '#0891b2', '#ea580c', '#4f46e5'
];

const METRIC_CONFIG = {
  rop_m_hr: { label: 'ROP (Rate of Penetration)', unit: 'm/hr', domain: [0, 'auto'] },
  wob_kn: { label: 'WOB (Weight on Bit)', unit: 'kN', domain: [0, 'auto'] },
  rpm: { label: 'Drill String RPM', unit: 'RPM', domain: [0, 'auto'] },
  torque_kn_m: { label: 'Surface Torque', unit: 'kN?m', domain: [0, 'auto'] },
  mud_weight_ppg: { label: 'Mud Weight', unit: 'ppg', domain: [8, 16] },
  standpipe_pressure_bar: { label: 'Standpipe Pressure', unit: 'bar', domain: [0, 'auto'] },
  flow_rate_lpm: { label: 'Circulation Flow Rate', unit: 'L/min', domain: [0, 'auto'] }
} as const;

type MetricKey = keyof typeof METRIC_CONFIG;

function CorrelationContent() {
  const searchParams = useSearchParams();
  const [lat, setLat] = useState(searchParams.get('lat') || '27.4728');
  const [lon, setLon] = useState(searchParams.get('lon') || '94.912');
  const [radius, setRadius] = useState(searchParams.get('radius') || '15');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [correlationData, setCorrelationData] = useState<CorrelationResponse | null>(null);
  const [drillingParams, setDrillingParams] = useState<CorrelationDrillingParametersResponse | null>(null);
  const [formationRisks, setFormationRisks] = useState<FormationRisksResponse | null>(null);

  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('rop_m_hr');
  const [expandedFormation, setExpandedFormation] = useState<string | null>(null);

  const handleLoad = async () => {
    setLoading(true);
    setError(null);
    try {
      const latNum = parseFloat(lat);
      const lonNum = parseFloat(lon);
      const radNum = parseFloat(radius);

      const [stratRes, paramsRes, risksRes] = await Promise.all([
        getWellCorrelation(latNum, lonNum, radNum),
        getCorrelationDrillingParameters({ lat: latNum, lon: lonNum, radius_km: radNum }),
        getFormationRisks({ lat: latNum, lon: lonNum, radius_km: radNum })
      ]);

      setCorrelationData(stratRes);
      setDrillingParams(paramsRes);
      setFormationRisks(risksRes);
    } catch (err: any) {
      setError(err?.message || 'Failed to load correlation and risk profiles');
    } finally {
      setLoading(false);
    }
  };

  const chartData = React.useMemo(() => {
    if (!drillingParams || !drillingParams.wells || drillingParams.wells.length === 0) return [];
    const depthMap: Record<number, Record<string, any>> = {};

    drillingParams.wells.forEach((w) => {
      w.parameters.forEach((pt) => {
        if (!depthMap[pt.depth_m]) {
          depthMap[pt.depth_m] = { depth_m: pt.depth_m, formation: pt.formation };
        }
        depthMap[pt.depth_m][w.well_id] = pt[selectedMetric];
      });
    });

    return Object.values(depthMap).sort((a, b) => a.depth_m - b.depth_m);
  }, [drillingParams, selectedMetric]);

  return (
    <ContentLayout>
      <PageHeader
        title="Enhanced Well Correlation"
        description="Multi-well stratigraphic cross-section, depth-matched drilling mechanics, and formation risk matrix"
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardBody className="p-5 flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1">
                Target Latitude
              </label>
              <Input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="27.4728"
              />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1">
                Target Longitude
              </label>
              <Input
                type="number"
                step="any"
                value={lon}
                onChange={(e) => setLon(e.target.value)}
                placeholder="94.912"
              />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted mb-1">
                Search Radius (km)
              </label>
              <Input
                type="number"
                step="1"
                min="1"
                max="100"
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                placeholder="15"
              />
            </div>
            <Button onClick={handleLoad} disabled={loading} className="w-full sm:w-auto h-10 px-6 font-medium">
              {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {loading ? 'Correlating...' : 'Correlate Wells'}
            </Button>
          </CardBody>
        </Card>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {correlationData && (
          <Tabs defaultValue="stratigraphy">
            <div className="flex flex-wrap items-center justify-between border-b border-default mb-6">
              <TabsList className="border-b-0 mb-0">
                <TabsTrigger value="stratigraphy" className="flex items-center gap-2 py-3">
                  <Layers className="w-4 h-4" />
                  <span>Stratigraphy & Casings</span>
                  <Badge variant="info" className="ml-1">{correlationData.wells.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="drilling" className="flex items-center gap-2 py-3">
                  <Activity className="w-4 h-4" />
                  <span>Drilling Parameters</span>
                </TabsTrigger>
                <TabsTrigger value="risks" className="flex items-center gap-2 py-3">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Formation Risk Matrix</span>
                  {formationRisks && (
                    <Badge variant="warning" className="ml-1">
                      {formationRisks.formations.length}
                    </Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value="comparison" className="flex items-center gap-2 py-3">
                  <Table2 className="w-4 h-4" />
                  <span>Offset Comparison</span>
                </TabsTrigger>
              </TabsList>

              <div className="text-xs text-muted py-2">
                Showing <span className="font-semibold text-heading">{correlationData.wells.length} wells</span> within {radius} km
              </div>
            </div>

            {/* TAB 1: Stratigraphy & Casings */}
            <TabsContent value="stratigraphy">
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <div className="lg:col-span-3">
                  <Card>
                    <CardBody className="p-5 overflow-x-auto">
                      <div className="min-w-[650px] flex">
                        {(() => {
                          const scaleMax = correlationData.max_depth_m
                            ? Math.ceil(correlationData.max_depth_m / 1000) * 1000
                            : 5000;
                          const ticks = Array.from(
                            { length: Math.floor(scaleMax / 1000) + 1 },
                            (_, i) => i * 1000
                          );

                          return (
                            <>
                              <div className="w-16 flex flex-col relative shrink-0 border-r border-default-border mr-4">
                                <div className="h-12 flex items-center justify-center font-semibold text-heading text-xs uppercase tracking-wider border-b border-default-border mb-4">
                                  TVD (m)
                                </div>
                                <div className="h-[650px] relative">
                                  {ticks.map((d) => (
                                    <div
                                      key={d}
                                      className="absolute w-full text-right pr-2 text-xs text-muted font-mono font-medium"
                                      style={{ top: `${(d / scaleMax) * 100}%` }}
                                    >
                                      {d}m
                                    </div>
                                  ))}
                                </div>
                              </div>

                              <div className="flex-1 flex gap-4 h-[714px]">
                                {correlationData.wells.map((well) => (
                                  <div
                                    key={well.well_id}
                                    className="flex-1 flex flex-col relative min-w-[140px] group/well"
                                  >
                                    <div className="h-12 flex flex-col items-center justify-center border-b border-default-border mb-4 px-2 text-center">
                                      <Link
                                        href={`/nearby-wells/${encodeURIComponent(well.well_id)}`}
                                        className="font-semibold text-heading text-xs hover:text-primary transition-colors truncate max-w-full inline-flex items-center gap-1"
                                        title={well.name}
                                      >
                                        <span className="truncate">{well.name}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0 opacity-50 group-hover/well:opacity-100" />
                                      </Link>
                                      <span className="text-[10px] text-muted font-mono">
                                        {well.well_id}
                                      </span>
                                    </div>

                                    <div className="flex-1 relative bg-slate-50/70 border border-default-border rounded shadow-inner">
                                      {well.formations.map((f, i) => {
                                        const topPct = (f.top_depth_m / scaleMax) * 100;
                                        const hPct =
                                          ((f.base_depth_m - f.top_depth_m) / scaleMax) * 100;
                                        return (
                                          <div
                                            key={i}
                                            className="group absolute w-full border-b border-black/10 flex items-center justify-center cursor-pointer hover:brightness-95 hover:z-40 transition-all"
                                            style={{
                                              top: `${topPct}%`,
                                              height: `${hPct}%`,
                                              backgroundColor: lithologyColor(f.lithology)
                                            }}
                                          >
                                            {hPct > 2 && (
                                              <span className="text-[10px] font-semibold text-black/70 rotate-90 truncate max-w-full px-1 drop-shadow-sm select-none">
                                                {f.name}
                                              </span>
                                            )}

                                            <div className="hidden group-hover:block absolute z-50 left-[105%] top-0 bg-white shadow-xl border border-slate-200 rounded-md p-3 text-xs w-52 text-left text-slate-700 pointer-events-none">
                                              <div className="font-bold text-slate-900 text-sm mb-1">
                                                {f.name || 'Unnamed Formation'}
                                              </div>
                                              <div className="grid grid-cols-2 gap-1 mb-1">
                                                <span className="text-slate-500">Lithology:</span>
                                                <span className="font-medium capitalize text-slate-900">
                                                  {f.lithology}
                                                </span>
                                                <span className="text-slate-500">Top TVD:</span>
                                                <span className="font-medium text-slate-900 font-mono">
                                                  {f.top_depth_m}m
                                                </span>
                                                <span className="text-slate-500">Base TVD:</span>
                                                <span className="font-medium text-slate-900 font-mono">
                                                  {f.base_depth_m}m
                                                </span>
                                              </div>
                                              <div className="mt-1 pt-1 border-t border-slate-100 font-semibold text-primary">
                                                Thickness: {f.base_depth_m - f.top_depth_m}m
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}

                                      {well.casings?.map((c, i) => {
                                        const topPct = (c.depth_m / scaleMax) * 100;
                                        return (
                                          <div
                                            key={`c-${i}`}
                                            className="group absolute w-full border-t-2 border-slate-800 z-30 cursor-ns-resize"
                                            style={{ top: `${topPct}%` }}
                                          >
                                            <div className="hidden group-hover:block absolute z-50 left-[105%] -top-4 bg-slate-900 text-white shadow-lg rounded px-2 py-1 text-xs whitespace-nowrap pointer-events-none">
                                              {c.size_in}" Casing Shoe @ {c.depth_m}m
                                            </div>
                                          </div>
                                        );
                                      })}

                                      {well.events?.map((ev, i) => {
                                        const topPct = (ev.depth_m / scaleMax) * 100;
                                        const Icon = eventIcon(ev.type);
                                        return (
                                          <div
                                            key={`e-${i}`}
                                            className="group absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 bg-white rounded-full p-1.5 shadow-md border-2 border-slate-200 text-red-500 cursor-pointer hover:border-red-400 hover:scale-110 transition-transform"
                                            style={{ top: `${topPct}%` }}
                                          >
                                            <span className="text-sm">{Icon}</span>
                                            <div className="hidden group-hover:flex flex-col absolute z-50 left-[120%] top-1/2 -translate-y-1/2 bg-white shadow-2xl border border-slate-200 rounded-lg p-3 text-xs w-60 text-left pointer-events-none">
                                              <div className="font-bold text-slate-900 uppercase mb-2 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                                                <span className="text-red-500">{Icon}</span>
                                                {ev.type.replace(/_/g, ' ')}
                                              </div>
                                              {ev.description && (
                                                <div className="mb-2 text-slate-600 italic">
                                                  "{ev.description}"
                                                </div>
                                              )}
                                              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 bg-slate-50 p-2 rounded">
                                                <span className="text-slate-500">Depth:</span>
                                                <span className="font-semibold text-slate-900 font-mono">
                                                  {ev.depth_m}m
                                                </span>
                                                <span className="text-slate-500">NPT Loss:</span>
                                                <span className="font-semibold text-red-600 font-mono">
                                                  {ev.npt_hours} hrs
                                                </span>
                                                <span className="text-slate-500">Mud Wt:</span>
                                                <span className="font-semibold text-slate-900 font-mono">
                                                  {ev.mud_weight_ppg} ppg
                                                </span>
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </CardBody>
                  </Card>
                </div>

                <div className="lg:col-span-1 space-y-6">
                  <Card>
                    <CardBody className="p-5">
                      <h3 className="font-semibold text-heading mb-4 text-sm uppercase tracking-wider">
                        Lithology Legend
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          'Sandstone', 'Shale', 'Limestone', 'Siltstone',
                          'Claystone', 'Dolomite', 'Basalt', 'Coal'
                        ].map((lith) => (
                          <div key={lith} className="flex items-center gap-2">
                            <div
                              className="w-3.5 h-3.5 rounded-sm border border-default-border shrink-0"
                              style={{ backgroundColor: lithologyColor(lith) }}
                            />
                            <span className="text-xs text-heading capitalize">{lith}</span>
                          </div>
                        ))}
                      </div>

                      <h3 className="font-semibold text-heading mt-6 mb-3 text-sm uppercase tracking-wider">
                        Well Markers
                      </h3>
                      <div className="space-y-2.5 text-xs">
                        <div className="flex items-center gap-2">
                          <div className="w-4 h-4 flex items-center justify-center bg-white rounded-full border border-slate-300 shadow-sm text-red-500 text-[10px]">
                            ?
                          </div>
                          <span className="text-heading">Drilling Incident (Kick / Loss / Stuck)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-5 h-[3px] bg-slate-800 rounded" />
                          <span className="text-heading">Casing Shoe Setting Depth</span>
                        </div>
                      </div>
                    </CardBody>
                  </Card>

                  <Card>
                    <CardBody className="p-5">
                      <div className="flex items-center gap-2 text-primary font-semibold text-sm mb-2">
                        <Info className="w-4 h-4" />
                        <span>Correlation Insights</span>
                      </div>
                      <p className="text-xs text-muted leading-relaxed">
                        Lithological transitions aligned across depths highlight regional dip and thickness variations. Hover over intervals and markers for specific formation tops and historical NPT incidents.
                      </p>
                    </CardBody>
                  </Card>
                </div>
              </div>
            </TabsContent>

            {/* TAB 2: Drilling Parameters & Mechanics */}
            <TabsContent value="drilling">
              <Card>
                <CardBody className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <div>
                      <h3 className="font-semibold text-heading text-base">
                        Depth Profile Comparison: {METRIC_CONFIG[selectedMetric].label}
                      </h3>
                      <p className="text-xs text-muted mt-1">
                        Compare continuous drilling mechanics and hydraulics across offset wells to optimize upcoming well planning.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                      {(Object.keys(METRIC_CONFIG) as MetricKey[]).map((key) => (
                        <button
                          key={key}
                          onClick={() => setSelectedMetric(key)}
                          className={cn(
                            'px-3 py-1.5 text-xs font-medium rounded-md transition-colors',
                            selectedMetric === key
                              ? 'bg-white text-primary shadow-sm font-semibold'
                              : 'text-muted hover:text-heading'
                          )}
                        >
                          {key === 'rop_m_hr' ? 'ROP' :
                           key === 'wob_kn' ? 'WOB' :
                           key === 'rpm' ? 'RPM' :
                           key === 'torque_kn_m' ? 'Torque' :
                           key === 'mud_weight_ppg' ? 'Mud Wt' :
                           key === 'standpipe_pressure_bar' ? 'SPP' : 'Flow'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {chartData.length > 0 ? (
                    <div className="h-[520px] w-full pt-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 25 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="depth_m"
                            label={{ value: 'Measured Depth (m)', position: 'insideBottom', offset: -15, fill: '#64748b', fontSize: 12 }}
                            tick={{ fill: '#64748b', fontSize: 11 }}
                          />
                          <YAxis
                            label={{
                              value: `${METRIC_CONFIG[selectedMetric].label} (${METRIC_CONFIG[selectedMetric].unit})`,
                              angle: -90,
                              position: 'insideLeft',
                              fill: '#64748b',
                              fontSize: 12
                            }}
                            tick={{ fill: '#64748b', fontSize: 11 }}
                            domain={METRIC_CONFIG[selectedMetric].domain as any}
                          />
                          <Tooltip
                            contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                            formatter={(value: any, name: any) => [
                              `${Number(value).toFixed(2)} ${METRIC_CONFIG[selectedMetric].unit}`,
                              drillingParams?.wells.find(w => w.well_id === name)?.well_name || name
                            ]}
                            labelFormatter={(depth) => `Depth: ${depth}m`}
                          />
                          <Legend
                            verticalAlign="top"
                            align="right"
                            wrapperStyle={{ paddingBottom: '15px', fontSize: '12px' }}
                            formatter={(value) => drillingParams?.wells.find(w => w.well_id === value)?.well_name || value}
                          />
                          {drillingParams?.wells.map((well, idx) => (
                            <Line
                              key={well.well_id}
                              type="monotone"
                              dataKey={well.well_id}
                              stroke={WELL_COLORS[idx % WELL_COLORS.length]}
                              strokeWidth={2}
                              dot={false}
                              activeDot={{ r: 5 }}
                              name={well.well_id}
                            />
                          ))}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="py-16 text-center text-muted text-sm">
                      No drilling parameter log data available for the selected radius.
                    </div>
                  )}
                </CardBody>
              </Card>
            </TabsContent>

            {/* TAB 3: Formation Risk Matrix */}
            <TabsContent value="risks">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-heading text-base">
                      Formation-Specific Geo-Hazard Risk Matrix
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      Statistical aggregation of kicks, loss of circulation, differential sticking, and non-productive time across penetrated formations.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {formationRisks?.formations.map((f: FormationRiskRecord) => {
                    const isExpanded = expandedFormation === f.formation_name;
                    return (
                      <Card key={f.formation_name} className="border border-default-border hover:border-slate-300 transition-colors">
                        <CardBody className="p-5">
                          <div
                            className="flex flex-wrap items-center justify-between gap-4 cursor-pointer select-none"
                            onClick={() => setExpandedFormation(isExpanded ? null : f.formation_name)}
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className="w-4 h-10 rounded border border-black/10 shrink-0"
                                style={{ backgroundColor: lithologyColor(f.lithology) }}
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="font-bold text-heading text-base">
                                    {f.formation_name}
                                  </h4>
                                  <Badge
                                    variant={
                                      f.risk_level === 'Critical' ? 'critical' :
                                      f.risk_level === 'High' ? 'high' :
                                      f.risk_level === 'Medium' ? 'medium' : 'low'
                                    }
                                  >
                                    {f.risk_level} Risk ({f.risk_score}/100)
                                  </Badge>
                                </div>
                                <div className="text-xs text-muted flex items-center gap-2 mt-1">
                                  <span className="capitalize font-medium text-slate-700">{f.lithology}</span>
                                  <span>?</span>
                                  <span>Penetrated in <strong className="text-slate-800">{f.wells_penetrated} wells</strong></span>
                                  <span>?</span>
                                  <span>Depth: <strong className="text-slate-800 font-mono">{f.avg_top_depth_m}m - {f.avg_base_depth_m}m</strong> (~{f.avg_thickness_m}m thick)</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-6">
                              <div className="flex items-center gap-4 text-xs font-mono">
                                <div className="text-center">
                                  <div className="text-muted text-[10px] uppercase font-sans">Kicks</div>
                                  <div className={cn('font-bold', f.kick_count > 0 ? 'text-red-600' : 'text-slate-700')}>
                                    {f.kick_count}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-muted text-[10px] uppercase font-sans">Losses</div>
                                  <div className={cn('font-bold', f.loss_count > 0 ? 'text-amber-600' : 'text-slate-700')}>
                                    {f.loss_count}
                                  </div>
                                </div>
                                <div className="text-center">
                                  <div className="text-muted text-[10px] uppercase font-sans">Stuck Pipe</div>
                                  <div className={cn('font-bold', f.stuck_pipe_count > 0 ? 'text-red-600' : 'text-slate-700')}>
                                    {f.stuck_pipe_count}
                                  </div>
                                </div>
                                <div className="text-center border-l pl-4 border-slate-200">
                                  <div className="text-muted text-[10px] uppercase font-sans">Total NPT</div>
                                  <div className={cn('font-bold', f.total_npt_hours > 0 ? 'text-red-600' : 'text-slate-700')}>
                                    {f.total_npt_hours}h
                                  </div>
                                </div>
                              </div>

                              <button className="text-muted hover:text-heading p-1">
                                {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                              </button>
                            </div>
                          </div>

                          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-3 rounded bg-amber-50/60 border border-amber-200/60 text-xs">
                              <span className="font-semibold text-amber-900 block mb-1">
                                Primary Hazard Identified:
                              </span>
                              <span className="text-amber-800">{f.primary_hazard}</span>
                            </div>
                            <div className="p-3 rounded bg-blue-50/60 border border-blue-200/60 text-xs">
                              <span className="font-semibold text-blue-900 block mb-1">
                                Engineering Mitigation Protocol:
                              </span>
                              <span className="text-blue-800">{f.recommended_mitigation}</span>
                            </div>
                          </div>

                          {isExpanded && f.incident_samples && f.incident_samples.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-slate-100">
                              <h5 className="text-xs font-semibold text-heading mb-3 uppercase tracking-wider">
                                Recorded Offset Incidents ({f.incident_samples.length})
                              </h5>
                              <div className="space-y-2">
                                {f.incident_samples.map((inc, i) => (
                                  <div key={i} className="p-3 rounded bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-heading">{inc.well_name}</span>
                                      <Badge variant="danger" className="capitalize">
                                        {inc.type.replace(/_/g, ' ')}
                                      </Badge>
                                      <span className="text-slate-500 font-mono">@ {inc.depth_m}m</span>
                                    </div>
                                    <div className="flex items-center gap-4">
                                      <span className="text-slate-600 italic">"{inc.description}"</span>
                                      <span className="font-semibold text-red-600 font-mono shrink-0">
                                        +{inc.npt_hours}h NPT
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </CardBody>
                      </Card>
                    );
                  })}
                </div>
              </div>
            </TabsContent>

            {/* TAB 4: Offset Well Comparison Table */}
            <TabsContent value="comparison">
              <Card>
                <CardBody className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-default-border bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-muted">
                          <th className="p-4">Well Identifier</th>
                          <th className="p-4">Total Depth</th>
                          <th className="p-4">Formations</th>
                          <th className="p-4">Casings</th>
                          <th className="p-4">Incidents</th>
                          <th className="p-4">NPT Impact</th>
                          <th className="p-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-default-border">
                        {correlationData.wells.map((well) => {
                          const totalNpt = well.events?.reduce((acc, ev) => acc + (ev.npt_hours || 0), 0) || 0;
                          return (
                            <tr key={well.well_id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="p-4">
                                <div className="font-semibold text-heading">{well.name}</div>
                                <div className="text-xs text-muted font-mono">{well.well_id}</div>
                              </td>
                              <td className="p-4 font-mono font-medium text-slate-800">
                                {well.total_depth_m ? `${well.total_depth_m}m` : '--'}
                              </td>
                              <td className="p-4">
                                <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                                  {well.formations.slice(0, 3).map((f, i) => (
                                    <span
                                      key={i}
                                      className="px-2 py-0.5 rounded text-[11px] font-medium border border-slate-200"
                                      style={{ backgroundColor: lithologyColor(f.lithology) }}
                                    >
                                      {f.name}
                                    </span>
                                  ))}
                                  {well.formations.length > 3 && (
                                    <span className="text-xs text-muted">+{well.formations.length - 3} more</span>
                                  )}
                                </div>
                              </td>
                              <td className="p-4 font-mono text-xs text-slate-600">
                                {well.casings?.length || 0} strings
                              </td>
                              <td className="p-4">
                                {well.events && well.events.length > 0 ? (
                                  <Badge variant="danger">
                                    {well.events.length} event{well.events.length > 1 ? 's' : ''}
                                  </Badge>
                                ) : (
                                  <Badge variant="success">0 incidents</Badge>
                                )}
                              </td>
                              <td className="p-4 font-mono font-semibold text-xs">
                                {totalNpt > 0 ? (
                                  <span className="text-red-600">{totalNpt} hrs</span>
                                ) : (
                                  <span className="text-slate-400">0 hrs</span>
                                )}
                              </td>
                              <td className="p-4 text-right">
                                <Link
                                  href={`/nearby-wells/${encodeURIComponent(well.well_id)}`}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                                >
                                  <span>Dossier</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </ContentLayout>
  );
}

export default function CorrelationPage() {
  return (
    <React.Suspense fallback={null}>
      <CorrelationContent />
    </React.Suspense>
  );
}
