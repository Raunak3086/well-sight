'use client';

import React from 'react';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils';
import {
  Play,
  Square,
  FastForward,
  Database,
  Sliders,
  Sparkles,
} from 'lucide-react';

export interface PlaybackControlBarProps {
  running: boolean;
  wellId: string;
  onWellIdChange: (wellId: string) => void;
  targetDepth: string;
  onTargetDepthChange: (depth: string) => void;
  datasetMode: 'synthetic' | 'volve';
  onDatasetModeChange: (mode: 'synthetic' | 'volve') => void;
  playbackSpeed: number; // 0.25, 0.5, 1, 2, 5, 10
  onPlaybackSpeedChange: (speed: number) => void;
  onStart: () => void;
  onStop: () => void;
  isFixtureData?: boolean;
  className?: string;
}

export function PlaybackControlBar({
  running,
  wellId,
  onWellIdChange,
  targetDepth,
  onTargetDepthChange,
  datasetMode,
  onDatasetModeChange,
  playbackSpeed,
  onPlaybackSpeedChange,
  onStart,
  onStop,
  isFixtureData = false,
  className,
}: PlaybackControlBarProps) {
  const speeds = [0.25, 0.5, 1, 2, 5, 10];

  return (
    <Card className={cn('shadow-sm', className)}>
      <CardBody className="p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Source Dataset Selector & Inputs */}
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="min-w-[140px]">
            <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">
              Source Stream
            </label>
            <div className="inline-flex rounded-lg border border-default p-0.5 bg-surface text-xs">
              <button
                type="button"
                disabled={running}
                onClick={() => onDatasetModeChange('synthetic')}
                className={cn(
                  'px-3 py-1.5 rounded-md font-medium transition-colors',
                  datasetMode === 'synthetic'
                    ? 'bg-white text-heading shadow-sm font-semibold'
                    : 'text-muted hover:text-heading'
                )}
              >
                Synthetic Rig
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => onDatasetModeChange('volve')}
                className={cn(
                  'px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1',
                  datasetMode === 'volve'
                    ? 'bg-white text-heading shadow-sm font-semibold'
                    : 'text-muted hover:text-heading'
                )}
              >
                <Database className="w-3 h-3 text-primary" />
                Volve Replay
              </button>
            </div>
          </div>

          <div className="w-32">
            <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">
              Well ID
            </label>
            <Input
              value={wellId}
              onChange={(e) => onWellIdChange(e.target.value)}
              disabled={running}
              className="h-9 text-xs"
            />
          </div>

          <div className="w-32">
            <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">
              Target Depth (m)
            </label>
            <Input
              type="number"
              value={targetDepth}
              onChange={(e) => onTargetDepthChange(e.target.value)}
              disabled={running || datasetMode === 'volve'}
              className="h-9 text-xs"
            />
          </div>

          {/* Speed Multipliers */}
          <div className="min-w-[150px]">
            <label className="block text-xs font-semibold text-muted uppercase tracking-wider mb-1">
              Playback Speed
            </label>
            <div className="inline-flex rounded-lg border border-default p-0.5 bg-surface text-xs">
              {speeds.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={running}
                  onClick={() => onPlaybackSpeedChange(s)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-md font-medium transition-colors',
                    playbackSpeed === s
                      ? 'bg-primary text-white shadow-sm font-bold'
                      : 'text-muted hover:text-heading'
                  )}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Action Controls & Stream Indicator */}
        <div className="flex items-center gap-3 self-end lg:self-center">
          {datasetMode === 'volve' && (
            <Badge variant="info" className="text-[11px] py-1">
              {isFixtureData ? 'Fixture Test Data' : 'Volve Telemetry Feed'}
            </Badge>
          )}

          {!running ? (
            <Button
              onClick={onStart}
              className="bg-emerald-600 hover:bg-emerald-700 text-white border-transparent h-10 px-5 shadow-sm"
            >
              <Play className="w-4 h-4 mr-1.5 fill-current" />
              {datasetMode === 'volve' ? 'Start Replay' : 'Start Simulation'}
            </Button>
          ) : (
            <Button
              onClick={onStop}
              className="bg-red-600 hover:bg-red-700 text-white border-transparent h-10 px-5 shadow-sm"
            >
              <Square className="w-4 h-4 mr-1.5 fill-current" />
              Stop Feed
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
