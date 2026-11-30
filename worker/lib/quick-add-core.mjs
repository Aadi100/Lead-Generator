import crypto from 'node:crypto';
import { createScorer } from './scoring.mjs';

export const MAX_ITEMS = 80;
const MAX_TEXT = 1500;
const CAPTURE_FLAG = 'Captured by hand: not checked automatically';

// Freelance sites: leads captured here are named after the site.
const FREELANCE_SITES = [['fiverr.com', 'Fiverr'], ['upwork.com', 'Upwork']];

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const hostOf = (v) => String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
const brandFor = (host, list) => (list.find(([d]) => host === d || host.endsWith('.' + d)) || [])[1] || null;
const isHttp = (u) => /^https?:\/\/\S{4,480}$/i.test(String(u || '').trim());

export function stableUrl(text) {
  const norm = String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return `manual-${crypto.createHash('sha1').update(norm).digest('hex').slice(0, 16)}`;
}

// Works out where the item came from and what to call it. Pure.
export function describeItem(item, { sourceLabel } = {}) {
  const text = String(item?.text || '').trim().slice(0, MAX_TEXT);
  const host = hostOf(item?.site) || (isHttp(item?.url) ? hostOf(item.url) : '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const title = clip(item?.title || lines[0] || '', 140);
  const author = clip(item?.author || '', 80) || null;
  const body = [text, item?.page_title && `Page: ${clip(item.page_title, 200)}`, item?.price_text && `Price: ${clip(item.price_text, 60)}`].filter(Boolean).join('\n');
  const freelanceBrand = brandFor(host, FREELANCE_SITES);
  const source = freelanceBrand || clip(sourceLabel, 60) || host || 'Manual';
  const channel = clip(item?.channel_label, 80);
  const sourceDetail = freelanceBrand ? 'Captured from page' : channel || 'Captured by hand';
  const url = isHttp(item?.url) ? String(item.url).trim() : stableUrl(text);
  return { text, title, body, author, authorInfo: null, source, sourceDetail, contact: null, url };
}

function requestLead(d, ctx, forced) {
  const S = ctx.scorer;
  if (!forced) {
    if (S.isSeller(d.title, d.body)) return { reason: 'This looks like someone advertising their own services, not someone asking for work.' };
    if (!S.hasBuyerIntent(d.title, d.body)) return { reason: 'This does not read like someone asking for a website, app, design or automation.' };
  }
  const cls = S.classify(d.title, d.body);
  if (!cls.category && !forced) return { reason: 'This is not about websites, apps, design or automation, and none of your Targeting keywords match.' };
  const lead = S.buildLead({
    title: d.title, body: d.body, url: d.url, source: d.source, sourceDetail: d.sourceDetail, author: d.author, authorInfo: d.authorInfo,
    contacts: d.contact ? [d.contact] : [], postedAt: ctx.nowIso, ctx: {},
  });
  const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v || []);
  lead.flags = [...parse(lead.flags), CAPTURE_FLAG];
  lead.categories = parse(lead.categories);
  lead.tags = parse(lead.tags);
  if (!lead.category) { lead.category = 'Other'; lead.categories = ['Other']; }
  lead.lead_kind = 'request';
  lead.alerted_at = ctx.nowIso;
  return { lead, meta: { kind: 'request', trust: lead.trust_score } };
}

// Pure: one captured item -> {lead, meta} or {skip: reason}.
// With forceKind 'request' the item is added without the "does this read like a request" checks.
export function processItem(item, ctx) {
  const d = describeItem(item, ctx);
  if (d.text.length < 8) return { skip: 'The text is too short to read.' };
  const req = requestLead(d, ctx, ctx.forceKind === 'request');
  if (req.lead) return req;
  return { skip: req.reason };
}

// deps: { existingUrls(urls) -> Set, insert(rows) -> count }. No network, no logging of item text.
export async function runQuickAdd(payload, { targeting = {}, existingUrls, insert, now = () => new Date() }) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  if (!items.length) throw new Error('Nothing to add. Paste some text first.');
  if (items.length > MAX_ITEMS) throw new Error(`Send at most ${MAX_ITEMS} items at a time.`);
  const forceKind = payload?.force_kind === 'request' || payload?.force_kind === 'service' ? 'request' : null;
  const ctx = { scorer: createScorer(targeting), sourceLabel: payload?.source_label, forceKind, nowIso: now().toISOString() };

  const out = new Array(items.length);
  const candidates = [];
  const seen = new Set();
  items.forEach((raw, index) => {
    try {
      const r = processItem(raw || {}, ctx);
      if (r.skip) { out[index] = { index, outcome: 'skipped', reason: r.skip }; return; }
      const info = { title: clip(r.lead.title, 100), ...r.meta };
      if (seen.has(r.lead.url)) { out[index] = { index, outcome: 'duplicate', reason: 'The same item appears twice in this batch.', ...info }; return; }
      seen.add(r.lead.url);
      candidates.push({ index, lead: r.lead, info });
    } catch {
      out[index] = { index, outcome: 'skipped', reason: 'I could not read this item.' };
    }
  });

  const existing = candidates.length ? await existingUrls(candidates.map((c) => c.lead.url)) : new Set();
  const fresh = [];
  for (const c of candidates) {
    if (existing.has(c.lead.url)) out[c.index] = { index: c.index, outcome: 'duplicate', reason: 'You already have this lead.', ...c.info };
    else { out[c.index] = { index: c.index, outcome: 'inserted', ...c.info }; fresh.push(c); }
  }
  const inserted = fresh.length ? await insert(fresh.map((c) => c.lead)) : 0;
  const lost = fresh.length - inserted;
  const dupes = out.filter((o) => o.outcome === 'duplicate').length + Math.max(0, lost);
  return { ok: true, inserted, duplicates: dupes, skipped: out.filter((o) => o.outcome === 'skipped').length, items: out };
}
