import { errMsg } from '../lib/api';

// Grey placeholder shapes shown while a page's data is on its way (instead of a blank spinner),
// so the page layout appears at once and nothing jumps when the data arrives.

export function Bone({ className = '' }) {
  return <div className={`skeleton ${/\brounded/.test(className) ? '' : 'rounded-md'} ${className}`} />;
}

function Card({ children, className = '' }) {
  return <div className={`rounded-box border border-base-300 bg-base-100 p-3.5 sm:p-5 ${className}`}>{children}</div>;
}

export function HeaderSkeleton({ buttons = 2 }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" aria-hidden>
      <div className="space-y-2">
        <Bone className="h-8 w-48" />
        <Bone className="h-4 w-36" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: buttons }, (_, i) => (
          <Bone key={i} className="h-9 w-28 sm:h-10" />
        ))}
      </div>
    </div>
  );
}

export function StatsSkeleton({ count = 6, className = 'grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3' }) {
  return (
    <div className={className} aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}>
          <div className="flex justify-between gap-2">
            <div className="flex-1 space-y-2">
              <Bone className="h-3 w-2/3" />
              <Bone className="h-6 w-3/4" />
              <Bone className="h-3 w-1/2" />
            </div>
            <Bone className="size-8 shrink-0 sm:size-11" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Cards on phones, rows on wide screens */
export function ListSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <Card key={i} className="flex items-center gap-3">
          <Bone className="size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Bone className="h-4 w-1/2" />
            <Bone className="h-3 w-3/4" />
          </div>
          <Bone className="hidden h-6 w-20 sm:block" />
        </Card>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <HeaderSkeleton />
      <Bone className="mb-3 h-4 w-20" />
      <StatsSkeleton />
      <Bone className="mb-3 mt-8 h-4 w-32" />
      <StatsSkeleton />
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <HeaderSkeleton buttons={3} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="space-y-4">
          <div className="flex items-center gap-4 sm:flex-col">
            <Bone className="size-20 shrink-0 rounded-full sm:size-36" />
            <div className="w-full space-y-2 sm:flex sm:flex-col sm:items-center">
              <Bone className="h-5 w-40" />
              <Bone className="h-4 w-28" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="space-y-1.5">
                <Bone className="h-3 w-16" />
                <Bone className="h-4 w-24" />
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-6 xl:col-span-2">
          <Card className="space-y-3">
            <Bone className="h-5 w-24" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Bone className="h-10" />
              <Bone className="h-10" />
              <Bone className="h-10" />
            </div>
          </Card>
          <StatsSkeleton count={3} className="grid grid-cols-3 gap-2 sm:gap-4" />
          <Card className="space-y-3">
            <Bone className="h-5 w-32" />
            <Bone className="h-4 w-full" />
            <Bone className="h-4 w-full" />
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Generic page while its code is still downloading */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <HeaderSkeleton />
      <ListSkeleton rows={5} />
    </div>
  );
}

/** Nothing could be loaded (no internet and nothing saved yet) */
export function LoadError({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-box border border-base-300 bg-base-100 px-6 py-14 text-center">
      <p className="text-4xl" aria-hidden>
        📶
      </p>
      <p className="font-semibold">Could not load this page</p>
      <p className="max-w-sm text-sm text-base-content/60">{error ? errMsg(error) : 'Check your internet connection and try again.'}</p>
      {onRetry && (
        <button className="btn btn-primary btn-sm mt-1" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
