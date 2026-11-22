import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-zinc-200/80 dark:bg-zinc-800 ${className}`}
      aria-hidden="true"
    />
  );
}

export function TopProgressBar({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="top-progress-bar"
          initial={{ opacity: 0, scaleX: 0 }}
          animate={{ opacity: 1, scaleX: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.05 : 0.35, ease: EASE_OUT_EXPO }}
          style={{ transformOrigin: '0% 50%' }}
          className="h-0.5 w-full bg-gradient-to-r from-amber-500 via-amber-400 to-zinc-900"
        />
      )}
    </AnimatePresence>
  );
}

export function AdminPageTransition({
  children,
  tabKey,
}: {
  children: React.ReactNode;
  tabKey: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      key={tabKey}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
      transition={{ duration: reduced ? 0.1 : 0.22, ease: EASE_OUT_EXPO }}
      className="min-w-0 w-full"
    >
      {children}
    </motion.div>
  );
}

export function FadeInItem({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0.1 : 0.24, delay: reduced ? 0 : delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ModalTransition({
  open,
  onClose,
  children,
  maxWidthClass = 'max-w-2xl',
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0.08 : 0.18 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            key="modal-surface"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: reduced ? 0.08 : 0.2, ease: EASE_OUT_EXPO }}
            className={`w-full ${maxWidthClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-6" aria-busy="true" aria-label="Carregando dashboard">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-2">
            <SkeletonBlock className="h-3 w-20 sm:w-28" />
            <SkeletonBlock className="h-6 sm:h-7 w-24 sm:w-36" />
            <SkeletonBlock className="h-2.5 sm:h-3 w-28 sm:w-40" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className={`bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 flex justify-between items-center ${
              i === 2 ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="space-y-2">
              <SkeletonBlock className="h-3 w-20 sm:w-24" />
              <SkeletonBlock className="h-5 sm:h-6 w-24 sm:w-32" />
            </div>
            <SkeletonBlock className="h-4 w-12 sm:w-16" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4">
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-44 sm:h-52 w-full" />
        </div>
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-3">
          <SkeletonBlock className="h-4 w-36" />
          {[0, 1, 2, 3, 4].map((r) => (
            <SkeletonBlock key={r} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="p-3.5 sm:p-6 space-y-3" aria-busy="true" aria-label="Carregando tabela">
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-4 pb-2 border-b border-zinc-100 dark:border-zinc-800">
        {[0, 1, 2, 3, 4].map((c) => (
          <SkeletonBlock key={c} className={`h-3.5 w-full ${c >= 3 ? 'hidden sm:block' : ''}`} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-4 py-2 items-center">
          <SkeletonBlock className="h-4 w-20 sm:w-24" />
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-16 sm:w-28 ml-auto sm:ml-0" />
          <SkeletonBlock className="hidden sm:block h-4 w-20" />
          <SkeletonBlock className="hidden sm:block h-4 w-20 ml-auto" />
        </div>
      ))}
    </div>
  );
}

export function CatalogGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <SkeletonBlock className="h-44 w-full rounded-none" />
          <div className="p-4 space-y-2.5">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-4 w-44" />
            <SkeletonBlock className="h-5 w-24" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-6 max-w-4xl" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <SkeletonBlock className="h-5 w-64" />
          <SkeletonBlock className="h-3.5 w-96 max-w-full" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReportsSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-6" aria-busy="true">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-zinc-200 rounded-xl p-3 sm:p-5 space-y-2">
            <SkeletonBlock className="h-3 w-20 sm:w-28" />
            <SkeletonBlock className="h-6 sm:h-7 w-24 sm:w-32" />
          </div>
        ))}
      </div>
      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <TableSkeleton rows={5} />
      </div>
    </div>
  );
}
