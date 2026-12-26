#!/usr/bin/env tsx
/**
 * Post-build: static HTML for crawlers and link previews. Run after `vite build`.
 *
 *   npm run build   (vite build && tsx scripts/prerender.ts)
 *
 * GitHub Pages has no rewrites, so without this every deep link was served by
 * 404.html (HTTP 404) and nothing past the home page could be indexed. Writes:
 *
 *   dist/cards/<slug>/index.html  one per published card: title, description,
 *                                 canonical, Open Graph, JSON-LD and the key
 *                                 facts as plain HTML inside #root
 *   dist/index.html               adds a canonical and a plain list of card links
 *   dist/sitemap.xml, dist/robots.txt
 *
 * Each page loads the same JS bundle; React's createRoot replaces the static
 * #root content once it mounts, so the SPA takes over from there.
 */

import fs from 'node:fs';
import path from 'node:path';
import { CREDIT_CARDS } from '../src/data/creditCards';
import { scoreCard } from '../src/lib/cardScore';
import { annualFeeWaiverText, formatFee } from '../src/lib/fees';
import { formatRatePct, headlineRate, ratedBenefits } from '../src/lib/rewardValue';
import { cardPageTitle, cardPath } from '../src/lib/slug';
import type { CreditCard } from '../src/types/creditcard';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE_URL: string = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).homepage.replace(/\/?$/, '/');

const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const cardUrl = (card: CreditCard) => SITE_URL + cardPath(card).slice(1);

/** Replace `content` of a meta tag; throws if the template lost it, so a changed index.html fails the build. */
function setMeta(html: string, attr: 'name' | 'property', key: string, value: string): string {
    const re = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`);
    if (!re.test(html)) throw new Error(`prerender: <meta ${attr}="${key}"> not found in dist/index.html`);
    return html.replace(re, (_, a, b) => a + esc(value) + b);
}

function render(template: string, page: { title: string; description: string; url: string; head?: string; body: string }): string {
    let html = template.replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`);
    html = setMeta(html, 'name', 'description', page.description);
    html = setMeta(html, 'property', 'og:title', page.title);
    html = setMeta(html, 'property', 'og:description', page.description);
    html = setMeta(html, 'property', 'og:url', page.url);
    html = html.replace('</head>', `    <link rel="canonical" href="${esc(page.url)}" />\n${page.head ?? ''}  </head>`);
    if (!html.includes('<div id="root"></div>')) throw new Error('prerender: empty <div id="root"></div> not found');
    return html.replace('<div id="root"></div>', `<div id="root">${page.body}</div>`);
}

function describe(card: CreditCard): string {
    const best = headlineRate(card);
    const lounges = (card.lounge?.domestic?.quantity ?? 0) + (card.lounge?.international?.quantity ?? 0);
    return [
        `${card.name} by ${card.bankName}: annual fee ${formatFee(card.feesAndCharges.annual, 'nil')}`,
        best ? `rewards up to ${formatRatePct(best.ratePct)} on ${best.benefit.category === 'General' ? 'everyday spend' : best.benefit.category}` : null,
        lounges ? `${lounges} lounge visits a year` : null,
        `forex markup ${formatFee(card.feesAndCharges.forex, 'nil')}`,
    ].filter(Boolean).join(', ') + `. CardAssist score ${scoreCard(card).total}/100.`;
}

function cardBody(card: CreditCard): string {
    const score = scoreCard(card);
    const fees = card.feesAndCharges;
    const waiver = annualFeeWaiverText(fees);
    const li = (label: string, value: string) => `<li><strong>${esc(label)}:</strong> ${esc(value)}</li>`;
    const rates = ratedBenefits(card);
    const lounge = card.lounge;
    return `
<main>
  <p><a href="${SITE_URL}">All credit cards</a></p>
  <h1>${esc(card.name)}</h1>
  <p>${esc(card.bankName)} · ${esc(card.cardType)} card</p>
  ${card.description ? `<p>${esc(card.description)}</p>` : ''}
  <h2>CardAssist score: ${score.total}/100</h2>
  <ul>${score.parts.map((p) => li(p.label, `${p.points}/${p.max} — ${p.detail}`)).join('')}</ul>
  <h2>Fees and charges</h2>
  <ul>
    ${li('Joining fee', formatFee(fees.joining, 'Free'))}
    ${li('Annual fee', formatFee(fees.annual, 'Lifetime free') + (waiver ? ` (${waiver})` : ''))}
    ${li('Forex markup', formatFee(fees.forex, 'Zero markup'))}
    ${li('Cash withdrawal', formatFee(fees.cashWithdrawal, 'Nil'))}
  </ul>
  ${rates.length ? `<h2>Reward rates</h2>
  <ul>${rates.map((r) => li(r.benefit.category, formatRatePct(r.ratePct) + (r.benefit.description ? ` — ${r.benefit.description}` : ''))).join('')}</ul>` : ''}
  ${lounge?.domestic || lounge?.international ? `<h2>Lounge access</h2>
  <ul>
    ${lounge.domestic ? li('Domestic', `${lounge.domestic.quantity} visits a year`) : ''}
    ${lounge.international ? li('International', `${lounge.international.quantity} visits a year`) : ''}
  </ul>` : ''}
  ${card.perks?.length ? `<h2>Features</h2>
  <ul>${card.perks.map((p) => `<li>${esc(p.title)}</li>`).join('')}</ul>` : ''}
  <p><a href="${esc(card.link)}" rel="noopener nofollow">Apply on the ${esc(card.bankName)} website</a></p>
  ${card.updatedAt ? `<p>Last updated ${esc(card.updatedAt)}. Confirm terms on the bank's site.</p>` : ''}
</main>`;
}

function jsonLd(card: CreditCard): string {
    const data = {
        '@context': 'https://schema.org',
        '@type': 'FinancialProduct',
        category: 'Credit card',
        name: card.name,
        description: describe(card),
        url: cardUrl(card),
        provider: { '@type': 'BankOrCreditUnion', name: card.bankName },
        feesAndCommissionsSpecification: `Joining fee ${formatFee(card.feesAndCharges.joining, 'free')}; annual fee ${formatFee(card.feesAndCharges.annual, 'free')}; forex markup ${formatFee(card.feesAndCharges.forex, 'nil')}.`,
        offers: { '@type': 'Offer', url: card.link },
    };
    // `<` escaped so a value can never close the script tag.
    return `    <script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n`;
}

const templatePath = path.join(DIST, 'index.html');
if (!fs.existsSync(templatePath)) throw new Error('prerender: dist/index.html missing — run `vite build` first');
const template = fs.readFileSync(templatePath, 'utf8');

for (const card of CREDIT_CARDS) {
    const out = path.join(DIST, cardPath(card), 'index.html');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, render(template, {
        title: cardPageTitle(card),
        description: describe(card),
        url: cardUrl(card),
        head: jsonLd(card),
        body: cardBody(card),
    }));
}

// Home: same meta, plus a crawlable list of every card page.
const homeBody = `
<main>
  <h1>Compare ${CREDIT_CARDS.length} Indian credit cards</h1>
  <ul>${CREDIT_CARDS.map((c) => `<li><a href="${cardUrl(c)}">${esc(c.name)}</a> — ${esc(c.bankName)}</li>`).join('')}</ul>
</main>`;
fs.writeFileSync(templatePath, template
    .replace('</head>', `    <link rel="canonical" href="${SITE_URL}" />\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${homeBody}</div>`));

const isoDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);
const urlEntry = (loc: string, lastmod: string | null) =>
    `  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[urlEntry(SITE_URL, null), ...CREDIT_CARDS.map((c) => urlEntry(cardUrl(c), isoDate(c.updatedAt)))].join('\n')}
</urlset>
`);

// ponytail: robots.txt only counts at the domain root; on a project page
// (user.github.io/card-assist/) crawlers ignore this copy. It starts working
// once the site moves to its own domain. The sitemap can be submitted directly.
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);

console.log(`prerender: ${CREDIT_CARDS.length} card pages, sitemap.xml, robots.txt → dist/`);
