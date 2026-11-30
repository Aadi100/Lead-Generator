"use client";

import Link from 'next/link';
import { LeadsIcon } from '@/components/Icons';
import { Badge, buttonClass } from '@/components/ui';
import { timeAgo, truncate } from '@/lib/format';
import type { Lead } from '@/lib/types';
import { Panel, PanelEmpty } from './Panel';

/** The newest leads, with the three numbers that matter. Each lead opens in the Leads page. */
export function NewLeadsCard({ leads, counts }: { leads: Lead[]; counts: { newLeads24: number; highMatch: number; leadsTotal: number } }) {
  const latest = leads.filter((l) => l.status === 'New').slice(0, 6);
  const facts = [
    { label: 'New in 24 hours', value: counts.newLeads24 },
    { label: 'Strong fits waiting', value: counts.highMatch },
    { label: 'All leads', value: counts.leadsTotal },
  ];
  return (
    <Panel title="New leads" subtitle="The newest leads waiting for you" href="/leads" linkLabel="All leads">
      <dl className="mb-4 grid grid-cols-3 gap-2">
        {facts.map((f) => (
          <div key={f.label} className="rounded-ctl bg-surface-2/60 px-3 py-2">
            <dd className="font-num text-xl font-semibold text-fg">{f.value}</dd>
            <dt className="text-xs text-fg-subtle">{f.label}</dt>
          </div>
        ))}
      </dl>
      {latest.length === 0 ? (
        <PanelEmpty
          icon={<LeadsIcon className="h-5 w-5" />}
          title="No new leads right now"
          text="New leads show up here as the background helper finds them."
          action={<Link href="/leads" className={buttonClass('secondary', 'sm')}>Open leads</Link>}
        />
      ) : (
        <ul className="space-y-1.5">
          {latest.map((l) => (
            <li key={l.id}>
              <Link href={`/leads?lead=${encodeURIComponent(l.id)}`} className="flex items-center gap-3 rounded-ctl bg-surface-2/60 px-3 py-2 transition-colors duration-fast hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{truncate(l.title, 90)}</span>
                  <span className="block truncate text-xs text-fg-subtle">
                    {l.source} · {timeAgo(l.created_at)}
                  </span>
                </span>
                {(l.fit_score ?? 0) >= 70 && <Badge tone="success">Fit {Math.round(l.fit_score ?? 0)}</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
