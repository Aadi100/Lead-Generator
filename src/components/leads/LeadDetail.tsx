"use client";

import { useState } from 'react';
import type { Lead, OutreachRow, ReplyRow, SendingSettings, Status } from '@/lib/types';
import type { LeadLink } from '@/lib/types-intel';
import type { LeadGroupInfo } from '@/lib/lead-identity';
import { isHttpUrl, timeAgo } from '@/lib/format';
import type { ToastItem } from '@/components/ui';
import { Button, IconButton, MenuItem, MenuSeparator, Popover, Spinner, Tabs, cx } from '@/components/ui';
import { ProposalsIcon } from '@/components/proposals/ProposalIcon';
import { CalendarIcon, ChevronIcon, DealsIcon, ExternalIcon, MailIcon, SparkIcon, XIcon } from '@/components/Icons';
import DraftPanel from '@/components/DraftPanel';
import EnrichmentBlock from '@/components/EnrichmentBlock';
import LeadOverview from './LeadOverview';
import LeadNotes from './LeadNotes';
import LeadAlsoSeen from './LeadAlsoSeen';
import ReplyAssistCard from '@/components/outbox/ReplyAssistCard';
import { NEXT_STEP, StatusDot, leadSummary } from './LeadBits';

export type DetailTab = 'overview' | 'company' | 'messages' | 'notes';

const FLOW: Status[] = ['New', 'Pitched', 'Replied', 'Won', 'Lost'];

export type LeadDetailProps = {
  /** panel: fills its own scrolling column. drawer: sits inside a Drawer that scrolls and already has side padding. */
  mode: 'panel' | 'drawer';
  lead: Lead;
  rows: OutreachRow[];
  now: number;
  sending: SendingSettings;
  sentToday: number;
  workerOnline: boolean;
  drafting: boolean;
  enriching: boolean;
  onClose: () => void;
  onStatus: (id: string, status: Status) => void;
  onNotes: (id: string, notes: string) => void;
  onDraft: (lead: Lead) => Promise<void> | void;
  onEnrich: (lead: Lead) => void;
  onLeadPatch: (id: string, patch: { status?: Status; pitched_at?: string }) => void;
  onReload: () => void;
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  /** Duplicate detection: the other places this person or ad was found. */
  identity?: {
    info: LeadGroupInfo | undefined;
    leadsById: Map<string, Lead>;
    outreachByLead: Map<string, OutreachRow[]>;
    decide: (link: LeadLink, state: 'confirmed' | 'split' | 'auto' | 'suspected') => Promise<string | null>;
  };
  /** Replies from this lead (newest first) for the reply assistant. */
  replies?: ReplyRow[];
  onRepliesReload?: () => void;
};

export default function LeadDetail(props: LeadDetailProps) {
  const { mode, lead, rows: allRows, now, sending, sentToday, workerOnline, drafting, enriching, onClose, onStatus, onNotes, onDraft, onEnrich, onLeadPatch, onReload, pushToast, identity, replies, onRepliesReload } = props;
  // Answers to replies (reply_to_id) are shown by the reply assistant, not in the cold sequence.
  const rows = allRows.filter((r) => !r.reply_to_id);
  const replyDrafts = allRows.filter((r) => r.reply_to_id);
  const answerable = (replies ?? []).filter((r) => r.category !== 'bounce' && r.category !== 'out_of_office').slice(0, 2);
  const [tab, setTab] = useState<DetailTab>('overview');
  const [taskSignal, setTaskSignal] = useState(0);

  const step1 = rows.find((r) => r.step === 1);
  const editable = step1?.status === 'draft';
  const canView = isHttpUrl(lead.url);
  const next = NEXT_STEP[lead.status];

  const write = async () => {
    setTab('messages');
    await onDraft(lead);
  };

  return (
    <div className={cx('flex flex-col', mode === 'panel' && 'h-full min-h-0')}>
      <header className={cx('shrink-0 space-y-3 border-b border-border pb-3', mode === 'panel' ? 'px-4 pt-4' : 'pt-0')}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-fg-subtle">
              <StatusDot status={lead.status} />
              <span className="font-medium text-fg-muted">{lead.status}</span>
              <span aria-hidden="true">·</span>
              <span>{lead.source}</span>
              <span aria-hidden="true">·</span>
              <span>{timeAgo(lead.created_at, now)}</span>
            </p>
            <h2 className="mt-1 break-words text-base font-semibold leading-snug text-fg">{lead.title}</h2>
          </div>
          <IconButton label="Close lead details" onClick={onClose} size="sm">
            <XIcon className="h-4 w-4" />
          </IconButton>
        </div>

        <p className="text-sm leading-relaxed text-fg-muted">{leadSummary(lead)}</p>

        <div className="flex items-center gap-2">
          {lead.status !== 'Ignored' &&
            (drafting ? (
              <Button variant="primary" size="lg" disabled leftIcon={<Spinner className="h-4 w-4" />} className="flex-1">
                Writing the pitch…
              </Button>
            ) : rows.length === 0 ? (
              <Button variant="primary" size="lg" onClick={() => void write()} leftIcon={<SparkIcon className="h-4 w-4" />} className="flex-1">
                Write pitch
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={() => setTab('messages')} leftIcon={<MailIcon className="h-4 w-4" />} className="flex-1">
                {editable ? 'Review & send' : 'View pitch'}
              </Button>
            ))}
          {lead.status === 'Ignored' && (
            <Button variant="primary" size="lg" onClick={() => onStatus(lead.id, 'New')} className="flex-1">
              Restore this lead
            </Button>
          )}
          <Popover
            label="More actions"
            role="menu"
            align="end"
            width="w-56"
            trigger={({ open: _open, ...p }) => (
              <Button {...p} size="lg" rightIcon={<ChevronIcon className="h-4 w-4" />}>
                More
              </Button>
            )}
          >
            {(close) => (
              <div className="p-1.5">
                {canView && (
                  <MenuItem
                    icon={<ExternalIcon className="h-4 w-4" />}
                    onClick={() => {
                      window.open(lead.url, '_blank', 'noopener,noreferrer');
                      close();
                    }}
                  >
                    Open post
                  </MenuItem>
                )}
                <MenuItem icon={<DealsIcon className="h-4 w-4" />} href={`/pipeline?view=deals&new=1&lead=${encodeURIComponent(lead.id)}`}>
                  Create deal
                </MenuItem>
                <MenuItem icon={<ProposalsIcon className="h-4 w-4" />} href={`/proposals?new=1&lead=${encodeURIComponent(lead.id)}`}>
                  Create proposal
                </MenuItem>
                <MenuItem
                  icon={<CalendarIcon className="h-4 w-4" />}
                  onClick={() => {
                    setTab('notes');
                    setTaskSignal((n) => n + 1);
                    close();
                  }}
                >
                  Add task
                </MenuItem>
                {lead.status !== 'Ignored' && (
                  <>
                    <MenuSeparator />
                    <MenuItem
                      danger
                      onClick={() => {
                        onStatus(lead.id, 'Ignored');
                        close();
                      }}
                    >
                      Ignore this lead
                    </MenuItem>
                  </>
                )}
              </div>
            )}
          </Popover>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-fg-subtle">Stage</span>
          <div role="radiogroup" aria-label="Lead status" className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-ctl border border-border bg-surface-2 p-0.5">
            {FLOW.map((s) => {
              const on = lead.status === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => !on && onStatus(lead.id, s)}
                  className={cx(
                    'btn inline-flex min-h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-[13px] font-medium transition-colors duration-fast coarse:min-h-10',
                    on ? 'bg-surface text-fg shadow-md ring-1 ring-border' : 'text-fg-muted hover:text-fg',
                    !on && s === next && rows.length > 0 && 'text-primary-text',
                  )}
                >
                  <StatusDot status={s} className="h-1.5 w-1.5" />
                  {s}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className={cx('shrink-0 pt-2', mode === 'panel' && 'px-4')}>
        <Tabs<DetailTab>
          variant="underline"
          label="Lead sections"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'overview', label: 'Overview' },
            { id: 'company', label: 'Company' },
            { id: 'messages', label: 'Messages', count: rows.length || undefined },
            { id: 'notes', label: 'Notes' },
          ]}
        />
      </div>

      <div className={cx('py-4', mode === 'panel' && 'min-h-0 flex-1 overflow-y-auto px-4')} role="tabpanel" aria-label={tab}>
        {tab === 'overview' && (
          <div className="space-y-5">
            {identity && (
              <LeadAlsoSeen
                lead={lead}
                info={identity.info}
                leadsById={identity.leadsById}
                outreachByLead={identity.outreachByLead}
                now={now}
                decide={identity.decide}
                pushToast={pushToast}
              />
            )}
            <LeadOverview lead={lead} rows={rows} now={now} />
          </div>
        )}
        {tab === 'company' && <EnrichmentBlock key={lead.id} lead={lead} busy={enriching} onEnrich={() => onEnrich(lead)} now={now} defaultOpen />}
        {tab === 'messages' && answerable.length > 0 && (
          <div className="mb-4 space-y-3">
            {answerable.map((r) => (
              <ReplyAssistCard
                key={`${r.id}-${r.assist?.generated_at ?? r.assist_status ?? 'none'}`}
                reply={r}
                lead={lead}
                draft={replyDrafts.find((d) => d.reply_to_id === r.id) ?? null}
                sending={sending}
                sentToday={sentToday}
                workerOnline={workerOnline}
                onReload={() => {
                  onReload();
                  onRepliesReload?.();
                }}
                onLeadStatus={(s) => onStatus(lead.id, s)}
                pushToast={pushToast}
              />
            ))}
          </div>
        )}
        {tab === 'messages' && (
          <DraftPanel
            key={lead.id}
            inline
            lead={lead}
            rows={rows}
            sending={sending}
            sentToday={sentToday}
            workerOnline={workerOnline}
            drafting={drafting}
            onClose={() => undefined}
            onReload={onReload}
            onWrite={(l) => void onDraft(l)}
            onLeadPatch={onLeadPatch}
            pushToast={pushToast}
          />
        )}
        {tab === 'notes' && <LeadNotes key={lead.id} lead={lead} onNotes={onNotes} pushToast={pushToast} focusTaskSignal={taskSignal} />}
      </div>
    </div>
  );
}
