# GitHub Actions and repo settings for card-assist

Research date: 2026-12-27. Facts below come from read-only `gh api` calls against `rajat19/card-assist` and the workflows in the `seo` worktree. Nothing here has been applied.

## Bottom line: do these 5 now

| # | Do this | Why, for this repo | Effort |
|---|---------|--------------------|--------|
| 1 | **Unblock the weekly scrape and get told when it fails.** Turn on "Allow GitHub Actions to create pull requests", give `create-pull-request` a token that triggers CI, and add `timeout-minutes`, `concurrency` and an auto-opened issue on failure. Add a weekly watchdog that opens an issue if no scrape succeeded in 10 days. | `can_approve_pull_request_reviews` is `false`, so `peter-evans/create-pull-request` fails at the last step, after the Gemini quota is spent. `Update Card Data` has **no runs in the retained history** (45 runs total, none from it), so nothing alerts when the cron doesn't run or fails. PRs opened with `GITHUB_TOKEN` also don't trigger `pull_request` workflows, so a scrape PR would never get CI and couldn't satisfy required checks (#4). | S |
| 2 | **Add `.github/dependabot.yml` with groups.** All security updates go into one grouped PR; minor and patch version updates are grouped too. Add the `github-actions` ecosystem. | There is no `dependabot.yml`, so Dependabot opens one security PR per package. That is 17 open PRs for 30 open alerts, and some of those Dependabot runs already fail (picomatch, minimatch, postcss-selector-parser). | S |
| 3 | **Fix `deploy.yml`:** give each ref its own concurrency group, move `pages: write`/`id-token: write` onto the deploy job, and pin actions to SHAs. Then turn on the repo's "require SHA pinning" policy. | `concurrency: group: pages, cancel-in-progress: true` is shared by PR runs and main pushes, so **a PR push can cancel a production deploy**. The run list shows PR runs cancelling each other within the same second. PR jobs also get Pages write and OIDC tokens they never use. Actions are on `@v4` while the current releases are v5 to v7. | S |
| 4 | **Ruleset on `main`:** block deletion and force-push, require linear history, require a PR plus the CI checks (0 approvals, admin can bypass via PR). | `main` has no protection and no rulesets (`Branch not protected`, `[]`). One accidental `git push --force` could rewrite the data history. Do this after `ci.yml` lands, so the required check names are final. | S |
| 5 | **Scrape diff guard:** after the scrape, compare the card JSON with `HEAD`. If cards vanished or fields were blanked, open the PR as a draft with a `needs-review` label and the report in the body. | Card data is the product. `validate:cards` catches schema and unit errors but not "Gemini returned a thinner page and 40 cards lost their fees". A null fee here means "not published", and it shows as "free" if missed in review. The guard script is below and was tested on a synthetic repo. | S–M |

Next tier, also cheap: Dependency Review on PRs, a post-deploy smoke test, actionlint, a freshness and dead-bank-link check, and resolving secret-scanning alert #1.

## What's there today

| Area | State | Source |
|------|-------|--------|
| Visibility | Public, so everything below is free | `gh repo view` |
| Branch protection / rulesets on `main` | **None** | `branches/main/protection` → 404, `rulesets` → `[]` |
| Secret scanning + push protection | Both **on**. Non-provider patterns and validity checks are off | `security_and_analysis` |
| Secret alert #1 | Open. Google API key (Firebase web key) at `src/lib/firebase.ts:6`, `scripts/seed-cards.ts:7` and a built bundle. `publicly_leaked: true` | `secret-scanning/alerts/1` |
| Dependabot | Security updates on, **no `dependabot.yml`**. 30 open alerts (4 critical, 12 high), 17 open PRs | `dependabot/alerts`, `gh pr list` |
| Alert mix | Most runtime highs are `websocket-driver` and `protobufjs`, which come in through `firebase`. `vite`, `cross-spawn`, `semver` and `minimatch` are dev-only and never ship in the static bundle | `dependabot/alerts` |
| CodeQL | **Default setup already on** (dynamic workflow), runs on PRs and main | `actions/workflows` |
| SonarCloud | GitHub App, runs on PRs | PR #7 checks |
| Actions policy | All actions allowed, `sha_pinning_required: false`, default token **read-only** (good), Actions **can't create PRs** | `actions/permissions{,/workflow}` |
| Merge settings | Merge, squash and rebase all allowed. `delete_branch_on_merge: false`, `allow_auto_merge: false` | `gh repo view` |
| Pages | `build_type: workflow`. The `github-pages` environment has a custom branch policy | `pages`, `environments` |
| Card freshness | 399 cards, 290 published. **35 published cards (12%) are past the 120-day stale line**, 17 of them last updated 2025-09. `validate:cards` only warns | local count on `src/data/cards` |

## Ranked table

Effort: S under 1 hour, M a few hours, L a day or more. Cost is for this public repo. All the GitHub features listed are free for public repos.

| Rank | Item | Problem it solves here | Effort | Cost | Downside |
|-----:|------|------------------------|:------:|------|----------|
| 1 | Allow Actions to create PRs, PR token, timeout, concurrency, failure issue, watchdog | The scrape can't open its PR, nobody hears when it fails, and its PRs get no CI | S | Free | A PAT expires and is tied to one user; a GitHub App avoids that but takes longer to set up |
| 2 | `dependabot.yml` with groups, cooldown, `github-actions` ecosystem | 17-PR flood, one PR per transitive package; actions never updated | S | Free | A grouped PR fails as a unit, so one bad bump blocks the group (split it with `@dependabot ignore`) |
| 3 | `deploy.yml` concurrency + per-job permissions | A PR can cancel a prod deploy; PR jobs hold Pages write/OIDC | S | Free | None. Overlaps the `ci.yml` session's edit, so hand it over |
| 4 | Pin actions to SHAs + `sha_pinning_required` policy | A retagged third-party action (`peter-evans/*`, the tj-actions incident class) runs with `contents: write` | S | Free | SHAs are unreadable, so keep `# vX.Y.Z` comments; Dependabot updates both. The policy rejects any unpinned `uses:`, so check that CodeQL default setup still runs after you turn it on |
| 5 | Ruleset on `main` | Force-push/delete risk; no gate that CI passed before merge | S | Free | Solo dev: needs 0 required approvals and admin bypass, or you lock yourself out. A required check that never reports (see #1) blocks merges |
| 6 | Scrape diff guard | A thinner scrape silently blanks fees/benefits | S–M | Free | Thresholds are guesses (removed > 0, > 5 cards shrunk 30%, > 3% net drop); tune after a few runs |
| 7 | Dependency Review action | Blocks a PR that adds a dependency with a known high/critical vuln, before the alert exists | S | Free (public) | Fails Dependabot's own PRs if the fix version still has another advisory; use `fail-on-scopes: runtime` |
| 8 | Post-deploy smoke test | Confirms the live site and a few `/cards/<slug>/` pages return 200 with the right `<title>` and the sitemap has ≥ 250 URLs. Catches a wrong `base`, an empty artifact or a broken prerender | S | Free | Pages' CDN can lag a minute, so retry. Doesn't catch JS runtime errors |
| 9 | actionlint | Catches broken `${{ }}` expressions, bad `needs:` and shellcheck issues in `run:` before they hit a weekly cron you can't easily test | S | Free | Shellcheck nits on existing scripts the first time |
| 10 | Freshness check + dead bank-link check (weekly, opens an issue) | 35 published cards are already stale. Bank `link` URLs rot, and `link` is what the scraper reads | S–M | Free | Banks block bots (403/429), so accept those codes or the issue is noise |
| 11 | Resolve secret alert #1 | Alert open since 2025-09. Firebase web keys are public by design, so the real fix is to restrict the key in Google Cloud | S | Free | None. Moving it to an env var doesn't help, because Vite inlines it into the bundle anyway |
| 12 | Playwright browser cache + retry `npm ci`/browser install | Weekly job downloads Chromium (~150 MB) and a transient CDN failure kills the whole run | S | Free (10 GB cache) | Still runs `install-deps` (apt) on a cache hit, so the saving is modest |
| 13 | OpenSSF Scorecard | A scored checklist in the Security tab; mostly re-checks items 2–5 | S | Free (public only) | Some checks (Code-Review, Fuzzing, CII badge) stay low for a solo repo no matter what. Value is the badge and regression alerts |
| 14 | `delete_branch_on_merge` + allow auto-merge (Dependabot minor/patch dev groups only) | Stale branches; Dependabot PR babysitting | S | Free | Auto-merge to `main` = auto-deploy to prod; only safe once #5 required checks exist |
| 15 | Lighthouse CI budgets | Regressions in bundle size/LCP (the notes say the card JSON is about 800 kB and must stay lazy) | M | Free | Scores are noisy on shared runners; start as warn-only with `assertions` on size budgets, not scores |
| 16 | PR preview deploys | See the rendered PR before merge | M | Free on Cloudflare Pages | Needs a second host and `base` override; see notes |
| 17 | PR title lint (`feat:`/`fix:`/`chore:`) | Keeps squash titles consistent; only matters if you adopt release-please | S | Free | Bot titles fail: Dependabot "Bump x" (fixed by `commit-message.prefix` in #2) and the scrape's "🔄 Card data update" (needs `chore: …`) |
| 18 | `CODEOWNERS` | Auto-requests you on PRs touching `.github/` or `scripts/` | S | Free | Solo repo: no reviewer to enforce, so near-zero value until there's a second maintainer |
| 19 | `npm audit` gating | Dependency Review (#7) already covers PRs; Dependabot covers the rest | S | Free | Would fail today on 30 alerts, most dev-only and never shipped. If used, `--omit=dev --audit-level=high` on a schedule, not on PRs |
| 20 | release-please / changelog | Tags + CHANGELOG | M | Free | A continuously deployed site with `version: 0.0.2` gets little from releases; adds a standing release PR |
| 21 | Stale issue/PR bot | Few issues exist; Dependabot closes its own superseded PRs | S | Free | Closes things you meant to come back to |
| — | CodeQL vs SonarCloud | **Keep both, add nothing.** CodeQL default setup is already on (security SAST, free). Sonar covers quality, duplication and coverage, and will use the lcov from the `ci.yml` session. Don't add an advanced CodeQL workflow, it conflicts with default setup | — | Free | — |
| — | harden-runner, Renovate, Snyk | Skip. Each adds another service for what items 2, 4 and 7 already cover | — | — | — |

## Snippets for the top items

Action SHAs below were resolved on 2026-12-27 from each action's latest release tag. They are newer majors than the workflows use today (`checkout@v4` → v7.0.1, `setup-node@v4` → v7.2.0, `create-pull-request@v7` → v8.1.4, …), so check the release notes for majors you jump.

| Action | Tag | SHA |
|--------|-----|-----|
| actions/checkout | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | v7.2.0 | `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce` |
| actions/cache | v6.1.0 | `55cc8345863c7cc4c66a329aec7e433d2d1c52a9` |
| actions/upload-artifact | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| actions/upload-pages-artifact | v5.0.1 | `184611a949513b20f61dfa428290541c8711cfdf` |
| actions/deploy-pages | v5.0.1 | `368f82528645a54fb793d4d04e342629a3f51346` |
| actions/configure-pages | v6.0.0 | `45bfe0192ca1faeb007ade9deae92b16b8254a0d` |
| actions/dependency-review-action | v5.0.1 | `bbc44d14a204704ccc493733616cd1e93a0321ec` |
| peter-evans/create-pull-request | v8.1.4 | `197560e40247a4a511e4a792e6dbcfbcabd37b03` |
| ossf/scorecard-action | v2.6.0 | `23f22cd43608bae7a1f1fa2603d7314dee9538a5` |
| github/codeql-action | v4.39.7 | `536ab0cf61cdc964bbc218ac93b5274e7c297b2c` |
| lycheeverse/lychee-action | v2.9.0 | `e7477775783ea5526144ba13e8db5eec57747ce8` |
| treosh/lighthouse-ci-action | 13.9.0 | `f7fbad214a576787230bb9581f4137bc3cbef008` |
| amannn/action-semantic-pull-request | v6.1.4 | `66e72920af32222769c386d81f89656ebcb6d6d5` |
| rhysd/actionlint | v1.7.12 | `914e7df21a07ef503a81201c76d2b11c789d3fca` |

To pin what's already in the workflows in one go, run `pinact run` ([suzuki-shunsuke/pinact](https://github.com/suzuki-shunsuke/pinact)) locally. It rewrites every `uses:` to `sha # tag`.

### 1. Repo settings (one-off `gh` commands)

```bash
# Let workflows open PRs (create-pull-request needs this). Token stays read-only by default.
gh api -X PUT repos/rajat19/card-assist/actions/permissions/workflow \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=true
```

```bash
# Tidy merged branches; allow auto-merge (opt-in per PR, nothing merges on its own).
gh api -X PATCH repos/rajat19/card-assist -F delete_branch_on_merge=true -F allow_auto_merge=true
```

```bash
# After every `uses:` is pinned: reject unpinned actions from now on.
gh api -X PUT repos/rajat19/card-assist/actions/permissions \
  -F enabled=true -f allowed_actions=all -F sha_pinning_required=true
```

Ruleset on `main`. Run it once `ci.yml` exists, and replace `check` with its job names. `actor_id: 5` is the Repository admin role. `bypass_mode: pull_request` lets you merge your own PR when a check is stuck, but not push directly.

```bash
gh api -X POST repos/rajat19/card-assist/rulesets --input - <<'JSON'
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" }],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [{ "context": "check" }] } }
  ]
}
JSON
```

Linear history means merge commits are refused, so merge with squash or rebase. You may also want to untick "Allow merge commits".

Secret alert #1: in Google Cloud Console → APIs & Services → Credentials, restrict that key to HTTP referrer `rajat19.github.io/*` and to the Firebase APIs `src/services/ai.ts` actually calls. Then close the alert as "won't fix" with a note that it's a restricted public web key. If Firebase is no longer needed, removing it also clears most of the runtime Dependabot alerts (`websocket-driver`, `protobufjs`). That's out of scope here.

### 2. `.github/dependabot.yml`

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
      day: monday
      time: "03:00"
      timezone: Asia/Kolkata
    open-pull-requests-limit: 5
    # Skip releases younger than a week; hijacked versions are usually pulled within days.
    # Applies to version updates only, security fixes still arrive at once.
    cooldown:
      default-days: 7
    commit-message:
      prefix: chore
      include: scope          # → "chore(deps): …" / "chore(deps-dev): …", passes PR title lint
    groups:
      security:               # every security fix in one PR instead of 17
        applies-to: security-updates
        patterns: ["*"]
      dev:
        dependency-type: development
        update-types: [minor, patch]
      prod:
        dependency-type: production
        update-types: [minor, patch]
    # Majors (zod 4, react-router 7, react 19) stay one PR each: they are migrations.
    # No global `ignore` for majors: the zod 3→4 PR is a *security* fix (high alert).

  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: monthly
    commit-message:
      prefix: chore
      include: scope
    groups:
      actions:
        patterns: ["*"]
```

After merging it, close the existing per-package Dependabot PRs. Dependabot reopens them as grouped PRs on its next run, and you can trigger that from Insights → Dependency graph → Dependabot → "Check for updates".

### 3. `deploy.yml` changes (plus the smoke test)

Only the changed parts are shown. The `ci.yml` session is moving `check` out of this file, so apply these to whatever remains.

```yaml
permissions:
  contents: read            # workflow default; Pages perms move to the deploy job

concurrency:
  # One group per ref: PR runs cancel older runs of the same PR, never a main deploy.
  group: pages-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with: { node-version: 20, cache: npm }
      - run: npm ci --ignore-scripts
      - run: npm run build
      - if: github.event_name != 'pull_request'
        uses: actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d # v6.0.0
      - if: github.event_name != 'pull_request'
        uses: actions/upload-pages-artifact@184611a949513b20f61dfa428290541c8711cfdf # v5.0.1
        with: { path: dist }

  deploy:
    needs: build
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1

  smoke:
    needs: deploy
    runs-on: ubuntu-latest
    timeout-minutes: 5
    env:
      SITE: https://rajat19.github.io/card-assist/
    steps:
      - name: Site, sitemap and three card pages answer with the right title
        run: |
          set -euo pipefail
          get() { curl -fsSL --retry 5 --retry-delay 10 --retry-all-errors "$1"; }
          get "$SITE" | grep -q 'Indian credit cards</h1>' || { echo "home not prerendered"; exit 1; }
          urls=$(get "${SITE}sitemap.xml" | grep -o '<loc>[^<]*/cards/[^<]*</loc>' | sed 's/<[^>]*>//g')
          n=$(echo "$urls" | wc -l)
          echo "sitemap card URLs: $n"
          [ "$n" -ge 250 ] || { echo "sitemap shrank to $n card pages"; exit 1; }
          for u in $(echo "$urls" | sed -n '1p;150p;$p'); do
            title=$(get "$u" | grep -o '<title>[^<]*</title>')
            echo "$u → $title"
            echo "$title" | grep -q 'fees, rewards and lounge access | CardAssist' || exit 1
          done
```

The `250` floor and the title suffix come from `scripts/prerender.ts` (290 published cards today) and `cardPageTitle()` in `src/lib/slug.ts`. If either changes, update the snippet.

### 4. `update-cards.yml` hardening

Changed and new parts only. Keep the existing scrape, normalise and validate steps as they are.

```yaml
concurrency:
  group: update-cards       # a manual dispatch never races the cron on auto/update-cards
  cancel-in-progress: false

jobs:
  scrape:
    runs-on: ubuntu-latest
    timeout-minutes: 120     # default is 360; a hung Playwright page shouldn't burn 6 h
    permissions:
      contents: write
      pull-requests: write
      issues: write          # for the failure issue
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with: { node-version: 20, cache: npm }

      - name: Install dependencies (retry transient registry errors)
        run: for i in 1 2 3; do npm ci --ignore-scripts && break; [ $i = 3 ] && exit 1; sleep 20; done

      - name: Playwright version
        id: pw
        run: echo "version=$(node -p "require('playwright/package.json').version")" >> "$GITHUB_OUTPUT"
      - name: Cache Playwright browsers
        id: pw-cache
        uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0
        with:
          path: ~/.cache/ms-playwright
          key: playwright-${{ runner.os }}-${{ steps.pw.outputs.version }}
      - name: Install Chromium
        if: steps.pw-cache.outputs.cache-hit != 'true'
        run: for i in 1 2 3; do npx playwright install chromium --with-deps && break; [ $i = 3 ] && exit 1; sleep 20; done
      - name: Install Chromium system deps (cache hit)
        if: steps.pw-cache.outputs.cache-hit == 'true'
        run: npx playwright install-deps chromium

      # … existing Import open data / Discover / Run scraper / Normalise / Validate steps …

      - name: Guard against destructive scrape
        id: guard
        run: node scripts/scrape-guard.mjs

      - name: Create Pull Request
        uses: peter-evans/create-pull-request@197560e40247a4a511e4a792e6dbcfbcabd37b03 # v8.1.4
        with:
          # A fine-grained PAT (this repo only: Contents RW, Pull requests RW) so the PR
          # triggers ci.yml. PRs opened with GITHUB_TOKEN run no pull_request workflows.
          token: ${{ secrets.SCRAPE_PR_TOKEN }}
          title: "chore: update card data — ${{ inputs.bank_filter || 'all banks' }}"
          draft: ${{ steps.guard.outputs.suspicious == 'true' || steps.validate.outcome != 'success' }}
          labels: |
            data-update
            ${{ steps.guard.outputs.suspicious == 'true' && 'needs-review' || '' }}
          # Add to the existing body:
          #   ### Scrape guard
          #   ${{ steps.guard.outputs.report }}
          # … rest as today (commit-message, branch, delete-branch) …

      - name: Open an issue on failure
        if: failure()
        env:
          GH_TOKEN: ${{ github.token }}
          RUN: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
        run: |
          n=$(gh issue list --label pipeline-failure --state open --json number --jq '.[0].number // empty')
          if [ -n "$n" ]; then gh issue comment "$n" --body "Failed again: $RUN"
          else gh issue create --label pipeline-failure --title "Weekly card scrape failed" --body "Run: $RUN"; fi
```

Create the `pipeline-failure` and `needs-review` labels once, because `gh issue create --label` fails on a missing label:

```bash
gh label create pipeline-failure -R rajat19/card-assist -c B60205; gh label create needs-review -R rajat19/card-assist -c FBCA04
```

`scripts/scrape-guard.mjs` was tested on a synthetic repo: no change → `suspicious=false`; one card removed plus one card's benefits emptied → `suspicious=true`; a single fee change → `false`. It was also run read-only against the real data (no diff → clean).

```js
// Flags a scrape that deletes cards or blanks out data. Run after the scrape, before
// opening the PR: compares the working tree with HEAD for src/data/cards/*.json.
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const MAX_SHRUNK_CARDS = 5;   // cards that lose >30% of their filled fields
const MAX_TOTAL_DROP = 0.03;  // overall filled fields lost, as a fraction

const filled = (v) => {
    if (v == null || v === '') return 0;
    if (typeof v !== 'object') return 1;
    return Object.values(v).reduce((n, x) => n + filled(x), 0);
};
const sh = (c) => execSync(c, { encoding: 'utf8', maxBuffer: 1 << 28 });
const files = sh('git diff --name-only HEAD -- src/data/cards').split('\n').filter(Boolean);

let removed = [], shrunk = [], before = 0, after = 0;
for (const f of files) {
    let old = [];
    try { old = JSON.parse(sh(`git show HEAD:${f}`)); } catch { /* new file */ }
    const cur = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
    const now = new Map(cur.map((c) => [c.name, c]));
    for (const c of old) {
        const n = now.get(c.name);
        const b = filled(c);
        before += b;
        if (!n) { removed.push(c.name); continue; }
        const a = filled(n);
        after += a;
        if (a < b * 0.7) shrunk.push(`${c.name} (${b}→${a})`);
    }
    for (const c of cur) if (!old.some((o) => o.name === c.name)) after += filled(c);
}
const drop = before ? (before - after) / before : 0;
const bad = removed.length > 0 || shrunk.length > MAX_SHRUNK_CARDS || drop > MAX_TOTAL_DROP;
const report = [
    `Files changed: ${files.length}`,
    `Cards removed: ${removed.length}${removed.length ? ' — ' + removed.slice(0, 10).join(', ') : ''}`,
    `Cards that lost >30% of filled fields: ${shrunk.length}${shrunk.length ? ' — ' + shrunk.slice(0, 10).join(', ') : ''}`,
    `Net filled fields: ${before} → ${after} (${(-drop * 100).toFixed(1)}%)`,
].join('\n');
console.log(report);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `suspicious=${bad}\nreport<<EOF\n${report}\nEOF\n`);
// Exit 0 on purpose: the workflow still opens the PR (as a draft) so a human can look.
```

Cards are matched by `name`, which is the same key `cardSlug` uses. A renamed card therefore shows up as one removal plus one addition, and the guard flags it. That's intended, because a rename also changes the card's URL.

### 5. `.github/workflows/pipeline-health.yml` (watchdog, freshness, dead bank links)

This is a separate workflow, so it still runs when `update-cards.yml` is broken or disabled. GitHub disables scheduled workflows in public repos after 60 days without repo activity, and this one is subject to that too. Any commit, including a merged scrape PR, resets the clock.

```yaml
name: Pipeline health
on:
  schedule:
    - cron: '0 6 * * 3'   # Wednesdays, two days after the scrape
  workflow_dispatch:

permissions:
  contents: read
  actions: read
  issues: write

jobs:
  health:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    env:
      GH_TOKEN: ${{ github.token }}
      GH_REPO: ${{ github.repository }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1

      - name: Scrape ran successfully in the last 10 days
        id: heartbeat
        continue-on-error: true
        run: |
          last=$(gh run list -w update-cards.yml -s success -L 1 --json createdAt --jq '.[0].createdAt // empty')
          echo "last success: ${last:-never}"
          [ -n "$last" ] && [ $(( $(date +%s) - $(date -d "$last" +%s) )) -lt $((10*86400)) ]

      - name: No more than 15% of published cards older than 120 days
        id: fresh
        continue-on-error: true
        run: |
          node --input-type=module -e '
            import fs from "node:fs";
            const cards = fs.readdirSync("src/data/cards").flatMap(f => JSON.parse(fs.readFileSync("src/data/cards/" + f)))
              .filter(c => c.status === "published");
            const stale = cards.filter(c => Date.now() - Date.parse(c.updatedAt) > 120 * 864e5);
            console.log(`${stale.length}/${cards.length} published cards stale`);
            stale.slice(0, 20).forEach(c => console.log(" -", c.name, c.updatedAt));
            process.exit(stale.length / cards.length > 0.15 ? 1 : 0);'

      - name: Bank card links still resolve
        id: links
        continue-on-error: true
        uses: lycheeverse/lychee-action@e7477775783ea5526144ba13e8db5eec57747ce8 # v2.9.0
        with:
          # Bank sites rate-limit and bot-block: 403/429 are "alive enough".
          args: --no-progress --max-concurrency 4 --accept 200..=299,403,429 --timeout 30 --max-retries 2 'src/data/cards/*.json'
          fail: true
          output: lychee.md

      - name: Open or update the health issue
        if: steps.heartbeat.outcome == 'failure' || steps.fresh.outcome == 'failure' || steps.links.outcome == 'failure'
        env:
          RUN: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
          HB: ${{ steps.heartbeat.outcome }}
          FR: ${{ steps.fresh.outcome }}
          LK: ${{ steps.links.outcome }}
        run: |
          body="Heartbeat: $HB · Freshness: $FR · Bank links: $LK — details: $RUN"
          n=$(gh issue list --label pipeline-failure --state open --json number --jq '.[0].number // empty')
          if [ -n "$n" ]; then gh issue comment "$n" --body "$body"
          else gh issue create --label pipeline-failure --title "Card data pipeline needs attention" --body "$body"; fi
```

Today the freshness step would pass (12%), the heartbeat step would fail (no successful scrape on record), and the link step is unknown. Lychee pulls every URL out of the JSON, which includes `dataSource`/`openData` source URLs as well as `link`. That's fine for a weekly issue.

### 6. `.github/workflows/dependency-review.yml`

```yaml
name: Dependency review
on:
  pull_request:
    paths: [package.json, package-lock.json]
permissions:
  contents: read
  pull-requests: write      # for the PR comment
jobs:
  review:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/dependency-review-action@bbc44d14a204704ccc493733616cd1e93a0321ec # v5.0.1
        with:
          fail-on-severity: high
          fail-on-scopes: runtime        # dev deps never ship in the static bundle
          comment-summary-in-pr: on-failure
```

You can fold this into `ci.yml` as a job, but it only does anything on PRs that change the lockfile, so keeping it as its own small file is simpler.

### 7. actionlint, and Scorecard (optional)

```yaml
name: Lint workflows
on:
  pull_request:
    paths: ['.github/workflows/**']
permissions:
  contents: read
jobs:
  actionlint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - name: actionlint
        run: |
          bash <(curl -fsSL https://raw.githubusercontent.com/rhysd/actionlint/914e7df21a07ef503a81201c76d2b11c789d3fca/scripts/download-actionlint.bash) 1.7.12
          ./actionlint -color
```

```yaml
name: Scorecard
on:
  schedule: [{ cron: '0 5 * * 0' }]
  push: { branches: [main] }
permissions: read-all
jobs:
  analysis:
    runs-on: ubuntu-latest
    permissions:
      security-events: write
      id-token: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with: { persist-credentials: false }
      - uses: ossf/scorecard-action@23f22cd43608bae7a1f1fa2603d7314dee9538a5 # v2.6.0
        with: { results_file: results.sarif, results_format: sarif, publish_results: true }
      - uses: github/codeql-action/upload-sarif@536ab0cf61cdc964bbc218ac93b5274e7c297b2c # v4.39.7
        with: { sarif_file: results.sarif }
```

## Notes on the lower-ranked items

**PR previews.** GitHub Pages serves one site per repo, so it has no per-PR previews.

| Option | Works with this repo? | Catch |
|--------|-----------------------|-------|
| **Cloudflare Pages** (Git integration or `wrangler pages deploy dist`) | Yes. Free, unlimited previews, URL comment on the PR | Second host and account. `vite.config.ts` hardcodes `base: '/card-assist/'`, so previews need `base: process.env.BASE ?? '/card-assist/'` built with `BASE=/`, and the same for `SITE_URL` in prerender. Make sure previews send `noindex`, or they duplicate the 290 card pages for Google |
| Netlify / Vercel Hobby | Yes, same `base` change | Free tiers are metered (Netlify credits) or limited to non-commercial use (Vercel Hobby) |
| `rossjrw/pr-preview-action` (subfolder of `gh-pages` branch) | **No.** Pages is `build_type: workflow`; this needs branch-based Pages and a per-PR base path | Would mean going back to `gh-pages` branch deploys |
| Upload `dist` as a PR artifact | Yes, zero setup | Download, then `npx vite preview`. Not clickable |

Recommendation: skip until a second person reviews UI. If wanted, use Cloudflare Pages. Fork and Dependabot PRs get no secrets, so previews only work on your own branches.

**Lighthouse CI.** Use `treosh/lighthouse-ci-action` with `uploadArtifacts: true`, `temporaryPublicStorage: true` and a `budgetPath` for script size (for example main JS ≤ 250 kB, guarding the lazy card JSON). Assert on sizes, which are deterministic, rather than performance scores, which swing ±10 on shared runners. Start warn-only.

**Internal broken links.** The prerender builds every link from `cardPath()`, and `cardSlug.test.ts` fails on collisions, so `lychee --offline` over `dist` would mostly re-check that. The bank-link check in snippet 5 is the one that finds real rot.

**release-please / PR title lint / stale / CODEOWNERS.** These are low value for a solo, continuously deployed site. If you adopt release-please later, add the title lint at the same time (squash title = commit = changelog line) and set the repo to use the PR title for squash commits. Dependabot titles are already handled by `commit-message.prefix`; the scrape PR title needs the `chore:` change in snippet 4.

**Retries in the scrape itself.** These belong in code, not YAML. Re-running the whole scrape step would burn Gemini quota on the cards that already succeeded. A sibling note asks for `retryWithBackoff` in `scripts/scrape-config.ts` to also retry 500/503/504 and `ECONNRESET`. The YAML only retries the idempotent installs.

## Overlap with other sessions

- The `ci.yml` session owns check jobs, coverage and component tests. The ruleset's required check names (snippet 1) and the `deploy.yml` concurrency and permissions fix (snippet 3) touch its area, so pass them on rather than editing in parallel.
- Nothing here edits workflows, settings or code. All `gh` calls made for this doc were reads.
