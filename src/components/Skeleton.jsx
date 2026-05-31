import React, { useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { AppContext } from '../context/AppContext';
import { Card } from './Navigation';

export const Skeleton = ({ className = '' }) => (
  <div className={`animate-pulse rounded-xl bg-slate-200/90 dark:bg-slate-700/50 ${className}`} />
);

export const DashboardPageSkeleton = () => (
  <div className="space-y-8 pb-8 animate-fade-in">
    <div className="space-y-2">
      <Skeleton className="h-9 w-64 max-w-full rounded-2xl" />
      <Skeleton className="h-4 w-80 max-w-full rounded-lg" />
    </div>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-6">
      {Array.from({ length: 6 }).map((_, i) => (
        <Card key={i} className="space-y-3 !p-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-10 w-16 rounded-2xl" />
        </Card>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <Card className="!p-6 space-y-4">
        <Skeleton className="h-6 w-40 rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 11 }).map((_, i) => (
            <Skeleton key={i} className="h-10 rounded-lg" />
          ))}
        </div>
      </Card>
      <Card className="!p-6 space-y-3">
        <Skeleton className="h-6 w-36 rounded-lg" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-11 rounded-xl" />
        ))}
      </Card>
    </div>
    <Card className="!p-0 overflow-hidden">
      <Skeleton className="h-12 w-full rounded-none" />
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-none border-t border-slate-100 dark:border-slate-800" />
      ))}
    </Card>
  </div>
);

export const TablePageSkeleton = ({ cols = 6, rows = 8, showFilters = true }) => (
  <div className="space-y-6 pb-8 animate-fade-in">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-9 w-56 max-w-full rounded-2xl" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex gap-3">
        <Skeleton className="h-11 w-32 rounded-xl" />
        <Skeleton className="h-11 w-36 rounded-xl" />
      </div>
    </div>
    {showFilters && (
      <Card className="!p-4 space-y-3">
        <Skeleton className="h-10 w-full max-w-md rounded-xl" />
      </Card>
    )}
    <Card className="!p-0 overflow-hidden">
      <div className="p-4 space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-lg" />
        ))}
      </div>
    </Card>
  </div>
);

export const AuditLogsPageSkeleton = ({ showClearButton = false, rows = 7 }) => (
  <div className="w-full space-y-6 pb-8 animate-fade-in">
    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-9 w-48 rounded-2xl" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-4 w-24" />
    </div>
    <Card className="!p-4 flex flex-wrap gap-3">
      <Skeleton className="h-10 flex-1 min-w-[200px] rounded-xl" />
      {showClearButton && <Skeleton className="h-10 w-28 rounded-xl" />}
      <Skeleton className="h-10 w-28 rounded-xl" />
    </Card>
    <Card className="!p-0 overflow-hidden">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-none border-b border-slate-100 dark:border-slate-800 last:border-0" />
      ))}
    </Card>
  </div>
);

export const AuthPageSkeleton = ({ extended = false }) => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50/50 dark:bg-[#0a0f1c] p-4">
    <Card className="w-full max-w-md !p-8 space-y-4">
      <Skeleton className="h-8 w-3/4 mx-auto rounded-xl" />
      <Skeleton className="h-4 w-1/2 mx-auto rounded-lg" />
      {Array.from({ length: extended ? 6 : 3 }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full rounded-xl" />
      ))}
      <Skeleton className="h-12 w-full rounded-xl" />
    </Card>
  </div>
);

export const PageSkeleton = () => {
  const { pathname } = useLocation();
  const { currentUser } = useContext(AppContext);

  if (pathname === '/') {
    if (currentUser?.roleType === 'Signatory') {
      return (
        <div className="space-y-8 pb-8 animate-fade-in">
          <Skeleton className="h-10 w-64 rounded-2xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="space-y-3 !p-6">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-16" />
              </Card>
            ))}
          </div>
        </div>
      );
    }
    return <DashboardPageSkeleton />;
  }

  if (pathname === '/logs') return <AuditLogsPageSkeleton rows={8} />;
  return <TablePageSkeleton />;
};
