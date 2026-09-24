'use client';

import React, { ReactNode, useMemo } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleDashed,
  Clock3,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Info,
  Layers3,
  MapPin,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TriangleAlert,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';

export type ProductTone = 'blue' | 'teal' | 'amber' | 'rose' | 'violet' | 'neutral';

const toneClasses: Record<ProductTone, string> = {
  blue: 'ux-tone-blue',
  teal: 'ux-tone-teal',
  amber: 'ux-tone-amber',
  rose: 'ux-tone-rose',
  violet: 'ux-tone-violet',
  neutral: 'ux-tone-neutral',
};

export function ProductPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('ux-page ux-page-enter', className)}>{children}</div>;
}

export function ProductHero({
  eyebrow,
  title,
  description,
  tone = 'blue',
  actions,
  meta,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  tone?: ProductTone;
  actions?: ReactNode;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className={cn('ux-hero', toneClasses[tone])}>
      <div className="ux-hero__grid" aria-hidden="true" />
      <div className="ux-hero__copy">
        <div className="ux-eyebrow"><span className="ux-eyebrow__dot" />{eyebrow}</div>
        <h1 className="ux-hero__title">{title}</h1>
        <p className="ux-hero__description">{description}</p>
        {actions && <div className="ux-hero__actions">{actions}</div>}
        {meta && <div className="ux-hero__meta">{meta}</div>}
      </div>
      {children && <div className="ux-hero__aside">{children}</div>}
    </section>
  );
}

export function ProductPanel({
  title,
  description,
  eyebrow,
  action,
  children,
  className,
  tone = 'neutral',
  flush = false,
}: {
  title?: string;
  description?: string;
  eyebrow?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: ProductTone;
  flush?: boolean;
}) {
  return (
    <section className={cn('ux-panel', toneClasses[tone], className)}>
      {(title || description || eyebrow || action) && (
        <header className="ux-panel__header">
          <div className="ux-panel__heading">
            {eyebrow && <div className="ux-panel__eyebrow">{eyebrow}</div>}
            {title && <h2 className="ux-panel__title">{title}</h2>}
            {description && <p className="ux-panel__description">{description}</p>}
          </div>
          {action && <div className="ux-panel__action">{action}</div>}
        </header>
      )}
      <div className={cn(!flush && 'ux-panel__body')}>{children}</div>
    </section>
  );
}

export function ProductMetric({
  label,
  value,
  detail,
  delta,
  direction = 'neutral',
  icon,
  tone = 'blue',
  className,
}: {
  label: string;
  value: ReactNode;
  detail?: string;
  delta?: string;
  direction?: 'up' | 'down' | 'neutral';
  icon?: ReactNode;
  tone?: ProductTone;
  className?: string;
}) {
  const DirectionIcon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : CircleDashed;
  return (
    <article className={cn('ux-metric', toneClasses[tone], className)}>
      <div className="ux-metric__top">
        <span className="ux-metric__label">{label}</span>
        {icon && <span className="ux-metric__icon">{icon}</span>}
      </div>
      <div className="ux-metric__value">{value}</div>
      <div className="ux-metric__bottom">
        {delta ? <span className={cn('ux-delta', `ux-delta--${direction}`)}><DirectionIcon />{delta}</span> : <span />}
        {detail && <span className="ux-metric__detail">{detail}</span>}
      </div>
      <div className="ux-metric__glow" aria-hidden="true" />
    </article>
  );
}

export function ProductMetricGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('ux-metric-grid', className)}>{children}</div>;
}

export function ProductStatus({
  label,
  tone = 'blue',
  pulse = false,
  icon,
}: {
  label: string;
  tone?: ProductTone;
  pulse?: boolean;
  icon?: ReactNode;
}) {
  return (
    <span className={cn('ux-status', toneClasses[tone])}>
      <span className={cn('ux-status__mark', pulse && 'ux-status__mark--pulse')}>{icon || <span />}</span>
      {label}
    </span>
  );
}

export function ProductToolbar({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div className={cn('ux-toolbar', className)}>
      {label && <span className="ux-toolbar__label">{label}</span>}
      <div className="ux-toolbar__controls">{children}</div>
    </div>
  );
}

export function ProductSectionHeading({
  label,
  title,
  description,
  action,
}: {
  label?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ux-section-heading">
      <div>
        {label && <div className="ux-section-heading__label">{label}</div>}
        <h2 className="ux-section-heading__title">{title}</h2>
        {description && <p className="ux-section-heading__description">{description}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function ProductPill({ children, tone = 'neutral', icon }: { children: ReactNode; tone?: ProductTone; icon?: ReactNode }) {
  return <span className={cn('ux-pill', toneClasses[tone])}>{icon}{children}</span>;
}

export function ProductProgress({
  label,
  value,
  detail,
  tone = 'blue',
}: {
  label: string;
  value: number;
  detail?: string;
  tone?: ProductTone;
}) {
  const safeValue = Math.max(0, Math.min(100, value));
  return (
    <div className={cn('ux-progress', toneClasses[tone])}>
      <div className="ux-progress__top"><span>{label}</span><strong>{safeValue}%</strong></div>
      <div className="ux-progress__track"><span style={{ width: `${safeValue}%` }} /></div>
      {detail && <p className="ux-progress__detail">{detail}</p>}
    </div>
  );
}

export function ProductSparkline({ values, tone = 'blue', className }: { values: number[]; tone?: ProductTone; className?: string }) {
  const points = useMemo(() => {
    if (!values.length) return '';
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    return values.map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * 100;
      const y = 36 - ((value - min) / range) * 28;
      return `${x},${y}`;
    }).join(' ');
  }, [values]);
  return (
    <svg className={cn('ux-sparkline', toneClasses[tone], className)} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ProductChart({ values, label, tone = 'blue' }: { values: number[]; label?: string; tone?: ProductTone }) {
  return (
    <div className={cn('ux-chart', toneClasses[tone])}>
      <div className="ux-chart__grid" aria-hidden="true"><span /><span /><span /><span /></div>
      <ProductSparkline values={values} tone={tone} className="ux-chart__line" />
      {label && <span className="ux-chart__label">{label}</span>}
    </div>
  );
}

export function ProductTimeline({
  items,
  emptyLabel = 'No events in this window',
}: {
  items: Array<{ title: string; detail: string; time?: string; tone?: ProductTone; icon?: ReactNode }>;
  emptyLabel?: string;
}) {
  if (!items.length) return <div className="ux-empty"><CircleDashed className="ux-empty__icon" /><span>{emptyLabel}</span></div>;
  return (
    <div className="ux-timeline">
      {items.map((item, index) => (
        <div className="ux-timeline__item" key={`${item.title}-${index}`}>
          <div className={cn('ux-timeline__marker', toneClasses[item.tone || 'blue'])}>{item.icon || <span />}</div>
          <div className="ux-timeline__content">
            <div className="ux-timeline__top"><strong>{item.title}</strong>{item.time && <time>{item.time}</time>}</div>
            <p>{item.detail}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProductList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('ux-list', className)}>{children}</div>;
}

export function ProductListItem({
  title,
  detail,
  meta,
  icon,
  tone = 'blue',
  action,
  onClick,
}: {
  title: string;
  detail?: string;
  meta?: ReactNode;
  icon?: ReactNode;
  tone?: ProductTone;
  action?: ReactNode;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className={cn('ux-list-item__icon', toneClasses[tone])}>{icon || <Activity />}</span>
      <span className="ux-list-item__copy"><strong>{title}</strong>{detail && <small>{detail}</small>}{meta && <span>{meta}</span>}</span>
      {action || <ChevronRight className="ux-list-item__arrow" />}
    </>
  );
  if (onClick) return <button type="button" onClick={onClick} className="ux-list-item ux-list-item--button">{content}</button>;
  return <div className="ux-list-item">{content}</div>;
}

export function ProductCallout({ title, description, tone = 'blue', icon, action }: { title: string; description: string; tone?: ProductTone; icon?: ReactNode; action?: ReactNode }) {
  return (
    <aside className={cn('ux-callout', toneClasses[tone])}>
      <div className="ux-callout__icon">{icon || <Info />}</div>
      <div className="ux-callout__copy"><strong>{title}</strong><p>{description}</p></div>
      {action && <div className="ux-callout__action">{action}</div>}
    </aside>
  );
}

export function ProductMapPreview({ label = 'Spatial context', children }: { label?: string; children?: ReactNode }) {
  return (
    <div className="ux-map-preview">
      <div className="ux-map-preview__noise" aria-hidden="true" />
      <div className="ux-map-preview__grid" aria-hidden="true" />
      <div className="ux-map-preview__rings" aria-hidden="true"><span /><span /><span /></div>
      <div className="ux-map-preview__pin ux-map-preview__pin--main"><MapPin /></div>
      <div className="ux-map-preview__pin ux-map-preview__pin--one"><span /></div>
      <div className="ux-map-preview__pin ux-map-preview__pin--two"><span /></div>
      <div className="ux-map-preview__pin ux-map-preview__pin--three"><span /></div>
      <div className="ux-map-preview__label"><Compass /><span>{label}</span></div>
      {children && <div className="ux-map-preview__overlay">{children}</div>}
    </div>
  );
}

export function ProductMapLegend({ items }: { items: Array<{ label: string; color: string }> }) {
  return <div className="ux-map-legend">{items.map(item => <span key={item.label}><i style={{ background: item.color }} />{item.label}</span>)}</div>;
}

export function ProductTable({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('ux-table-wrap', className)}><table className="ux-table">{children}</table></div>;
}

export function ProductTableHead({ children }: { children: ReactNode }) { return <thead><tr>{children}</tr></thead>; }
export function ProductTableCell({ children, emphasis = false }: { children: ReactNode; emphasis?: boolean }) { return <td className={emphasis ? 'ux-table__emphasis' : undefined}>{children}</td>; }

export function ProductEmpty({ title, description, icon, action }: { title: string; description: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ux-empty ux-empty--large">
      <div className="ux-empty__badge">{icon || <Waves />}</div>
      <strong>{title}</strong>
      <p>{description}</p>
      {action && <div className="ux-empty__action">{action}</div>}
    </div>
  );
}

export function ProductLoading({ lines = 4 }: { lines?: number }) {
  return (
    <div className="ux-loading" role="status" aria-label="Loading">
      <div className="ux-loading__hero"><span /><span /><span /></div>
      <div className="ux-loading__grid">{Array.from({ length: lines }).map((_, index) => <span key={index} />)}</div>
    </div>
  );
}

export function ProductError({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <div className="ux-error" role="alert">
      <div className="ux-error__icon"><TriangleAlert /></div>
      <div><strong>{title}</strong><p>{message}</p></div>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry} leftIcon={<RefreshCw />}>Retry</Button>}
    </div>
  );
}

export function ProductTabs({ items, value, onChange }: { items: Array<{ value: string; label: string; icon?: ReactNode; count?: number }>; value: string; onChange: (value: string) => void }) {
  return (
    <div className="ux-tabs" role="tablist">
      {items.map(item => <button type="button" role="tab" aria-selected={value === item.value} key={item.value} onClick={() => onChange(item.value)} className={cn('ux-tab', value === item.value && 'ux-tab--active')}><span>{item.icon}</span>{item.label}{item.count !== undefined && <em>{item.count}</em>}</button>)}
    </div>
  );
}

export function ProductBreadcrumb({ items }: { items: string[] }) {
  return <div className="ux-breadcrumb">{items.map((item, index) => <React.Fragment key={`${item}-${index}`}><span>{item}</span>{index < items.length - 1 && <ChevronRight />}</React.Fragment>)}</div>;
}

export function ProductCommandHint() {
  return <button type="button" className="ux-command-hint" onClick={() => window.dispatchEvent(new Event('nwis:open-command-palette'))}><Search /><span>Search the workspace</span><kbd>⌘ K</kbd></button>;
}

export function ProductFooter({ children }: { children?: ReactNode }) {
  return <footer className="ux-footer"><span><ShieldCheck /> Evidence-backed NWIS workspace</span>{children || <span>Assam Basin / Operational context</span>}</footer>;
}

export function ProductWellMarker({ label, active = false, tone = 'blue' }: { label: string; active?: boolean; tone?: ProductTone }) {
  return <span className={cn('ux-well-marker', toneClasses[tone], active && 'ux-well-marker--active')}><span />{label}</span>;
}

export function ProductRiskBreakdown({ items }: { items: Array<{ label: string; value: number; tone: ProductTone }> }) {
  const total = items.reduce((sum, item) => sum + item.value, 0) || 1;
  return <div className="ux-risk-breakdown"><div className="ux-risk-breakdown__bar">{items.map(item => <span key={item.label} className={toneClasses[item.tone]} style={{ width: `${(item.value / total) * 100}%` }} title={`${item.label}: ${item.value}`} />)}</div><div className="ux-risk-breakdown__legend">{items.map(item => <span key={item.label}><i className={toneClasses[item.tone]} />{item.label}<strong>{item.value}</strong></span>)}</div></div>;
}

export function ProductChecklist({ items }: { items: Array<{ label: string; detail?: string; complete?: boolean }> }) {
  return <div className="ux-checklist">{items.map(item => <div className="ux-checklist__item" key={item.label}><span className={cn('ux-checklist__check', item.complete !== false && 'ux-checklist__check--done')}>{item.complete !== false ? <Check /> : <span />}</span><span><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</span></div>)}</div>;
}

export function ProductActionLink({ href, children, icon = <ArrowUpRight /> }: { href: string; children: ReactNode; icon?: ReactNode }) {
  return <Link href={href} className="ux-action-link">{children}{icon}</Link>;
}

export function ProductIconButton({ label, children, onClick }: { label: string; children: ReactNode; onClick?: () => void }) {
  return <button type="button" className="ux-icon-button" aria-label={label} onClick={onClick}>{children}</button>;
}

export function ProductDivider({ label }: { label?: string }) {
  return <div className="ux-divider">{label && <span>{label}</span>}</div>;
}

export function ProductInfoPair({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return <div className="ux-info-pair"><span>{label}</span><strong className={mono ? 'ux-mono' : undefined}>{value}</strong></div>;
}

export function ProductScopeCard({ title, subtitle, value, icon = <Target />, tone = 'blue', action }: { title: string; subtitle: string; value: ReactNode; icon?: ReactNode; tone?: ProductTone; action?: ReactNode }) {
  return <article className={cn('ux-scope-card', toneClasses[tone])}><div className="ux-scope-card__icon">{icon}</div><div className="ux-scope-card__copy"><span>{title}</span><strong>{value}</strong><small>{subtitle}</small></div>{action || <MoreHorizontal className="ux-scope-card__more" />}</article>;
}
