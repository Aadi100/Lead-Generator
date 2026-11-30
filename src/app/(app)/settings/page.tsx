"use client";

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageContainer, PageHeader } from '@/components/shell';
import { Skeleton, cx } from '@/components/ui';
import { ADVANCED_SECTIONS, PRIMARY_TABS, SETTINGS_TABS, TOP_TABS, isPrimaryTab, parseSettingsTab, settingsHref, topTabOf, type AdvancedSectionId, type SettingsTabId } from '@/lib/settings-nav';
import ProfileTab from '@/components/settings/ProfileTab';
import TargetingTab from '@/components/settings/TargetingTab';
import ConnectionsTab from '@/components/settings/ConnectionsTab';
import EmailTab from '@/components/settings/EmailTab';
import RepliesTab from '@/components/settings/RepliesTab';
import AlertsTab from '@/components/settings/AlertsTab';
import AiTab from '@/components/settings/AiTab';
import ProspectingTab from '@/components/settings/ProspectingTab';
import WritingTab from '@/components/settings/WritingTab';
import SafetyTab from '@/components/settings/SafetyTab';
import AppearanceTab from '@/components/settings/AppearanceTab';
import DataTab from '@/components/settings/DataTab';
import ProposalsTab from '@/components/settings/ProposalsTab';
import { HealthChip, useHealth, type Report } from '@/components/settings/StatusChip';
import { CheckIcon, ChevronIcon } from '@/components/Icons';

function Panel({ tab }: { tab: SettingsTabId }) {
  switch (tab) {
    case 'profile':
      return <ProfileTab />;
    case 'targeting':
      return <TargetingTab />;
    case 'writing':
      return <WritingTab />;
    case 'ai':
      return <AiTab />;
    case 'email':
      return <EmailTab />;
    case 'imap':
      return <RepliesTab />;
    case 'safety':
      return <SafetyTab />;
    case 'connections':
      return <ConnectionsTab />;
    case 'alerts':
      return <AlertsTab />;
    case 'prospecting':
      return <ProspectingTab />;
    case 'proposals':
      return <ProposalsTab />;
    case 'appearance':
      return <AppearanceTab />;
    case 'data':
      return <DataTab />;
  }
}

const SUMMARY_KEY = 'lr:settings-status-open';

/** Top summary: what is done and what is missing, each item opens the right tab. */
function SetupStatus({ health }: { health: Partial<Record<SettingsTabId, Report>> }) {
  const items = SETTINGS_TABS.filter((t) => health[t.id]);
  const missing = items.filter((t) => health[t.id]!.health !== 'ready');
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(SUMMARY_KEY);
      setOpen(v === null ? null : v === '1');
    } catch {
      setOpen(null);
    }
  }, []);
  if (items.length === 0) return <div className="glass h-14 animate-pulse rounded-card" aria-hidden="true" />;
  const isOpen = open ?? false;
  const toggle = () => {
    setOpen(!isOpen);
    try {
      localStorage.setItem(SUMMARY_KEY, isOpen ? '0' : '1');
    } catch {
      /* ignore */
    }
  };
  return (
    <section aria-label="Setup status" className="glass mb-5 rounded-card px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold text-fg">Setup status</h2>
        <p className="min-w-0 flex-1 text-sm text-fg-muted">
          {missing.length === 0 ? 'Everything you need is set up.' : `${items.length - missing.length} of ${items.length} done. ${missing.length} still to do.`}
        </p>
        <button type="button" onClick={toggle} aria-expanded={isOpen} className="ctl rounded-ctl px-2 py-1 text-sm font-semibold text-primary-text hover:underline">
          {isOpen ? 'Hide' : 'Show'}
        </button>
      </div>
      {isOpen && (
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((t) => {
            const r = health[t.id]!;
            const done = r.health === 'ready';
            return (
              <li key={t.id}>
                <Link
                  href={settingsHref(t.id)}
                  replace
                  scroll={false}
                  className="ctl flex min-h-11 items-center gap-2.5 rounded-ctl bg-surface-2/60 px-3 py-2 transition-colors duration-fast hover:bg-surface-2"
                >
                  <span className={cx('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full', done ? 'bg-success-soft text-success' : r.health === 'problem' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}>
                    {done ? <CheckIcon className="h-3.5 w-3.5" /> : <span aria-hidden="true" className="text-xs font-bold">!</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-fg">{t.label}</span>
                    <span className={cx('block truncate text-xs', done ? 'text-fg-subtle' : r.health === 'problem' ? 'text-danger' : 'text-warning')}>{r.label}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** One collapsible block inside the Advanced tab. Its content loads only when opened. */
function AdvancedSection({ id, label, blurb, open, onToggle, report }: { id: AdvancedSectionId; label: string; blurb: string; open: boolean; onToggle: () => void; report?: Report }) {
  return (
    <section id={`adv-${id}`} className="glass scroll-mt-20 rounded-card">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`adv-body-${id}`}
        className="ctl flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-fg">{label}</span>
          <span className="block text-sm text-fg-muted">{blurb}</span>
        </span>
        {report && <HealthChip health={report.health} label={report.label} />}
        <ChevronIcon className={cx('h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-base', !open && '-rotate-90')} />
      </button>
      {open && (
        <div id={`adv-body-${id}`} className="space-y-4 border-t border-border px-4 pb-5 pt-4 sm:px-5">
          {report && report.health !== 'ready' && <p className="text-sm text-fg-subtle">{report.note}</p>}
          <Panel tab={id} />
        </div>
      )}
    </section>
  );
}

function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const parsed = parseSettingsTab(params.get('tab'));
  const top = topTabOf(parsed);
  const health = useHealth();
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const [openSections, setOpenSections] = useState<Set<AdvancedSectionId>>(new Set());

  // Older links use /settings#email: honour them once, then move to ?tab=.
  useEffect(() => {
    if (params.get('tab')) return;
    const h = window.location.hash.replace('#', '');
    if (h) router.replace(settingsHref(parseSettingsTab(h)), { scroll: false });
  }, [params, router]);

  // A link such as /settings?tab=connections opens that section inside Advanced and scrolls to it.
  useEffect(() => {
    if (parsed === 'advanced' || isPrimaryTab(parsed)) return;
    const id = parsed as AdvancedSectionId;
    setOpenSections((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    const t = window.setTimeout(() => document.getElementById(`adv-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
    return () => window.clearTimeout(t);
  }, [parsed]);

  // Keep the active tab visible in the mobile strip.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [top]);

  const toggle = (id: AdvancedSectionId) =>
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const primary = PRIMARY_TABS.find((t) => t.id === top);
  const report = primary ? health[primary.id] : undefined;
  const advancedTodo = ADVANCED_SECTIONS.filter((t) => health[t.id] && health[t.id]!.health !== 'ready').length;

  return (
    <PageContainer>
      <PageHeader title="Settings" subtitle="Set up who you are, how leads are found, and how messages are sent." />

      <SetupStatus health={health} />

      <nav aria-label="Settings tabs" className="mb-5 border-b border-border">
        <div className="-mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {TOP_TABS.map((t) => {
            const on = t.id === top;
            return (
              <Link
                key={t.id}
                ref={on ? activeRef : undefined}
                href={settingsHref(t.id)}
                replace
                scroll={false}
                aria-current={on ? 'page' : undefined}
                className={cx(
                  'ctl relative inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap px-3 text-sm font-medium transition-colors duration-fast',
                  on ? 'text-primary-text' : 'text-fg-muted hover:text-fg',
                )}
              >
                {t.label}
                {t.id === 'advanced' && advancedTodo > 0 && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">{advancedTodo} to do</span>}
                {t.id !== 'advanced' && health[t.id as SettingsTabId] && health[t.id as SettingsTabId]!.health !== 'ready' && (
                  <span aria-label={health[t.id as SettingsTabId]!.label} className={cx('h-2 w-2 shrink-0 rounded-full', health[t.id as SettingsTabId]!.health === 'problem' ? 'bg-danger' : 'bg-warning')} />
                )}
                {on && <span aria-hidden="true" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />}
              </Link>
            );
          })}
        </div>
      </nav>

      {top === 'advanced' ? (
        <div className="min-w-0 space-y-3">
          <p className="px-1 text-sm text-fg-muted">Less common settings. Open a section to change it.</p>
          {ADVANCED_SECTIONS.map((s) => (
            <AdvancedSection key={s.id} id={s.id} label={s.label} blurb={s.blurb} open={openSections.has(s.id)} onToggle={() => toggle(s.id)} report={health[s.id]} />
          ))}
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          <div className="px-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-fg">{primary?.label}</h2>
              {report && <HealthChip health={report.health} label={report.label} />}
            </div>
            <p className="mt-1 text-sm text-fg-muted">{primary?.blurb}</p>
            {report && report.health !== 'ready' && <p className="mt-1 text-sm text-fg-subtle">{report.note}</p>}
          </div>
          <Panel key={top} tab={top as SettingsTabId} />
        </div>
      )}
    </PageContainer>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <PageHeader title="Settings" />
          <Skeleton className="h-64 w-full" />
        </PageContainer>
      }
    >
      <SettingsView />
    </Suspense>
  );
}
