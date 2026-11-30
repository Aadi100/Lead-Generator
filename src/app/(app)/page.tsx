"use client";

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useShell } from '@/components/AppShell';
import { PageContainer, PageHeader } from '@/components/shell';
import { NewTaskModal } from '@/components/shell/TopbarMenus';
import { CaptureIcon, TasksIcon } from '@/components/Icons';
import { Banner, Button, buttonClass } from '@/components/ui';
import { supabase } from '@/lib/supabaseClient';
import { computeModel, useDashboard, type DashModel } from '@/lib/dashboard-data';
import { TodayCard } from '@/components/dashboard/TodayCard';
import { NewLeadsCard } from '@/components/dashboard/NewLeadsCard';
import { PanelSkeleton } from '@/components/dashboard/Panel';

function greeting(h: number): string {
  if (h < 5) return 'Working late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** ONE plain sentence about what needs the person today. */
function attentionSentence(m: DashModel | null): string {
  if (!m) return 'Loading your day…';
  const t = m.today;
  const bits: string[] = [];
  if (t.repliesCount) bits.push(`${plural(t.repliesCount, 'reply', 'replies')} to read`);
  if (t.draftsCount) bits.push(`${plural(t.draftsCount, 'draft')} to review`);
  if (t.tasks.length) bits.push(`${plural(t.tasks.length, 'task')} due`);
  if (bits.length === 0) return 'You are all caught up. Nothing needs you right now.';
  return `You have ${bits.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
}

export default function DashboardPage() {
  const { email, pushToast, refreshCounts } = useShell();
  const { raw, loading, error, reload, patchRaw } = useDashboard();
  const [taskOpen, setTaskOpen] = useState(false);

  const model = useMemo(() => (raw ? computeModel(raw) : null), [raw]);
  const name = raw?.settings.profile.your_name.trim() || email.split('@')[0] || 'there';
  const now = new Date();

  const toggleTask = useCallback(
    async (id: string) => {
      if (!raw) return;
      const before = raw.tasks;
      const stamp = new Date().toISOString();
      patchRaw((r) => ({ ...r, tasks: r.tasks.map((t) => (t.id === id ? { ...t, done: true, done_at: stamp } : t)) }));
      const { error: err } = await supabase.from('tasks').update({ done: true, done_at: stamp }).eq('id', id);
      if (err) {
        patchRaw((r) => ({ ...r, tasks: before }));
        pushToast('error', `Could not mark the task done: ${err.message}`);
      } else {
        pushToast('success', 'Task done');
        void refreshCounts();
      }
    },
    [raw, patchRaw, pushToast, refreshCounts],
  );

  return (
    <PageContainer>
      <PageHeader
        title={`${greeting(now.getHours())}, ${name}`}
        subtitle={attentionSentence(model)}
        actions={
          <>
            <Link href="/capture" className={buttonClass('ghost', 'md')}>
              <CaptureIcon className="h-4 w-4" />
              Capture<span className="hidden sm:inline"> a lead</span>
            </Link>
            <Button variant="ghost" leftIcon={<TasksIcon className="h-4 w-4" />} onClick={() => setTaskOpen(true)}>
              New task
            </Button>
          </>
        }
      />

      {error && (
        <Banner
          tone="danger"
          title="Could not load the dashboard"
          className="mb-4"
          action={
            <Button size="sm" variant="secondary" onClick={() => void reload()}>
              Retry
            </Button>
          }
        >
          {error}
        </Banner>
      )}

      <div className="space-y-5">
        {loading || !raw || !model ? (
          <PanelSkeleton rows={5} />
        ) : (
          <>
            <TodayCard today={model.today} onToggleTask={toggleTask} />
            <NewLeadsCard leads={raw.leads} counts={raw.counts} />
          </>
        )}
      </div>

      <NewTaskModal
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        onCreated={(msg) => {
          pushToast('success', msg);
          void reload();
          void refreshCounts();
        }}
      />
    </PageContainer>
  );
}
