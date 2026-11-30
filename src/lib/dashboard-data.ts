"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient';
import { loadSettings } from './settings';
import { normalizeLead } from './format';
import { normalizeDeal, normalizeTask, type Deal, type Task } from './types-platform';
import type { Lead, OutreachRow, ReplyRow, SettingsMap } from './types';

const DAYS = 14;
const CHART_DAYS = 30;
const DAY_MS = 86_400_000;

export type DashSettings = Pick<
  SettingsMap,
  'profile' | 'profile_summary' | 'sending' | 'smtp' | 'resend' | 'imap' | 'alerts' | 'integrations' | 'worker_status'
>;

export type N8nStatus = { last_seen: string | null; last_error: { workflow: string; message: string; at: string | null } | null; errors_total: number };

export type DashRaw = {
  leads: Lead[];
  outreach: OutreachRow[];
  replies: ReplyRow[];
  deals: Deal[];
  tasks: Task[];
  funnel: { found: number; pitched: number; replied: number; won: number };
  /** Exact totals from count queries (the row lists below are only what the page needs, never the whole table). */
  counts: { newLeads24: number; highMatch: number; drafts: number; replies: number; leadsTotal: number };
  hotLeads: Lead[];
  settings: DashSettings;
  n8n: N8nStatus;
  tablesMissing: { deals: boolean; tasks: boolean };
};

type Row = Record<string, unknown>;

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
export function endOfDay(t: number): number {
  return startOfDay(t) + DAY_MS - 1;
}
const ms = (iso: string | null | undefined): number => {
  if (!iso) return NaN;
  return new Date(iso).getTime();
};

export type TodayData = {
  tasks: Task[];
  drafts: OutreachRow[];
  replies: ReplyRow[];
  followups: OutreachRow[];
  hot: Lead[];
  draftsCount: number;
  repliesCount: number;
  total: number;
};

export type DashModel = {
  today: TodayData;
};

export function computeModel(raw: DashRaw, now = Date.now()): DashModel {
  const { outreach, replies, tasks, counts } = raw;
  const eod = endOfDay(now);

  const drafts = outreach.filter((o) => o.status === 'draft');
  const unhandled = replies.filter((r) => !r.handled);

  const dueTasks = tasks
    .filter((t) => !t.done && t.due_at && ms(t.due_at) <= eod)
    .sort((a, b) => ms(a.due_at) - ms(b.due_at));
  const followups = outreach.filter((o) => o.status === 'scheduled' && o.due_at && ms(o.due_at) <= eod).sort((a, b) => ms(a.due_at) - ms(b.due_at));
  const hot = raw.hotLeads;
  const today: TodayData = {
    tasks: dueTasks,
    drafts,
    replies: unhandled,
    followups,
    hot,
    draftsCount: counts.drafts,
    repliesCount: counts.replies,
    total: dueTasks.length + counts.drafts + counts.replies + followups.length + hot.length,
  };

  return { today };
}

function n8nFrom(v: unknown): N8nStatus {
  const o = v && typeof v === 'object' ? (v as Row) : {};
  const e = o.last_error && typeof o.last_error === 'object' ? (o.last_error as Row) : null;
  return {
    last_seen: typeof o.last_seen === 'string' ? o.last_seen : null,
    last_error: e && (e.workflow || e.message) ? { workflow: String(e.workflow ?? ''), message: String(e.message ?? ''), at: typeof e.at === 'string' ? e.at : null } : null,
    errors_total: typeof o.errors_total === 'number' ? o.errors_total : 0,
  };
}

const PAGE = 1000;

/** Supabase returns at most 1000 rows per request, so read in pages with .range() until a short page or the cap. */
async function allRows(page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, cap = 5000): Promise<{ rows: Row[]; error: string | null }> {
  const rows: Row[] = [];
  for (let from = 0; from < cap; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) return { rows, error: error.message };
    const got = (data ?? []) as Row[];
    rows.push(...got);
    if (got.length < PAGE) break;
  }
  return { rows, error: null };
}

const dedupe = <T extends { id: string }>(rows: T[]): T[] => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
};

export async function fetchDashboard(): Promise<{ raw: DashRaw | null; error: string | null }> {
  const keys = ['profile', 'profile_summary', 'sending', 'smtp', 'resend', 'imap', 'alerts', 'integrations', 'worker_status'] as const;
  const leadCols = 'id,title,url,source,source_detail,status,created_at,lead_kind,fit_score,trust_score,trust_level,pitched_at,replied_at,category,budget_amount';
  const outCols = 'id,lead_id,step,channel,to_email,to_name,subject,status,due_at,sent_at,created_at,updated_at,leads(title)';
  const repCols = 'id,outreach_id,lead_id,from_email,from_name,subject,summary,category,handled,received_at,created_at';
  const now = Date.now();
  const since30 = new Date(startOfDay(now) - (CHART_DAYS - 1) * DAY_MS).toISOString();
  const since14 = new Date(startOfDay(now) - (DAYS - 1) * DAY_MS).toISOString();
  const since24h = new Date(now - DAY_MS).toISOString();
  const eod = new Date(endOfDay(now)).toISOString();
  const head = { count: 'exact' as const, head: true };
  const svc = () => supabase.from('leads').select('id', head).neq('lead_kind', 'trade');

  const [leadsQ, outRecent, outDrafts, outDue, repRecent, repOpen, dealsQ, tasksQ, hotQ, settingsQ, n8nQ, ...c] = await Promise.all([
    allRows((f, t) => supabase.from('leads').select(leadCols).neq('lead_kind', 'trade').gte('created_at', since30).order('created_at', { ascending: false }).range(f, t)),
    allRows((f, t) => supabase.from('outreach').select(outCols).gte('created_at', since14).order('created_at', { ascending: false }).range(f, t)),
    supabase.from('outreach').select(outCols).eq('status', 'draft').order('created_at', { ascending: false }).limit(50),
    supabase.from('outreach').select(outCols).eq('status', 'scheduled').lte('due_at', eod).limit(50),
    allRows((f, t) => supabase.from('replies').select(repCols).gte('created_at', since14).order('created_at', { ascending: false }).range(f, t)),
    supabase.from('replies').select(repCols).eq('handled', false).order('created_at', { ascending: false }).limit(100),
    allRows((f, t) => supabase.from('deals').select('*').order('updated_at', { ascending: false }).range(f, t)),
    allRows((f, t) => supabase.from('tasks').select('*').eq('done', false).order('due_at', { ascending: true, nullsFirst: false }).range(f, t)),
    supabase.from('leads').select(leadCols).neq('lead_kind', 'trade').eq('status', 'New').gte('fit_score', 80).order('fit_score', { ascending: false }).limit(5),
    loadSettings([...keys]),
    supabase.from('app_settings').select('value').eq('key', 'n8n_status').maybeSingle(),
    svc().neq('status', 'Ignored'), // 0 found
    svc().not('pitched_at', 'is', null), // 1 pitched
    svc().not('replied_at', 'is', null), // 2 replied
    svc().eq('status', 'Won'), // 3 won
    svc().gte('created_at', since24h), // 4 new in 24h
    svc().eq('status', 'New').gte('fit_score', 70), // 5 high match
    supabase.from('outreach').select('id', head).eq('status', 'draft'), // 6 drafts
    supabase.from('replies').select('id', head).eq('handled', false), // 7 replies
    svc(), // 8 all leads
  ]);

  if (leadsQ.error && leadsQ.rows.length === 0) return { raw: null, error: leadsQ.error };
  const n = (i: number) => c[i].count ?? 0;

  const outreach = dedupe([...(outDrafts.data ?? []), ...(outDue.data ?? []), ...outRecent.rows] as unknown as OutreachRow[]);
  const replies = dedupe([...(repOpen.data ?? []), ...repRecent.rows] as unknown as ReplyRow[]);

  return {
    error: null,
    raw: {
      leads: leadsQ.rows.map(normalizeLead),
      outreach,
      replies,
      deals: dealsQ.rows.map(normalizeDeal),
      tasks: tasksQ.rows.map(normalizeTask),
      funnel: { found: n(0), pitched: n(1), replied: n(2), won: n(3) },
      counts: { newLeads24: n(4), highMatch: n(5), drafts: n(6), replies: n(7), leadsTotal: n(8) },
      hotLeads: ((hotQ.data ?? []) as Row[]).map(normalizeLead),
      settings: settingsQ.values as DashSettings,
      n8n: n8nFrom(n8nQ.data?.value),
      tablesMissing: { deals: !!dealsQ.error, tasks: !!tasksQ.error },
    },
  };
}

/** Title of the lead an outreach row belongs to (joined select). */
export function outreachLeadTitle(o: OutreachRow): string {
  const j = (o as unknown as { leads?: { title?: string } | { title?: string }[] | null }).leads;
  const t = Array.isArray(j) ? j[0]?.title : j?.title;
  return t || o.subject || 'a lead';
}

export function useDashboard(pollMs = 60_000) {
  const [raw, setRaw] = useState<DashRaw | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    const res = await fetchDashboard();
    if (!alive.current) return;
    if (res.raw) {
      setRaw(res.raw);
      setError(null);
    } else setError(res.error ?? 'Could not load the dashboard.');
    setLoading(false);
  }, []);

  useEffect(() => {
    alive.current = true;
    void reload();
    const t = setInterval(() => void reload(), pollMs);
    const onVis = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      alive.current = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [reload, pollMs]);

  const patchRaw = useCallback((fn: (r: DashRaw) => DashRaw) => setRaw((r) => (r ? fn(r) : r)), []);
  return { raw, loading, error, reload, patchRaw };
}
