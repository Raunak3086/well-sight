'use client';

import React, { useState } from 'react';
import { ContentLayout } from '@/components/layout/ContentLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MetricCard } from '@/components/domain/MetricCard';
import { generateReport, assessLocation } from '@/lib/api';
import { FileDown, FileText, CheckCircle2, Loader2, Calendar } from 'lucide-react';
import type { LocationAssessment } from '@/lib/types';

export default function ReportsPage() {
  const [lat, setLat] = useState('27.4728');
  const [lon, setLon] = useState('94.912');
  const [radius, setRadius] = useState('15');
  const [depth, setDepth] = useState('3500');
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<LocationAssessment | null>(null);

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateError(null);
    try {
      const params = {
        lat: parseFloat(lat),
        lon: parseFloat(lon),
        radius_km: parseFloat(radius),
        total_depth: parseFloat(depth),
      };
      // Fetch assessment data for live metrics and trigger PDF download
      const [assessData] = await Promise.all([
        assessLocation(params),
        generateReport(params),
      ]);
      setAssessment(assessData);
    } catch (e: any) {
      const msg = e?.message || 'Failed to generate report. Please verify connection and parameters.';
      setGenerateError(msg);
      console.error('Report generation error:', e);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <ContentLayout>
      <PageHeader title="Reports" description="Generate risk assessment reports and pre-drill documents" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card>
            <CardHeader title="Report Configuration" subtitle="Define the area and scope for the pre-drill report" />
            <CardBody className="p-5 flex flex-col gap-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Latitude</label>
                  <Input value={lat} onChange={e => setLat(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Longitude</label>
                  <Input value={lon} onChange={e => setLon(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Radius (km)</label>
                  <Input value={radius} onChange={e => setRadius(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-heading mb-1">Target Depth (m)</label>
                  <Input value={depth} onChange={e => setDepth(e.target.value)} />
                </div>
              </div>
              
              <div className="flex flex-col gap-3 pt-4 border-t border-default-border">
                {generateError && (
                  <div className="p-3 bg-red-900/30 border border-red-700 rounded-lg text-red-300 text-sm flex items-center justify-between">
                    <span>⚠ {generateError}</span>
                    <button onClick={() => setGenerateError(null)} className="text-red-400 hover:text-red-200 text-xs">✕ Dismiss</button>
                  </div>
                )}
                <div className="flex justify-end">
                  <Button onClick={handleGenerate} disabled={generating} className="btn-primary">
                    {generating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileDown className="w-4 h-4 mr-2" />}
                    {generating ? 'Compiling AI Report...' : 'Generate Pre-Drill Report'}
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard
              title="Historical Wells"
              value={assessment ? assessment.offset_stats.num_offset_wells.toString() : '—'}
              subtitle={`in ${radius}km radius`}
            />
            <MetricCard
              title="Identified Hazards"
              value={assessment ? assessment.risk_factors.length.toString() : '—'}
              subtitle="requires mitigation"
            />
            <MetricCard
              title="Confidence Score"
              value={assessment
                ? `${Math.round((assessment.risk_prediction.high_risk_probability ?? assessment.risk_prediction.heuristic_confidence ?? 0) * 100)}%`
                : '—'}
              subtitle="based on data density"
            />
          </div>

          <Card>
            <CardHeader title="Report Contents Preview" />
            <CardBody className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {['Executive Summary', 'Offset Well Analysis', 'Formation Tops Prediction', 'Hazard Register', 'Pore Pressure Profile', 'Recommended Mud Weight', 'Casing Design Review', 'Mitigation Strategies'].map((item, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm text-heading">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    {item}
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="lg:col-span-1">
          <Card className="h-full">
            <CardHeader title="Recent Reports" subtitle="Previously generated documents" />
            <CardBody className="p-0">
              <div className="divide-y divide-default-border">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="p-4 flex items-start justify-between hover:bg-slate-50 transition-colors group cursor-pointer">
                    <div className="flex gap-3">
                      <div className="mt-0.5 p-2 bg-blue-50 text-primary rounded-lg">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-heading group-hover:text-primary transition-colors">Zechstein Pre-Drill Risk Assessment</h4>
                        <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                          <Calendar className="w-3 h-3" /> Sep {15 - i}, 2026
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="sm" className="opacity-0 group-hover:opacity-100 transition-opacity">
                      <FileDown className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </ContentLayout>
  );
}
