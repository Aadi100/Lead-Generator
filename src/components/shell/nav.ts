// The single source of truth for the app's pages. Add a page by adding an item here (see design-system/lead-radar/UI-KIT.md).
import {
  AnalyticsIcon,
  CaptureIcon,
  ContactsIcon,
  DashboardIcon,
  HelpIcon,
  LeadsIcon,
  MoreIcon,
  PipelineIcon,
  SendIcon,
  SettingsIcon,
  SourcesIcon,
  TasksIcon,
} from '@/components/Icons';
import { ProposalsIcon } from '@/components/proposals/ProposalIcon';

export type IconComp = (props: { className?: string }) => JSX.Element;

/** Keys of the live counters the shell fetches (see counts.ts). Items reference one to show a badge. */
export type BadgeKey = 'leads' | 'outbox' | 'tasks';

export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: IconComp;
  /** Shorter wording for the tab bar inside an area (defaults to label). */
  tabLabel?: string;
  badge?: BadgeKey;
  /** Match only this exact path (use for '/'). */
  exact?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  /** Rendered small and quiet at the bottom of the sidebar. */
  quiet?: boolean;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main',
    label: 'Main',
    items: [
      { id: 'dashboard', label: 'Dashboard', href: '/', icon: DashboardIcon, exact: true },
      { id: 'leads', label: 'Leads', href: '/leads', icon: LeadsIcon },
      { id: 'outbox', label: 'Outbox', href: '/outbox', icon: SendIcon, badge: 'outbox' },
      { id: 'pipeline', label: 'Pipeline', href: '/pipeline', icon: PipelineIcon },
      { id: 'tasks', label: 'Tasks', href: '/tasks', icon: TasksIcon, badge: 'tasks' },
      { id: 'contacts', label: 'Contacts', href: '/contacts', icon: ContactsIcon },
      { id: 'reports', label: 'Reports', href: '/analytics', icon: AnalyticsIcon },
      { id: 'settings', label: 'Settings', href: '/settings', icon: SettingsIcon },
    ],
  },
  {
    id: 'more',
    label: 'More',
    quiet: true,
    items: [
      { id: 'proposals', label: 'Proposals', href: '/proposals', icon: ProposalsIcon },
      { id: 'sources', label: 'Sources', tabLabel: 'Where leads come from', href: '/sources', icon: SourcesIcon },
      { id: 'capture', label: 'Capture', tabLabel: 'Add from a page', href: '/capture', icon: CaptureIcon },
      { id: 'help', label: 'Help', href: '/help', icon: HelpIcon },
    ],
  },
];

export const ALL_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/**
 * What the person sees in the menu: one entry per page, plus a small "More" entry that holds the pages you use rarely
 * (shown as tabs inside it).
 */
export type NavArea = {
  id: string;
  label: string;
  /** One short line, used on phone and in tooltips. */
  hint: string;
  href: string;
  icon: IconComp;
  accent?: boolean;
  /** Item ids (from NAV_GROUPS) that live in this area, in tab order. */
  itemIds: string[];
  /** Counters added together for the badge. */
  badges?: BadgeKey[];
  /** Pinned to the bottom of the sidebar. */
  bottom?: boolean;
  /** Drawn small and quiet. */
  quiet?: boolean;
};

export const NAV_AREAS: NavArea[] = [
  { id: 'dashboard', label: 'Dashboard', hint: 'What needs you today', href: '/', icon: DashboardIcon, itemIds: ['dashboard'] },
  { id: 'leads', label: 'Leads', hint: 'People who may want your work', href: '/leads', icon: LeadsIcon, itemIds: ['leads'] },
  { id: 'outbox', label: 'Outbox', hint: 'Drafts, sent mail and replies', href: '/outbox', icon: SendIcon, itemIds: ['outbox'], badges: ['outbox'] },
  { id: 'pipeline', label: 'Pipeline', hint: 'Leads and deals by stage', href: '/pipeline', icon: PipelineIcon, itemIds: ['pipeline'] },
  { id: 'tasks', label: 'Tasks', hint: 'Follow-ups and to-dos', href: '/tasks', icon: TasksIcon, itemIds: ['tasks'], badges: ['tasks'] },
  { id: 'contacts', label: 'Contacts', hint: 'People and companies you deal with', href: '/contacts', icon: ContactsIcon, itemIds: ['contacts'] },
  { id: 'reports', label: 'Reports', hint: 'What is working, and what happened', href: '/analytics', icon: AnalyticsIcon, itemIds: ['reports'] },
  { id: 'more', label: 'More', hint: 'Proposals, sources, add from a page, help', href: '/proposals', icon: MoreIcon, itemIds: ['proposals', 'sources', 'capture', 'help'], bottom: true, quiet: true },
  { id: 'settings', label: 'Settings', hint: 'Profile, email, AI and targeting', href: '/settings', icon: SettingsIcon, itemIds: ['settings'], bottom: true },
];

/** The areas on the phone tab bar. A fifth "More" tab opens a sheet with the rest. */
export const MOBILE_PRIMARY_IDS = ['dashboard', 'leads', 'outbox', 'pipeline'] as const;

export function areaOfItem(itemId: string): NavArea | undefined {
  return NAV_AREAS.find((a) => a.itemIds.includes(itemId));
}

export function areaFor(pathname: string): NavArea | undefined {
  const item = activeItemFor(pathname);
  return item ? areaOfItem(item.id) : undefined;
}

/** Pages shown as tabs for the area of this path (empty when the area has only one page). */
export function tabsFor(pathname: string): NavItem[] {
  const area = areaFor(pathname);
  if (!area || area.itemIds.length < 2) return [];
  return area.itemIds.map((id) => ALL_ITEMS.find((i) => i.id === id)).filter((i): i is NavItem => !!i);
}

export function groupOf(itemId: string): NavGroup | undefined {
  return NAV_GROUPS.find((g) => g.items.some((i) => i.id === itemId));
}

function matches(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + '/');
}

/** The nav item for a path (longest matching href wins). */
export function activeItemFor(pathname: string): NavItem | undefined {
  const hits = ALL_ITEMS.filter((i) => matches(i, pathname));
  return hits.sort((a, b) => b.href.length - a.href.length)[0];
}
