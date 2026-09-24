import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function severityColor(severity: string): string {
  switch (severity) {
    case 'critical': return 'text-red-500 bg-red-500/10 border-red-500/30';
    case 'high': return 'text-orange-500 bg-orange-500/10 border-orange-500/30';
    case 'medium': return 'text-yellow-500 bg-yellow-500/10 border-yellow-500/30';
    case 'low': return 'text-green-500 bg-green-500/10 border-green-500/30';
    default: return 'text-blue-500 bg-blue-500/10 border-blue-500/30';
  }
}

export function riskColor(category: string): string {
  switch (category) {
    case 'High': return 'text-red-400';
    case 'Medium': return 'text-yellow-400';
    case 'Low': return 'text-green-400';
    default: return 'text-gray-400';
  }
}

export function formatDepth(m: number): string {
  return `${m.toLocaleString(undefined, { maximumFractionDigits: 0 })} m`;
}

export function toTimestampMilliseconds(ts: number | string): number | null {
  const numeric = typeof ts === 'string' ? Number(ts) : ts;
  if (!Number.isFinite(numeric)) return null;

  // API timestamps are Unix seconds, while a few browser-native values may
  // already be Unix milliseconds. Supporting both prevents 1970-era labels.
  return Math.abs(numeric) < 1_000_000_000_000 ? numeric * 1000 : numeric;
}

export function formatTimestamp(ts: number | string): string {
  const milliseconds = toTimestampMilliseconds(ts);
  return milliseconds === null ? '—' : new Date(milliseconds).toLocaleTimeString();
}

export function formatDateTime(ts: number | string): string {
  const milliseconds = toTimestampMilliseconds(ts);
  return milliseconds === null ? '—' : new Date(milliseconds).toLocaleString();
}

export function eventIcon(type: string): string {
  switch (type) {
    case 'kick': return '⚡';
    case 'loss_circulation': return '💧';
    case 'stuck_pipe': return '🔧';
    case 'blowout': return '🔥';
    case 'torque_spike': return '⚙️';
    default: return '📌';
  }
}

export function lithologyColor(lithology: string): string {
  const l = (lithology || '').toLowerCase();
  if (l.includes('sandstone/shale') || l.includes('sand/shale')) return '#d97706';
  if (l.includes('sand')) return '#f59e0b';
  if (l.includes('shale') || l.includes('clay')) return '#6b7280';
  if (l.includes('chalk')) return '#38bdf8';
  if (l.includes('lime') || l.includes('carbonate')) return '#3b82f6';
  if (l.includes('dolo')) return '#8b5cf6';
  if (l.includes('marl')) return '#84cc16';
  if (l.includes('anhydrite')) return '#ec4899';
  if (l.includes('halite') || l.includes('salt')) return '#c084fc';
  if (l.includes('coal')) return '#1e293b';
  if (l.includes('tuff')) return '#14b8a6';
  if (l.includes('basement')) return '#475569';
  return '#94a3b8';
}

