'use client';

import React, { useState, useMemo } from 'react';
import type { WirelineLogEntry } from '@/lib/types';
import { lithologyColor, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  Activity,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Info,
} from 'lucide-react';

export interface WellLogTrackViewProps {
  logs: WirelineLogEntry[];
  height?: number;
  className?: string;
  wellName?: string;
}

// Track configuration constants
const TRACK_WIDTHS = {
  depth: 60,
  track1_gr: 160,
  track2_res: 160,
  track3_por: 170,
  track4_lith: 100,
};

const TOTAL_SVG_WIDTH =
  TRACK_WIDTHS.depth +
  TRACK_WIDTHS.track1_gr +
  TRACK_WIDTHS.track2_res +
  TRACK_WIDTHS.track3_por +
  TRACK_WIDTHS.track4_lith; // 650px

const HEADER_HEIGHT = 70;

export function WellLogTrackView({
  logs = [],
  height = 600,
  className,
  wellName,
}: WellLogTrackViewProps) {
  // Guard against empty logs
  if (!logs || logs.length === 0) {
    return (
      <EmptyState
        title="No Wireline Log Data"
        description="No digital wireline curves or lithology logs are available for this well."
        icon={<Activity className="w-10 h-10 text-slate-400" />}
      />
    );
  }

  // Determine overall depth extents
  const { minOverallDepth, maxOverallDepth } = useMemo(() => {
    let minD = Infinity;
    let maxD = -Infinity;
    for (const l of logs) {
      if (l.depth_m < minD) minD = l.depth_m;
      if (l.depth_m > maxD) maxD = l.depth_m;
    }
    if (minD === Infinity) minD = 0;
    if (maxD === -Infinity) maxD = 1000;
    return { minOverallDepth: Math.floor(minD), maxOverallDepth: Math.ceil(maxD) };
  }, [logs]);

  // Zoom / depth window state
  const [zoomRange, setZoomRange] = useState<[number, number]>([
    minOverallDepth,
    maxOverallDepth,
  ]);

  const [activeDepth, setActiveDepth] = useState<number | null>(null);
  const [hoveredLog, setHoveredLog] = useState<WirelineLogEntry | null>(null);

  // Filter logs within active zoom window and sort by depth
  const visibleLogs = useMemo(() => {
    const [zMin, zMax] = zoomRange;
    return logs
      .filter((l) => l.depth_m >= zMin && l.depth_m <= zMax)
      .sort((a, b) => a.depth_m - b.depth_m);
  }, [logs, zoomRange]);

  const plotDepthMin = zoomRange[0];
  const plotDepthMax = zoomRange[1] > zoomRange[0] ? zoomRange[1] : zoomRange[0] + 10;
  const plotHeight = height - HEADER_HEIGHT;

  // Depth to Y-coordinate mapping function
  const depthToY = (d: number): number => {
    return HEADER_HEIGHT + ((d - plotDepthMin) / (plotDepthMax - plotDepthMin)) * plotHeight;
  };

  // Y-coordinate to Depth mapping function
  const yToDepth = (y: number): number => {
    const clampedY = Math.max(HEADER_HEIGHT, Math.min(HEADER_HEIGHT + plotHeight, y));
    const ratio = (clampedY - HEADER_HEIGHT) / plotHeight;
    return plotDepthMin + ratio * (plotDepthMax - plotDepthMin);
  };

  // Track X-coordinates
  const xDepthStart = 0;
  const xTrack1Start = TRACK_WIDTHS.depth;
  const xTrack2Start = xTrack1Start + TRACK_WIDTHS.track1_gr;
  const xTrack3Start = xTrack2Start + TRACK_WIDTHS.track2_res;
  const xTrack4Start = xTrack3Start + TRACK_WIDTHS.track3_por;

  // Coordinate transforms for curves
  // Track 1: GR (0 to 150 API)
  const grToX = (grVal: number): number => {
    const clamped = Math.max(0, Math.min(150, grVal));
    return xTrack1Start + (clamped / 150) * TRACK_WIDTHS.track1_gr;
  };

  // Track 2: RDEP Logarithmic (0.2 to 2000 ohm.m)
  const rdepToX = (rVal: number): number => {
    const clamped = Math.max(0.2, Math.min(2000, rVal));
    const logMin = Math.log10(0.2);
    const logMax = Math.log10(2000);
    const ratio = (Math.log10(clamped) - logMin) / (logMax - logMin);
    return xTrack2Start + ratio * TRACK_WIDTHS.track2_res;
  };

  // Track 3: RHOB (1.95 to 2.95 g/cm3)
  const rhobToX = (rhobVal: number): number => {
    const clamped = Math.max(1.95, Math.min(2.95, rhobVal));
    return xTrack3Start + ((clamped - 1.95) / (2.95 - 1.95)) * TRACK_WIDTHS.track3_por;
  };

  // Track 3: NPHI (0.45 to -0.15, standard inverted scale where 0.45 is left, -0.15 is right)
  const nphiToX = (nphiVal: number): number => {
    const clamped = Math.max(-0.15, Math.min(0.45, nphiVal));
    // inverted: 0.45 -> left (0), -0.15 -> right (1)
    const ratio = (0.45 - clamped) / (0.45 - (-0.15));
    return xTrack3Start + ratio * TRACK_WIDTHS.track3_por;
  };

  // Generate SVG paths for curves
  const { grPath, grFillPath, rdepPath, rhobPath, nphiPath } = useMemo(() => {
    if (visibleLogs.length === 0) {
      return { grPath: '', grFillPath: '', rdepPath: '', rhobPath: '', nphiPath: '' };
    }

    let grPts = '';
    let grFillPts = '';
    let rdepPts = '';
    let rhobPts = '';
    let nphiPts = '';

    const shaleLineX = grToX(75);

    visibleLogs.forEach((pt, i) => {
      const y = depthToY(pt.depth_m);

      if (pt.gr != null && !isNaN(pt.gr)) {
        const x = grToX(pt.gr);
        grPts += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }

      if (pt.rdep != null && !isNaN(pt.rdep) && pt.rdep > 0) {
        const x = rdepToX(pt.rdep);
        rdepPts += rdepPts === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }

      if (pt.rhob != null && !isNaN(pt.rhob)) {
        const x = rhobToX(pt.rhob);
        rhobPts += rhobPts === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }

      if (pt.nphi != null && !isNaN(pt.nphi)) {
        const x = nphiToX(pt.nphi);
        nphiPts += nphiPts === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    });

    // Create GR fill below baseline (sand indicator)
    if (grPts) {
      const firstY = depthToY(visibleLogs[0].depth_m);
      const lastY = depthToY(visibleLogs[visibleLogs.length - 1].depth_m);
      grFillPts = `${grPts} L ${shaleLineX} ${lastY.toFixed(1)} L ${shaleLineX} ${firstY.toFixed(1)} Z`;
    }

    return { grPath: grPts, grFillPath: grFillPts, rdepPath: rdepPts, rhobPath: rhobPts, nphiPath: nphiPts };
  }, [visibleLogs, plotDepthMin, plotDepthMax, plotHeight]);

  // Compute Depth Ticks
  const depthTicks = useMemo(() => {
    const range = plotDepthMax - plotDepthMin;
    let step = 50;
    if (range > 2000) step = 200;
    else if (range > 1000) step = 100;
    else if (range > 300) step = 50;
    else if (range > 100) step = 20;
    else step = 10;

    const ticks: number[] = [];
    const firstTick = Math.ceil(plotDepthMin / step) * step;
    for (let d = firstTick; d <= plotDepthMax; d += step) {
      ticks.push(d);
    }
    return ticks;
  }, [plotDepthMin, plotDepthMax]);

  // Unique predicted lithologies for legend
  const uniqueLithologies = useMemo(() => {
    const map = new Map<string, number>();
    logs.forEach((l) => {
      const lit = l.predicted_lithology || 'Unknown';
      map.set(lit, (map.get(lit) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [logs]);

  // Mouse hover handler
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    if (y < HEADER_HEIGHT || y > HEADER_HEIGHT + plotHeight) {
      setActiveDepth(null);
      setHoveredLog(null);
      return;
    }
    const d = yToDepth(y);
    setActiveDepth(d);

    // Find nearest log entry
    let closest: WirelineLogEntry | null = null;
    let minDiff = Infinity;
    for (const l of visibleLogs) {
      const diff = Math.abs(l.depth_m - d);
      if (diff < minDiff) {
        minDiff = diff;
        closest = l;
      }
    }
    setHoveredLog(closest);
  };

  const handleMouseLeave = () => {
    setActiveDepth(null);
    setHoveredLog(null);
  };

  // Zoom controls
  const handleZoomIn = () => {
    const span = zoomRange[1] - zoomRange[0];
    if (span <= 100) return; // Min zoom window 100m
    const center = (zoomRange[0] + zoomRange[1]) / 2;
    const newHalf = (span * 0.7) / 2;
    setZoomRange([
      Math.max(minOverallDepth, Math.round(center - newHalf)),
      Math.min(maxOverallDepth, Math.round(center + newHalf)),
    ]);
  };

  const handleZoomOut = () => {
    const span = zoomRange[1] - zoomRange[0];
    const center = (zoomRange[0] + zoomRange[1]) / 2;
    const newHalf = (span * 1.4) / 2;
    setZoomRange([
      Math.max(minOverallDepth, Math.round(center - newHalf)),
      Math.min(maxOverallDepth, Math.round(center + newHalf)),
    ]);
  };

  const handleResetZoom = () => {
    setZoomRange([minOverallDepth, maxOverallDepth]);
  };

  return (
    <div className={cn('bg-white border border-default rounded-xl p-5 shadow-sm space-y-4', className)}>
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-2 border-b border-default">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            <h3 className="text-base font-semibold text-heading">
              Wireline Log Tracks &amp; Lithology
            </h3>
            {wellName && (
              <Badge variant="info" className="text-xs">
                {wellName}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted">
            Multi-track petrophysical log visualization with AI-driven lithology classification
            calibrated on the FORCE 2020 benchmark.
          </p>
        </div>

        {/* Zoom & View Controls */}
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <span className="text-xs text-muted mr-1">
            Window: {Math.round(zoomRange[0])}m – {Math.round(zoomRange[1])}m
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleZoomIn}
            title="Zoom In on Depth"
            className="h-8 px-2"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleZoomOut}
            title="Zoom Out"
            className="h-8 px-2"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleResetZoom}
            title="Reset Depth Range"
            className="h-8 px-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Live Cursor Readout Ribbon */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <div className="flex items-center gap-1.5 font-mono">
          <span className="text-muted font-medium">DEPTH:</span>
          <span className="font-bold text-slate-900 text-sm">
            {hoveredLog ? `${hoveredLog.depth_m.toFixed(1)} m` : activeDepth ? `${activeDepth.toFixed(1)} m` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-muted font-medium">GR:</span>
          <span className="font-bold text-emerald-800">
            {hoveredLog?.gr != null ? `${hoveredLog.gr.toFixed(1)} API` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          <span className="text-muted font-medium">RDEP:</span>
          <span className="font-bold text-amber-800">
            {hoveredLog?.rdep != null ? `${hoveredLog.rdep.toFixed(2)} Ω·m` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
          <span className="text-muted font-medium">RHOB:</span>
          <span className="font-bold text-red-800">
            {hoveredLog?.rhob != null ? `${hoveredLog.rhob.toFixed(2)} g/cm³` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          <span className="text-muted font-medium">NPHI:</span>
          <span className="font-bold text-blue-800">
            {hoveredLog?.nphi != null ? `${(hoveredLog.nphi * 100).toFixed(1)} %` : '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono ml-auto">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          <span className="text-muted font-medium">LITHOLOGY:</span>
          {hoveredLog?.predicted_lithology ? (
            <span
              className="font-bold px-2 py-0.5 rounded text-white text-xs shadow-sm"
              style={{ backgroundColor: lithologyColor(hoveredLog.predicted_lithology) }}
            >
              {hoveredLog.predicted_lithology}
            </span>
          ) : (
            <span className="font-medium text-slate-400">Hover over log tracks</span>
          )}
        </div>
      </div>

      {/* Main Multi-Track SVG Container */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg bg-slate-50/50">
        <svg
          width={TOTAL_SVG_WIDTH}
          height={height}
          className="select-none font-sans"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <defs>
            {/* Background pattern for depth track */}
            <pattern id="depthGrid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e2e8f0" strokeWidth="0.5" />
            </pattern>
          </defs>

          {/* ═══════════════════════════════════════════════════
              TRACK 0: DEPTH AXIS (0 to 60px)
             ═══════════════════════════════════════════════════ */}
          <g>
            <rect
              x={xDepthStart}
              y={0}
              width={TRACK_WIDTHS.depth}
              height={height}
              fill="#f8fafc"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            {/* Header */}
            <rect
              x={xDepthStart}
              y={0}
              width={TRACK_WIDTHS.depth}
              height={HEADER_HEIGHT}
              fill="#f1f5f9"
              stroke="#cbd5e1"
            />
            <text
              x={xDepthStart + TRACK_WIDTHS.depth / 2}
              y={24}
              textAnchor="middle"
              className="text-[11px] font-bold fill-slate-700"
            >
              DEPTH
            </text>
            <text
              x={xDepthStart + TRACK_WIDTHS.depth / 2}
              y={40}
              textAnchor="middle"
              className="text-[10px] font-medium fill-slate-500"
            >
              (meters)
            </text>
            <text
              x={xDepthStart + TRACK_WIDTHS.depth / 2}
              y={56}
              textAnchor="middle"
              className="text-[9px] fill-slate-400"
            >
              1:1000
            </text>

            {/* Depth Tick Marks & Labels */}
            {depthTicks.map((d) => {
              const y = depthToY(d);
              return (
                <g key={`dtick-${d}`}>
                  <line
                    x1={xDepthStart + TRACK_WIDTHS.depth - 8}
                    y1={y}
                    x2={xDepthStart + TRACK_WIDTHS.depth}
                    y2={y}
                    stroke="#64748b"
                    strokeWidth="1.5"
                  />
                  <text
                    x={xDepthStart + TRACK_WIDTHS.depth - 12}
                    y={y + 3.5}
                    textAnchor="end"
                    className="text-[10px] font-mono font-medium fill-slate-600"
                  >
                    {d}
                  </text>
                </g>
              );
            })}
          </g>

          {/* ═══════════════════════════════════════════════════
              TRACK 1: GAMMA RAY & CALIPER (Track 1)
             ═══════════════════════════════════════════════════ */}
          <g>
            <rect
              x={xTrack1Start}
              y={0}
              width={TRACK_WIDTHS.track1_gr}
              height={height}
              fill="#ffffff"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            {/* Header */}
            <rect
              x={xTrack1Start}
              y={0}
              width={TRACK_WIDTHS.track1_gr}
              height={HEADER_HEIGHT}
              fill="#ecfdf5"
              stroke="#cbd5e1"
            />
            <text
              x={xTrack1Start + TRACK_WIDTHS.track1_gr / 2}
              y={20}
              textAnchor="middle"
              className="text-[11px] font-bold fill-emerald-800"
            >
              TRACK 1: GAMMA RAY
            </text>
            <text
              x={xTrack1Start + 12}
              y={40}
              textAnchor="start"
              className="text-[10px] font-bold fill-emerald-600"
            >
              0
            </text>
            <text
              x={xTrack1Start + TRACK_WIDTHS.track1_gr / 2}
              y={40}
              textAnchor="middle"
              className="text-[10px] font-medium fill-emerald-700"
            >
              GR (API)
            </text>
            <text
              x={xTrack1Start + TRACK_WIDTHS.track1_gr - 12}
              y={40}
              textAnchor="end"
              className="text-[10px] font-bold fill-emerald-600"
            >
              150
            </text>
            <line
              x1={xTrack1Start + 10}
              y1={46}
              x2={xTrack1Start + TRACK_WIDTHS.track1_gr - 10}
              y2={46}
              stroke="#10b981"
              strokeWidth="2"
            />
            <text
              x={xTrack1Start + TRACK_WIDTHS.track1_gr / 2}
              y={60}
              textAnchor="middle"
              className="text-[9px] fill-slate-500"
            >
              Shale Baseline: 75 API
            </text>

            {/* Grid Lines across Track 1 */}
            {depthTicks.map((d) => (
              <line
                key={`gr-hgrid-${d}`}
                x1={xTrack1Start}
                y1={depthToY(d)}
                x2={xTrack1Start + TRACK_WIDTHS.track1_gr}
                y2={depthToY(d)}
                stroke="#e2e8f0"
                strokeWidth="0.8"
                strokeDasharray="2,2"
              />
            ))}
            {/* Vertical grid lines at 37.5, 75, 112.5 API */}
            {[37.5, 75, 112.5].map((val) => {
              const x = grToX(val);
              return (
                <line
                  key={`gr-vgrid-${val}`}
                  x1={x}
                  y1={HEADER_HEIGHT}
                  x2={x}
                  y2={height}
                  stroke={val === 75 ? '#94a3b8' : '#f1f5f9'}
                  strokeWidth={val === 75 ? 1.5 : 1}
                  strokeDasharray={val === 75 ? '3,3' : undefined}
                />
              );
            })}

            {/* GR Shaded Sand Fill (<75 API) */}
            {grFillPath && (
              <path d={grFillPath} fill="#fef3c7" opacity="0.45" />
            )}

            {/* GR Curve */}
            {grPath && (
              <path
                d={grPath}
                fill="none"
                stroke="#059669"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            )}
          </g>

          {/* ═══════════════════════════════════════════════════
              TRACK 2: RESISTIVITY (Track 2)
             ═══════════════════════════════════════════════════ */}
          <g>
            <rect
              x={xTrack2Start}
              y={0}
              width={TRACK_WIDTHS.track2_res}
              height={height}
              fill="#ffffff"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            {/* Header */}
            <rect
              x={xTrack2Start}
              y={0}
              width={TRACK_WIDTHS.track2_res}
              height={HEADER_HEIGHT}
              fill="#fffbeb"
              stroke="#cbd5e1"
            />
            <text
              x={xTrack2Start + TRACK_WIDTHS.track2_res / 2}
              y={20}
              textAnchor="middle"
              className="text-[11px] font-bold fill-amber-900"
            >
              TRACK 2: RESISTIVITY
            </text>
            <text
              x={xTrack2Start + 12}
              y={40}
              textAnchor="start"
              className="text-[10px] font-bold fill-amber-700"
            >
              0.2
            </text>
            <text
              x={xTrack2Start + TRACK_WIDTHS.track2_res / 2}
              y={40}
              textAnchor="middle"
              className="text-[10px] font-medium fill-amber-800"
            >
              RDEP (Ω·m, Log)
            </text>
            <text
              x={xTrack2Start + TRACK_WIDTHS.track2_res - 12}
              y={40}
              textAnchor="end"
              className="text-[10px] font-bold fill-amber-700"
            >
              2000
            </text>
            <line
              x1={xTrack2Start + 10}
              y1={46}
              x2={xTrack2Start + TRACK_WIDTHS.track2_res - 10}
              y2={46}
              stroke="#d97706"
              strokeWidth="2"
            />
            <text
              x={xTrack2Start + TRACK_WIDTHS.track2_res / 2}
              y={60}
              textAnchor="middle"
              className="text-[9px] fill-slate-500"
            >
              Log Scale: 0.2 – 2000
            </text>

            {/* Depth grid lines */}
            {depthTicks.map((d) => (
              <line
                key={`res-hgrid-${d}`}
                x1={xTrack2Start}
                y1={depthToY(d)}
                x2={xTrack2Start + TRACK_WIDTHS.track2_res}
                y2={depthToY(d)}
                stroke="#e2e8f0"
                strokeWidth="0.8"
                strokeDasharray="2,2"
              />
            ))}

            {/* Logarithmic vertical grid lines at 1, 10, 100, 1000 ohm.m */}
            {[1, 10, 100, 1000].map((val) => {
              const x = rdepToX(val);
              return (
                <line
                  key={`res-vgrid-${val}`}
                  x1={x}
                  y1={HEADER_HEIGHT}
                  x2={x}
                  y2={height}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
              );
            })}

            {/* RDEP Curve */}
            {rdepPath && (
              <path
                d={rdepPath}
                fill="none"
                stroke="#b45309"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            )}
          </g>

          {/* ═══════════════════════════════════════════════════
              TRACK 3: POROSITY & DENSITY (Track 3)
             ═══════════════════════════════════════════════════ */}
          <g>
            <rect
              x={xTrack3Start}
              y={0}
              width={TRACK_WIDTHS.track3_por}
              height={height}
              fill="#ffffff"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            {/* Header */}
            <rect
              x={xTrack3Start}
              y={0}
              width={TRACK_WIDTHS.track3_por}
              height={HEADER_HEIGHT}
              fill="#f8fafc"
              stroke="#cbd5e1"
            />
            <text
              x={xTrack3Start + TRACK_WIDTHS.track3_por / 2}
              y={18}
              textAnchor="middle"
              className="text-[11px] font-bold fill-slate-800"
            >
              TRACK 3: POROSITY
            </text>

            {/* RHOB scale indicator (Red) */}
            <g>
              <text
                x={xTrack3Start + 12}
                y={34}
                textAnchor="start"
                className="text-[9px] font-bold fill-red-600"
              >
                1.95
              </text>
              <text
                x={xTrack3Start + TRACK_WIDTHS.track3_por / 2}
                y={34}
                textAnchor="middle"
                className="text-[9px] font-semibold fill-red-700"
              >
                RHOB (g/cm³)
              </text>
              <text
                x={xTrack3Start + TRACK_WIDTHS.track3_por - 12}
                y={34}
                textAnchor="end"
                className="text-[9px] font-bold fill-red-600"
              >
                2.95
              </text>
              <line
                x1={xTrack3Start + 10}
                y1={38}
                x2={xTrack3Start + TRACK_WIDTHS.track3_por - 10}
                y2={38}
                stroke="#ef4444"
                strokeWidth="1.8"
              />
            </g>

            {/* NPHI scale indicator (Blue dashed) */}
            <g>
              <text
                x={xTrack3Start + 12}
                y={52}
                textAnchor="start"
                className="text-[9px] font-bold fill-blue-600"
              >
                0.45
              </text>
              <text
                x={xTrack3Start + TRACK_WIDTHS.track3_por / 2}
                y={52}
                textAnchor="middle"
                className="text-[9px] font-semibold fill-blue-700"
              >
                NPHI (v/v, inv)
              </text>
              <text
                x={xTrack3Start + TRACK_WIDTHS.track3_por - 12}
                y={52}
                textAnchor="end"
                className="text-[9px] font-bold fill-blue-600"
              >
                -0.15
              </text>
              <line
                x1={xTrack3Start + 10}
                y1={56}
                x2={xTrack3Start + TRACK_WIDTHS.track3_por - 10}
                y2={56}
                stroke="#3b82f6"
                strokeWidth="1.8"
                strokeDasharray="4,2"
              />
            </g>

            {/* Depth grid lines */}
            {depthTicks.map((d) => (
              <line
                key={`por-hgrid-${d}`}
                x1={xTrack3Start}
                y1={depthToY(d)}
                x2={xTrack3Start + TRACK_WIDTHS.track3_por}
                y2={depthToY(d)}
                stroke="#e2e8f0"
                strokeWidth="0.8"
                strokeDasharray="2,2"
              />
            ))}

            {/* RHOB Curve */}
            {rhobPath && (
              <path
                d={rhobPath}
                fill="none"
                stroke="#dc2626"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            )}

            {/* NPHI Curve */}
            {nphiPath && (
              <path
                d={nphiPath}
                fill="none"
                stroke="#2563eb"
                strokeWidth="1.8"
                strokeDasharray="4,3"
                strokeLinejoin="round"
              />
            )}
          </g>

          {/* ═══════════════════════════════════════════════════
              TRACK 4: AI LITHOLOGY (FORCE 2020)
             ═══════════════════════════════════════════════════ */}
          <g>
            <rect
              x={xTrack4Start}
              y={0}
              width={TRACK_WIDTHS.track4_lith}
              height={height}
              fill="#f8fafc"
              stroke="#cbd5e1"
              strokeWidth="1"
            />
            {/* Header */}
            <rect
              x={xTrack4Start}
              y={0}
              width={TRACK_WIDTHS.track4_lith}
              height={HEADER_HEIGHT}
              fill="#eff6ff"
              stroke="#cbd5e1"
            />
            <text
              x={xTrack4Start + TRACK_WIDTHS.track4_lith / 2}
              y={24}
              textAnchor="middle"
              className="text-[11px] font-bold fill-blue-950"
            >
              AI LITHOLOGY
            </text>
            <text
              x={xTrack4Start + TRACK_WIDTHS.track4_lith / 2}
              y={40}
              textAnchor="middle"
              className="text-[10px] font-medium fill-blue-700"
            >
              FORCE 2020
            </text>
            <text
              x={xTrack4Start + TRACK_WIDTHS.track4_lith / 2}
              y={56}
              textAnchor="middle"
              className="text-[9px] fill-slate-500"
            >
              ML Predicted
            </text>

            {/* Lithology Vertical Strip */}
            {visibleLogs.map((log, idx) => {
              const yTop = depthToY(log.depth_m);
              const nextLog = visibleLogs[idx + 1];
              const yBottom = nextLog ? depthToY(nextLog.depth_m) : yTop + 6;
              const barHeight = Math.max(1.5, yBottom - yTop);
              const lit = log.predicted_lithology || 'Unknown';
              const color = lithologyColor(lit);

              return (
                <rect
                  key={`lith-strip-${idx}`}
                  x={xTrack4Start + 6}
                  y={yTop}
                  width={TRACK_WIDTHS.track4_lith - 12}
                  height={barHeight}
                  fill={color}
                  stroke="#ffffff"
                  strokeWidth="0.2"
                  opacity="0.9"
                />
              );
            })}
          </g>

          {/* ═══════════════════════════════════════════════════
              INTERACTIVE CROSSHAIR & HOVER CURSOR
             ═══════════════════════════════════════════════════ */}
          {activeDepth != null && (
            <g pointerEvents="none">
              {/* Horizontal crosshair spanning all tracks */}
              <line
                x1={0}
                y1={depthToY(activeDepth)}
                x2={TOTAL_SVG_WIDTH}
                y2={depthToY(activeDepth)}
                stroke="#0284c7"
                strokeWidth="1.5"
                strokeDasharray="4,2"
              />
              {/* Depth cursor badge */}
              <rect
                x={2}
                y={depthToY(activeDepth) - 8}
                width={TRACK_WIDTHS.depth - 4}
                height={16}
                fill="#0284c7"
                rx={3}
              />
              <text
                x={TRACK_WIDTHS.depth / 2}
                y={depthToY(activeDepth) + 3.5}
                textAnchor="middle"
                className="text-[10px] font-mono font-bold fill-white"
              >
                {Math.round(activeDepth)}m
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Lithology Legend Bar */}
      <div className="pt-2 border-t border-default space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-muted uppercase tracking-wider">
          <Layers className="w-3.5 h-3.5 text-primary" />
          <span>FORCE 2020 Lithology Facies Identified</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {uniqueLithologies.map(([lith, count]) => (
            <div
              key={lith}
              className="flex items-center gap-1.5 bg-surface border border-default px-2.5 py-1 rounded-md"
            >
              <span
                className="w-3 h-3 rounded-sm border border-slate-300 shrink-0"
                style={{ backgroundColor: lithologyColor(lith) }}
              />
              <span className="font-semibold text-slate-800">{lith}</span>
              <span className="text-[10px] text-muted font-mono">({count} intervals)</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
