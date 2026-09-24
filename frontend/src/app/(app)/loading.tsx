import { SkeletonCard } from '@/components/ui/Skeleton';

export default function AppLoading() {
  return (
    <div className="page-shell space-y-6" aria-label="Loading workspace" role="status">
      <div className="page-intro min-h-[138px] animate-pulse">
        <div className="h-3 w-36 rounded-full bg-surface-secondary" />
        <div className="mt-5 h-9 w-2/3 max-w-xl rounded-lg bg-surface-secondary" />
        <div className="mt-3 h-4 w-full max-w-2xl rounded-full bg-surface-secondary" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => <SkeletonCard key={index} className="h-32" />)}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SkeletonCard className="h-80" />
        <SkeletonCard className="h-80" />
      </div>
    </div>
  );
}
