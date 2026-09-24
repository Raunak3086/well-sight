"use client";

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { assessLocation, getActiveWellList, getWellSimilarity } from '@/lib/api';
import type { LocationAssessment, ActiveWell, SimilarityResult } from '@/lib/types';
import { Loader2, Target, AlertTriangle, Info, MapPin, Sparkles, Filter, SlidersHorizontal } from 'lucide-react';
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
    <div className="h-full w-full flex items-center justify-center bg-surface-subtle rounded-xl text-muted border border-default">
      <Loader2 className="h-6 w-6 animate-spin mr-2 text-primary" />
      <span className="text-xs">Loading spatial map...</span>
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
          if (simData && Array.isArray(simData.results)) {
            setSimilarityResults(simData.results);
            setActiveTab('similarity');
          }
        } catch (simErr) {
          console.error('Similarity calculation error', simErr);
        }
      }
    } catch (err) {
      console.error(err);
      setError('Failed to analyze location and fetch nearby wells.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    getActiveWellList()
      .then((data) => {
        if (Array.isArray(data)) setActiveWells(data);
      })
      .catch((err) => console.error('Could not fetch active wells', err));
    handleAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterToggle = (value: string) => {
    if (value === 'all') {
      setActiveFilters(['all']);
      return;
    }

    let newFilters = activeFilters.filter((f) => f !== 'all');
    if (newFilters.includes(value)) {
      newFilters = newFilters.filter((f) => f !== value);
    } else {
      newFilters.push(value);
    }

    if (newFilters.length === 0) newFilters = ['all'];
    setActiveFilters(newFilters);
  };

  const filteredAndSortedWells = useMemo(() => {
    if (!assessment) return [];

    let result = [...assessment.nearby_wells];

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (w) => w.name.toLowerCase().includes(q) || w.well_id.toLowerCase().includes(q)
      );
    }

    // Filter
    if (!activeFilters.includes('all')) {
      result = result.filter((w) => {
        if (activeFilters.includes('events') && w.events.length > 0) return true;
        if (
          activeFilters.includes('kick') &&
          w.events.some((e) => e.includes('kick') || e.includes('blowout'))
        )
          return true;
        if (activeFilters.includes('loss') && w.events.some((e) => e.includes('loss')))
          return true;
        if (activeFilters.includes('stuck') && w.events.some((e) => e.includes('stuck')))
          return true;
        return false;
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

  return (
    <ContentLayout>
      <PageHeader
        title="Nearby Wells & Spatial Exploration"
        description="Discover offset wells, map geological hazards, and evaluate multi-pillar similarity across the Assam sector."
        badge={
          <Badge variant="info" size="sm" dot>
            GIS Analysis
          </Badge>
        }
      />

      {/* Active Reference Well Selector */}
      <ActiveWellSelector
        wells={activeWells}
        selectedWellId={selectedReferenceWellId}
        onSelect={handleActiveWellSelect}
        isLoading={isLoading}
        className="mb-6"
      />

      {/* Spatial Query Configuration Bar */}
      <Card className="mb-6">
        <CardBody className="p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row gap-4 items-end">
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3.5 flex-1 w-full">
              <div>
                <label className="label">Latitude</label>
                <Input
                  type="number"
                  step="any"
                  value={lat}
                  onChange={(e) => setLat(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="label">Longitude</label>
                <Input
                  type="number"
                  step="any"
                  value={lon}
                  onChange={(e) => setLon(Number(e.target.value))}
                />
              </div>
              <div className="col-span-2">
                <div className="flex justify-between items-center mb-1">
                  <label className="label mb-0">Analysis Radius</label>
                  <span className="text-xs font-mono font-bold text-primary">{radius} km</span>
                </div>
                <div className="flex items-center h-9">
                  <input
                    type="range"
                    min="1"
                    max="300"
                    className="w-full accent-primary h-2 bg-surface-subtle border border-default rounded-lg appearance-none cursor-pointer"
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                  />
                </div>
              </div>
              <div>
                <label className="label">Depth (m)</label>
                <Input
                  type="number"
                  step="100"
                  value={depth}
                  onChange={(e) => setDepth(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="label">Formation</label>
                <Select value={formation} onChange={(e) => setFormation(e.target.value)}>
                  <option value="sandstone">Sandstone</option>
                  <option value="shale">Shale</option>
                  <option value="limestone">Limestone</option>
                  <option value="carbonate">Carbonate</option>
                  <option value="dolomite">Dolomite</option>
                </Select>
              </div>
              <div className="md:col-span-2 xl:col-span-1">
                <label className="label">Trajectory</label>
                <Select value={trajectory} onChange={(e) => setTrajectory(e.target.value)}>
                  <option value="vertical">Vertical</option>
                  <option value="directional">Directional</option>
                  <option value="horizontal">Horizontal</option>
                  <option value="erd">ERD</option>
                </Select>
              </div>
            </div>
            <div className="w-full lg:w-auto shrink-0">
              <Button
                variant="primary"
                size="md"
                className="w-full lg:w-auto h-9 whitespace-nowrap shadow-xs"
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <StatCard
              title="Corridor Risk Level"
              value={isLoading ? '-' : assessment?.risk_prediction.risk_category || 'N/A'}
              icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
              subtitle="Heuristic and ML synthesis"
            />
            <StatCard
              title="Predicted NPT"
              value={
                isLoading
                  ? '-'
                  : assessment?.risk_prediction.predicted_npt_hours
                  ? `${Math.round(assessment.risk_prediction.predicted_npt_hours)} hrs`
                  : '0 hrs'
              }
              icon={<Info className="h-5 w-5 text-blue-500" />}
              subtitle="Downhole non-productive estimate"
            />
            <StatCard
              title="Offset Wells Found"
              value={isLoading ? '-' : assessment?.nearby_wells.length.toString() || '0'}
              icon={<MapPin className="h-5 w-5 text-emerald-500" />}
              subtitle={`Within ${radius} km search boundary`}
            />
          </div>

          {/* Interactive Split View: Map + Filterable List */}
          <div className="flex flex-col lg:flex-row gap-6 mb-6 h-auto lg:h-[620px]">
            {/* Map (55%) */}
            <Card className="w-full lg:w-[55%] h-[400px] lg:h-full flex flex-col overflow-hidden">
              <div className="flex-1 p-2 bg-surface-subtle/30">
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
              </div>
            </Card>

            {/* List & Similarity Panel (45%) */}
            <Card className="w-full lg:w-[45%] h-[500px] lg:h-full flex flex-col overflow-hidden">
              <CardHeader className="pb-3 border-b border-default bg-surface-subtle/20">
                <div className="flex flex-col gap-3 w-full">
                  <div className="flex items-center justify-between border-b border-default pb-2">
                    <div className="flex gap-1.5 p-1 bg-surface-subtle border border-default rounded-xl">
                      <button
                        type="button"
                        onClick={() => setActiveTab('standard')}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all select-none',
                          activeTab === 'standard'
                            ? 'bg-surface text-heading shadow-xs border border-default'
                            : 'text-muted hover:text-heading'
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
                            : 'text-muted hover:text-heading'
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
                          <option value="nearest">Nearest</option>
                          <option value="events">Most Events</option>
                          <option value="deepest">Deepest</option>
                        </Select>
                      </div>
                      <FilterBar
                        filters={FILTER_OPTIONS}
                        activeFilters={activeFilters}
                        onToggle={handleFilterToggle}
                      />
                    </>
                  ) : (
                    <div className="text-[11px] text-muted leading-relaxed">
                      Multi-dimensional similarity ranked across Geo (30%), Formation (20%), Depth (15%), Trajectory (15%), Logs (10%), and Risk (10%).
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardBody className="flex-1 overflow-y-auto p-4 pt-3 space-y-3">
                {activeTab === 'similarity' ? (
                  isLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                      <Skeleton key={i} className="h-28 w-full rounded-xl" />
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
                    <Skeleton key={i} className="h-24 w-full rounded-xl" />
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
              title="Key Risk Factors"
              subtitle="Downhole hazard conditions identified in the offset database"
            />
            <CardBody className="p-5">
              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-24 rounded-xl" />
                  ))}
                </div>
              ) : assessment?.risk_factors && assessment.risk_factors.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {assessment.risk_factors.map((factor, idx) => (
                    <div
                      key={idx}
                      className="p-4 border border-default rounded-xl bg-surface-subtle/50 hover:shadow-xs hover:border-primary/30 transition-all"
                    >
                      <div className="flex justify-between items-start mb-2 gap-2">
                        <h4 className="font-semibold text-heading text-xs sm:text-sm">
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
