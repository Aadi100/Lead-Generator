// Settings navigation. Other modules link to /settings?tab=<id>.
// Four main tabs (Profile, Email, AI, Targeting) plus one "Advanced" tab that holds every other setting as a collapsible section.
// Every older id still works: /settings?tab=connections opens Advanced with the Connections section open.

export type SettingsTabId =
  | 'profile'
  | 'targeting'
  | 'writing'
  | 'ai'
  | 'email'
  | 'imap'
  | 'safety'
  | 'connections'
  | 'alerts'
  | 'prospecting'
  | 'proposals'
  | 'appearance'
  | 'data';

export type PrimaryTabId = 'profile' | 'email' | 'ai' | 'targeting';
export type AdvancedSectionId = Exclude<SettingsTabId, PrimaryTabId>;
/** What the tab bar shows. */
export type SettingsKey = PrimaryTabId | 'advanced';

export type SettingsTab = { id: SettingsTabId; label: string; blurb: string };

export const PRIMARY_TABS: (SettingsTab & { id: PrimaryTabId })[] = [
  { id: 'profile', label: 'Profile & links', blurb: 'Tell me what you sell and where to find your work, so every message sounds like you.' },
  { id: 'email', label: 'Email account', blurb: 'Choose the email account your messages go out from. Nothing sends until you press Send.' },
  { id: 'ai', label: 'AI writer', blurb: 'Choose which AI writes your messages (Gemini, DeepSeek or Claude) and paste its key. You can switch any time.' },
  { id: 'targeting', label: 'Targeting', blurb: 'Choose the words and topics that decide which leads are worth your time.' },
];

export const ADVANCED_SECTIONS: (SettingsTab & { id: AdvancedSectionId })[] = [
  { id: 'writing', label: 'Writing rules', blurb: 'Set the tone and rules the AI writer follows when it drafts messages for you.' },
  { id: 'imap', label: 'Inbox for replies', blurb: 'Let me look at your inbox so I can see when someone replies. I only read.' },
  { id: 'safety', label: 'Safety', blurb: 'Rules that protect your name and your email, and the list of people never to contact.' },
  { id: 'alerts', label: 'Alerts', blurb: 'Get a message the moment a strong lead arrives, so you can reply first.' },
  { id: 'prospecting', label: 'Local business search', blurb: 'Find local businesses that may need a website, app or design, city by city.' },
  { id: 'proposals', label: 'Proposals & quotes', blurb: 'Choose how your proposals and quotes look and what they say by default.' },
  { id: 'connections', label: 'Connections & keys', blurb: 'Connect the services that find leads for you. Each one shows if it is working.' },
  { id: 'appearance', label: 'Appearance & app', blurb: 'Pick light or dark, and install Lead Radar like an app on your phone or computer.' },
  { id: 'data', label: 'Data', blurb: 'Download a copy of your leads and messages as a spreadsheet.' },
];

export const SETTINGS_TABS: SettingsTab[] = [...PRIMARY_TABS, ...ADVANCED_SECTIONS];

export const TOP_TABS: { id: SettingsKey; label: string }[] = [
  ...PRIMARY_TABS.map((t) => ({ id: t.id as SettingsKey, label: t.label })),
  { id: 'advanced', label: 'Advanced' },
];

export function isPrimaryTab(id: string): id is PrimaryTabId {
  return PRIMARY_TABS.some((t) => t.id === id);
}

// Older names that still resolve (the page used to use #replies).
const ALIASES: Record<string, SettingsTabId> = { replies: 'imap' };

/** The raw ?tab= value: any section id, or "advanced". Unknown values fall back to Profile. */
export function parseSettingsTab(raw: string | null | undefined): SettingsTabId | 'advanced' {
  if (!raw) return 'profile';
  if (raw === 'advanced') return 'advanced';
  const id = ALIASES[raw] ?? raw;
  return SETTINGS_TABS.some((t) => t.id === id) ? (id as SettingsTabId) : 'profile';
}

/** Which tab on the tab bar a parsed id belongs to. */
export function topTabOf(id: SettingsTabId | 'advanced'): SettingsKey {
  return id === 'advanced' || !isPrimaryTab(id) ? 'advanced' : id;
}

export function settingsHref(id: SettingsTabId | 'advanced'): string {
  return `/settings?tab=${id}`;
}
