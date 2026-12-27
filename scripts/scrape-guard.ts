#!/usr/bin/env tsx
/**
 * Compares the card JSON in the working tree with HEAD and reports cards that were
 * removed or lost data (see src/lib/scrapeGuard.ts). Always exits 0: the workflow
 * still opens the PR, as a draft, so a person can look.
 *
 *   npx tsx scripts/scrape-guard.ts
 *
 * Writes `suspicious` and `report` to $GITHUB_OUTPUT when it is set.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { CARDS_DIR } from './scrape-config.js';
import { compareCards, formatGuardReport } from '../src/lib/scrapeGuard';

// Absolute path, not a PATH lookup. /usr/bin/git exists on the Ubuntu runners and on macOS.
const git = (...args: string[]) => execFileSync('/usr/bin/git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

const files = git('diff', '--name-only', 'HEAD', '--', CARDS_DIR).split('\n').filter(Boolean);
const pairs = files.map((file) => {
    let before = [];
    try {
        before = JSON.parse(git('show', `HEAD:${file}`));
    } catch {
        // new file: nothing to lose
    }
    const after = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    return { before, after };
});

const result = compareCards(pairs);
const report = `Files changed: ${files.length}\n${formatGuardReport(result)}`;
console.log(report);
console.log(result.suspicious ? 'Suspicious: the PR will be a draft.' : 'Looks fine.');

if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `suspicious=${result.suspicious}\nreport<<EOF\n${report}\nEOF\n`);
}
