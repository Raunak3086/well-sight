"use client";

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { assessLocation, getActiveWellList, getWellSimilarity } from '@/lib/api';
import type { LocationAssessment, ActiveWell, SimilarityResult } from '@/lib/types';
import {
  Loader2,
  Target,
  AlertTriangle,
  Info,
  MapPin,
  Sparkles,
  Filter,
  SlidersHorizontal,
  Compass,
  Layers,
  RefreshCw,
  FileText,
} from 'lucide-react';
import { ContentLayout, PageHeader } from '@/components/layout';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { SearchInput } from '@/components/ui/SearchInput';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { StatCard } from '@/components/ui/StatCard';
import { WellCard } from '@/components/domain/WellCard';
import { FilterBar } from '@/components/domain/FilterBar';
import { ActiveWellSelector } from '@/components/domain/ActiveWellSelector';
import { SimilarityBreakdownCard } from '@/components/domain/SimilarityBreakdownCard';
import { cn } from '@/lib/utils';

const MapView = dynamic(() => import('@/components/map/MapView'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-surface-secondary/40 rounded-2xl text-muted border border-border">
      <Loader2 className="h-6 w-6 animate-spin mr-2 text-primary" />
      <span className="text-xs font-mono">Loading Leaflet geospatial engine...</span>
    </div>
  ),
});

const FILTER_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'With Events', value: 'events' },
  { label: 'Kicks', value: 'kick' },
  { label: 'Losses', value: 'loss' },
  { label: 'Stuck Pipe', value: 'stuck' },
];

export default function NearbyWellsPage() {
  const [lat, setLat] = useState(27.4728);
  const [lon, setLon] = useState(94.912);
  const [radius, setRadius] = useState(50);
  const [depth, setDepth] = useState(3000);
  const [formation, setFormation] = useState('sandstone');
  const [trajectory, setTrajectory] = useState('vertical');

  // Active well state
  const [activeWells, setActiveWells] = useState<ActiveWell[]>([]);
  const [selectedReferenceWellId, setSelectedReferenceWellId] = useState<string | null>(null);
  const [similarityResults, setSimilarityResults] = useState<SimilarityResult[]>([]);
  const [activeTab, setActiveTab] = useState<'standard' | 'similarity'>('standard');

  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // List states
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(['all']);
  const [sortOption, setSortOption] = useState('nearest');
  const [selectedWellId, setSelectedWellId] = useState<string | undefined>();

  const handleActiveWellSelect = (well: ActiveWell | null) => {
    if (!well) {
      setSelectedReferenceWellId(null);
      setSimilarityResults([]);
      return;
    }
    setSelectedReferenceWellId(well.well_id);
    setLat(well.lat);
    setLon(well.lon);
    if (well.total_depth_m) setDepth(well.total_depth_m);
    if (well.wellbore_trajectory) setTrajectory(well.wellbore_trajectory.toLowerCase());
  };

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
      setSelectedWellId(undefined);

      if (selectedReferenceWellId) {
        try {
          const simData = await getWellSimilarity({
            reference_well_id: selectedReferenceWellId,
            radius_km: radius,
            top_k: 10,
          });
          setSimilarityResults(simData.results || []);
        } catch (simErr) {
          console.warn('Similarity calculation error:', simErr);
          setSimilarityResults([]);
        }
      } else {
        setSimilarityResults([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred during location assessment');
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load: Fetch active wells and run default assessment
  useEffect(() => {
    let isMounted = true;

    async function init() {
      setIsLoading(true);
      try {
        const wellsData = await getActiveWellList().catch(() => []);
        if (isMounted) {
          setActiveWells(wellsData || []);
        }

        const data = await assessLocation({
          lat: 27.4728,
          lon: 94.912,
          radius_km: 50,
          total_depth: 3000,
          target_formation: 'sandstone',
          well_trajectory: 'vertical',
        });
        if (isMounted) {
          setAssessment(data);
        }
      } catch (err: unknown) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize assessment');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    init();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleFilterToggle = (filterValue: string) => {
    if (filterValue === 'all') {
      setActiveFilters(['all']);
      return;
    }
    const next = activeFilters.filter((f) => f !== 'all');
    if (next.includes(filterValue)) {
      const filtered = next.filter((f) => f !== filterValue);
      setActiveFilters(filtered.length === 0 ? ['all'] : filtered);
    } else {
      setActiveFilters([...next, filterValue]);
    }
  };

  const filteredAndSortedWells = useMemo(() => {
    if (!assessment) return [];
    let result = [...assessment.nearby_wells];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (w) => w.name.toLowerCase().includes(q) || w.well_id.toLowerCase().includes(q)
      );
    }

    // Filter pills
    if (!activeFilters.includes('all')) {
      result = result.filter((w) => {
        return activeFilters.some((f) => {
          if (f === 'events') return w.events.length > 0;
          return w.events.some((e) => e.toLowerCase().includes(f));
        });
      });
    }

    // Sort
    result.sort((a, b) => {
      if (sortOption === 'nearest') return a.distance_km - b.distance_km;
      if (sortOption === 'events') return b.events.length - a.events.length;
      if (sortOption === 'deepest') return (b.total_depth_m || 0) - (a.total_depth_m || 0);
      return 0;
    });

    return result;
  }, [assessment, searchQuery, activeFilters, sortOption]);

  const riskScore = Math.round((assessment?.risk_prediction?.high_risk_probability || 0) * 100);

  return (
    <ContentLayout maxWidth="full" className="space-y-6">
      <PageHeader
        title="Nearby Wells & Spatial Exploration"
        description="Discover offset wells, map downhole geological hazards, and evaluate multi-pillar similarity across the Assam sector."
        kicker="Geospatial Intelligence"
        badge={
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-medium bg-primary/10 text-primary border border-primary/20">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span>GIS Analysis Live</span>
          </div>
        }
        actions={
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAnalyze}
              isLoading={isLoading}
              leftIcon={<RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />}
            >
              Recalculate
            </Button>
            <Link href="/correlation">
              <Button variant="secondary" size="sm" leftIcon={<Compass className="w-3.5 h-3.5" />}>
                Correlate Offsets
              </Button>
            </Link>
            <Link href="/reports">
              <Button variant="primary" size="sm" leftIcon={<FileText className="w-3.5 h-3.5" />}>
                Generate Brief
              </Button>
            </Link>
          </div>
        }
      />

      {/* Active Reference Well Selector */}
      <ActiveWellSelector
        wells={activeWells}
        selectedWellId={selectedReferenceWellId}
        onSelect={handleActiveWellSelect}
        isLoading={isLoading}
      />

      {/* Spatial Query Configuration Bar */}
      <Card>
        <CardBody className="p-5">
          <div className="flex flex-col lg:flex-row gap-4 items-end">
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3.5 flex-1 w-full">
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Latitude (°N)
                </label>
                <Input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Longitude (°E)
                </label>
                <Input
                  type="number"
                  step="any"
                  value={lon}
                  onChange={(e) => setLon(Number(e.target.value))}
                />
              </div>
              <div className="col-span-2">
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-semibold text-muted uppercase tracking-wider">
                    Analysis Radius
                  </label>
                  <span className="text-xs font-mono font-bold text-primary">{radius} km</span>
                </div>
                <div className="flex items-center h-9">
                  <input
                    type="range"
                    min="1"
                    max="300"
                    className="w-full accent-primary h-2 bg-surface-secondary border border-border rounded-lg appearance-none cursor-pointer"
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Target Depth (m)
                </label>
                <Input
                  type="number"
                  step="100"
                  value={depth}
                  onChange={(e) => setDepth(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Formation
                </label>
                <Select value={formation} onChange={(e) => setFormation(e.target.value)}>
                  <option value="sandstone">Sandstone</option>
                  <option value="shale">Shale</option>
                  <option value="limestone">Limestone</option>
                  <option value="carbonate">Carbonate</option>
                  <option value="dolomite">Dolomite</option>
                </Select>
              </div>
              <div className="md:col-span-2 xl:col-span-1">
                <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1.5">
                  Trajectory
                </label>
                <Select value={trajectory} onChange={(e) => setTrajectory(e.target.value)}>
                  <option value="vertical">Vertical</option>
                  <option value="directional">Directional</option>
                  <option value="horizontal">Horizontal</option>
                  <option value="erd">ERD</option>
                </Select>
              </div>
            </div>
            <div className="w-full lg:w-auto shrink-0 flex items-center gap-2">
              <Button
                variant="primary"
                size="md"
                className="w-full lg:w-auto h-10 whitespace-nowrap shadow-xs"
                onClick={handleAnalyze}
                disabled={isLoading}
                isLoading={isLoading}
                leftIcon={<Target className="w-4 h-4" />}
              >
                Analyze Location
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {error ? (
        <ErrorState
          title="Analysis Failed"
          message={error}
          onRetry={handleAnalyze}
        />
      ) : (
        <>
          {/* Risk Summary Row with StatCards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <StatCard
              title="Corridor Risk Posture"
              value={isLoading ? '-' : assessment?.risk_prediction?.risk_category || 'N/A'}
              icon={<AlertTriangle className={cn('h-5 w-5', riskScore > 60 ? 'text-rose-500' : 'text-amber-500')} />}
              subtitle={`${riskScore}% high-risk probability`}
              trend={
                assessment
                  ? {
                      value: `${riskScore}%`,
                      direction: riskScore > 50 ? 'up' : 'down',
                      positiveIsGood: false,
                    }
                  : undefined
              }
            />
            <StatCard
              title="Predicted Non-Productive Time"
              value={
                isLoading
                  ? '-'
                  : assessment?.risk_prediction?.predicted_npt_hours
                  ? `${Math.round(assessment.risk_prediction.predicted_npt_hours)} hrs`
                  : '0 hrs'
              }
              icon={<Info className="h-5 w-5 text-blue-500" />}
              subtitle={`Offset avg: ${Math.round(assessment?.offset_stats?.avg_offset_npt || 0)}h`}
            />
            <StatCard
              title="Offset Wells Located"
              value={isLoading ? '-' : assessment?.nearby_wells?.length.toString() || '0'}
              icon={<MapPin className="h-5 w-5 text-emerald-500" />}
              subtitle={`Inside ${radius} km radius envelope`}
            />
          </div>

          {/* Interactive Split View: Map (55%) + Filterable List (45%) */}
          <div className="flex flex-col lg:flex-row gap-6 h-auto lg:h-[650px]">
            {/* Map (55%) */}
            <Card className="w-full lg:w-[55%] h-[420px] lg:h-full flex flex-col overflow-hidden">
              <CardHeader
                title="Geospatial Wells Map"
                subtitle={`Centered at ${lat.toFixed(4)}°N, ${lon.toFixed(4)}°E • Radius: ${radius} km`}
                action={
                  <Badge variant="info" size="sm" className="font-mono">
                    {assessment?.nearby_wells?.length || 0} Points
                  </Badge>
                }
              />
              <CardBody className="flex-1 p-2 bg-surface-secondary/20 min-h-0">
                {isLoading ? (
                  <Skeleton className="w-full h-full rounded-xl" />
                ) : assessment ? (
                  <MapView
                    center={[lat, lon]}
                    wells={assessment.nearby_wells}
                    radius={radius}
                    onWellClick={setSelectedWellId}
                    selectedWellId={selectedWellId}
                  />
                ) : (
                  <EmptyState
                    title="No Map Data"
                    description="Run location analysis to inspect offset wells on the geospatial map."
                  />
                )}
              </CardBody>
            </Card>

            {/* List & Similarity Panel (45%) */}
            <Card className="w-full lg:w-[45%] h-[520px] lg:h-full flex flex-col overflow-hidden">
              <CardHeader className="pb-3 border-b border-border bg-surface-secondary/20">
                <div className="flex flex-col gap-3 w-full">
                  <div className="flex items-center justify-between border-b border-border pb-2.5">
                    <div className="flex gap-1.5 p-1 bg-surface-secondary border border-border rounded-xl">
                      <button
                        type="button"
                        onClick={() => setActiveTab('standard')}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                          activeTab === 'standard'
                            ? 'bg-surface text-foreground shadow-xs border border-border'
                            : 'text-muted hover:text-foreground'
                        )}
                      >
                        Offset Wells ({filteredAndSortedWells.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('similarity')}
                        className={cn(
                          'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                          activeTab === 'similarity'
                            ? 'bg-primary text-primary-foreground shadow-xs'
                            : 'text-muted hover:text-foreground'
                        )}
                      >
                        <Sparkles className="w-3 h-3" />
                        6-Pillar Similarity ({similarityResults.length})
                      </button>
                    </div>
                  </div>

                  {activeTab === 'standard' ? (
                    <>
                      <div className="flex items-center gap-2">
                        <SearchInput
                          placeholder="Search wells by name or ID..."
                          onSearch={setSearchQuery}
                          className="flex-1"
                        />
                        <Select
                          className="w-36 text-xs"
                          value={sortOption}
                          onChange={(e) => setSortOption(e.target.value)}
                        >
                          <option value="nearest">Nearest First</option>
                          <option value="events">Most Events</option>
                          <option value="deepest">Deepest First</option>
                        </Select>
                      </div>
                      <FilterBar
                        filters={FILTER_OPTIONS}
                        activeFilters={activeFilters}
                        onToggle={handleFilterToggle}
                      />
                    </>
                  ) : (
                    <div className="text-[11px] text-muted leading-relaxed font-mono">
                      Multi-dimensional similarity ranked across Geo (30%), Formation (20%), Depth (15%), Trajectory (15%), Logs (10%), and Risk (10%).
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardBody className="flex-1 overflow-y-auto p-4 pt-3 space-y-3">
                {activeTab === 'similarity' ? (
                  isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                    ))
                  ) : similarityResults.length > 0 ? (
                    similarityResults.map((sim) => (
                      <SimilarityBreakdownCard
                        key={sim.well_id}
                        result={sim}
                        isSelected={selectedWellId === sim.well_id}
                        onSelect={setSelectedWellId}
                      />
                    ))
                  ) : (
                    <EmptyState
                      title="No Similarity Ranking"
                      description={
                        selectedReferenceWellId
                          ? 'No offset wells found within radius to calculate similarity metrics.'
                          : 'Select an active reference well above to generate a 6-pillar similarity ranking.'
                      }
                    />
                  )
                ) : isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-24 w-full rounded-2xl" />
                  ))
                ) : filteredAndSortedWells.length > 0 ? (
                  filteredAndSortedWells.map((well) => (
                    <WellCard
                      key={well.well_id}
                      well={well}
                      isSelected={selectedWellId === well.well_id}
                      onClick={() => setSelectedWellId(well.well_id)}
                    />
                  ))
                ) : (
                  <EmptyState
                    title="No Wells Found"
                    description="Try adjusting your filter pills or expanding the analysis radius."
                  />
                )}
              </CardBody>
            </Card>
          </div>

          {/* Geological Risk Factors */}
          <Card>
            <CardHeader
              title="Corridor Geological Risk Factors"
              subtitle="Specific downhole hazard anomalies identified across offset well histories."
              action={
                <Badge variant="info">
                  {assessment?.risk_factors?.length || 0} Factors Identified
                </Badge>
              }
            />
            <CardBody className="p-5">
              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-24 rounded-2xl" />
                  ))}
                </div>
              ) : assessment?.risk_factors && assessment.risk_factors.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {assessment.risk_factors.map((factor, idx) => (
                    <div
                      key={idx}
                      className="p-4 border border-border rounded-2xl bg-surface-secondary/40 hover:border-primary/40 transition-all space-y-2"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <h4 className="font-bold text-foreground text-xs sm:text-sm">
                          {factor.factor}
                        </h4>
                        <Badge
                          variant={
                            factor.severity === 'critical'
                              ? 'critical'
                              : factor.severity === 'high'
                              ? 'high'
                              : factor.severity === 'medium'
                              ? 'medium'
                              : 'low'
                          }
                          size="sm"
                          className="capitalize text-[10px]"
                        >
                          {factor.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted leading-relaxed">{factor.detail}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No Specific Risk Factors"
                  description="No historical anomalies or high-severity drilling risks identified in this area."
                />
              )}
            </CardBody>
          </Card>
        </>
      )}
    </ContentLayout>
  );
}
