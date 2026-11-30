"use client";

import Link from 'next/link';
import { ActivityIcon } from '@/components/Icons';
import { cx } from '@/components/ui';
import type { ActivityItem } from '@/lib/activity';
import { timeAgo } from '@/lib/format';
import { Panel, PanelEmpty } from './Panel';

const KIND: Record<ActivityItem['kind'], { dot: string; label: string }> = {
  lead: { dot: 'bg-primary', label: 'Lead' },
  sent: { dot: 'bg-info-solid', label: 'Sent' },
  reply: { dot: 'bg-warning-solid', label: 'Reply' },
  deal: { dot: 'bg-success-solid', label: 'Deal' },
};

export function ActivityCard({ items, loading, error }: { items: ActivityItem[]; loading: boolean; error: string | null }) {
  return (
    <Panel title="Recent activity" subtitle="Latest leads, messages, replies and deals" href="/activity" linkLabel="Activity">
      {loading ? (
        <div className="space-y-2" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-ctl bg-surface-2" />
          ))}
        </div>
      ) : error && items.length === 0 ? (
        <PanelEmpty icon={<ActivityIcon className="h-5 w-5" />} title="Could not load activity" text={error} />
      ) : items.length === 0 ? (
        <PanelEmpty icon={<ActivityIcon className="h-5 w-5" />} title="Nothing has happened yet" text="New leads, sent messages and replies will line up here." />
      ) : (
        <ul className="-mx-1 space-y-0.5">
          {items.map((it) => (
            <li key={it.id}>
              <Link href={it.href} className="flex items-start gap-3 rounded-ctl px-2 py-1.5 transition-colors duration-fast hover:bg-surface-2/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', KIND[it.kind].dot)} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-fg">
                    <span className="sr-only">{KIND[it.kind].label}: </span>
                    {it.title}
                  </span>
                  {it.detail && <span className="block truncate text-xs text-fg-subtle">{it.detail}</span>}
                </span>
                <span className="shrink-0 pt-0.5 text-xs text-fg-subtle">{timeAgo(it.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
