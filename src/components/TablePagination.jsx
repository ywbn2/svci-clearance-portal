import React from 'react';

export const tableTextCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function SortableTh({ label, sortKey, sortConfig, onSort, className = '', style }) {
  const isSorted = sortConfig?.key === sortKey;
  const ariaSort = isSorted ? sortConfig.direction : undefined;

  return (
    <th scope="col" aria-sort={ariaSort} className={`p-0 ${className}`} style={style}>
      <button
        type="button"
        aria-description="Sortable"
        onClick={() => onSort(sortKey)}
        className="w-full h-full min-h-[44px] px-4 py-3.5 inline-flex items-center gap-1.5 text-left font-bold hover:text-svci-navy dark:hover:text-blue-300 transition-colors cursor-pointer select-none"
      >
        <span>{label}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="currentColor"
          className="sort-indicator w-3.5 h-3.5 shrink-0 transition-transform duration-150"
        >
          <path d="M8 3.5l4.25 5.5H3.75L8 3.5z" />
        </svg>
      </button>
    </th>
  );
}

export function TablePagination({ currentPage, totalPages, totalItems, startIndex, endIndex, onPageChange }) {
  if (totalPages <= 1) return null;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
      <span className="text-sm text-slate-500 dark:text-slate-400">
        Showing {startIndex} to {endIndex} of {totalItems} entries
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          className="px-4 py-2 border border-slate-200 dark:border-slate-600 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          Previous
        </button>
        <span className="text-sm font-bold text-slate-600 dark:text-slate-300 px-2">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          className="px-4 py-2 border border-slate-200 dark:border-slate-600 rounded-lg text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          Next
        </button>
      </div>
    </div>
  );
}
