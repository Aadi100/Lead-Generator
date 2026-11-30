const WHO = '("web developer" OR "website designer" OR "app developer" OR "graphic designer" OR "logo designer" OR "UI/UX designer" OR "shopify developer" OR "wordpress developer")';
const ASK = '("looking for" OR "need a" OR "hiring a" OR "looking to hire")';
const SITES = ['linkedin.com/posts', 'x.com', 'facebook.com/groups', 'reddit.com/r', 'indiehackers.com', 'quora.com'];
const SRC = [[/linkedin\.com/, 'LinkedIn'], [/(^|\.)(x|twitter)\.com/, 'X'], [/facebook\.com/, 'Facebook'], [/reddit\.com/, 'Reddit'], [/instagram\.com/, 'Instagram'], [/quora\.com/, 'Quora'], [/indiehackers\.com/, 'Indie Hackers']];

export function serviceQueries() {
  return SITES.map((s) => ({ kind: 'service', q: `site:${s} ${ASK} ${WHO}` }));
}

export const sourceOf = (link) => {
  const host = (link.match(/^https?:\/\/([^/]+)/) || [])[1] || '';
  return (SRC.find(([re]) => re.test(host)) || [null, 'Web'])[1];
};

// results: [{kind, q, organic:[{title, link, snippet}]}]
export function leadsFromSerper(results, { scorer, seen = new Set() }) {
  const out = [];
  for (const r of results) {
    for (const o of r.organic || []) {
      if (!o.link || seen.has(o.link)) continue;
      const title = String(o.title || '').trim();
      const body = String(o.snippet || '').trim();
      const base = {
        title, body, url: o.link, source: sourceOf(o.link), sourceDetail: 'found via Google', author: null,
        authorInfo: 'Public post found through Google search', ctx: { snippetOnly: true, bonus: -4 },
      };
      if (scorer.isSeller(title, body) || !scorer.hasBuyerIntent(title, body)) continue;
      const lead = scorer.buildLead(base);
      if (!lead.category) continue;
      seen.add(o.link);
      out.push(lead);
    }
  }
  return { leads: out };
}
