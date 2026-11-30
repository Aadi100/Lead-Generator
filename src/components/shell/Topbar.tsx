"use client";

import Link from 'next/link';
import { MenuIcon } from '@/components/Icons';
import { IconButton, RadarMark } from '@/components/ui';
import { LiveDot, WorkerStatus } from './WorkerStatus';
import { NotificationsBell, QuickCreate, ThemeMenu, UserMenu } from './TopbarMenus';
import type { LiveState, WorkerInfo } from './types';

export default function Topbar({
  title,
  email,
  worker,
  live,
  onOpenSheet,
  onSignOut,
  pushToast,
}: {
  title: string;
  email: string;
  worker: WorkerInfo;
  live: LiveState;
  onOpenSheet: () => void;
  onSignOut: () => void;
  pushToast: (kind: 'success' | 'info' | 'error', message: string) => void;
}) {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 glass-edge-b px-3 sm:px-4 lg:px-6">
      <Link href="/" className="flex min-w-0 items-center gap-2 md:hidden" aria-label="Lead Radar home">
        <RadarMark />
        <span className="truncate text-[15px] font-semibold text-fg">{title}</span>
      </Link>

      <div className="ml-auto flex shrink-0 items-center gap-1">
        <QuickCreate pushToast={pushToast} />
        <NotificationsBell />
        <ThemeMenu />
        <span className="ml-1 hidden lg:block">
          <WorkerStatus worker={worker} variant="pill" />
        </span>
        <span className="mx-1.5 hidden sm:inline-flex">
          <LiveDot live={live} />
        </span>
        <span className="hidden md:block">
          <UserMenu email={email} onSignOut={onSignOut} />
        </span>
        <IconButton label="Open menu" className="md:hidden" onClick={onOpenSheet}>
          <MenuIcon className="h-[18px] w-[18px]" />
        </IconButton>
      </div>
    </header>
  );
}
