# Backlog

Every task Adi gives is tracked here and in Linear (project "admin-annotation-tool"). IDs (BL-01, BL-02...) are never reused.
Priority: **P1** this week, **P2** next, **P3** someday. Severity: **Critical**, **High**, **Medium**, **Low**.
Layout (2026-10-13): `- [ ]` open in **Inbox**, `- [~]` in progress in **Now**, `- [x]` finished in **Done** (newest first, with the date), `- [-]` dropped (with the reason, stays where it was). Every line is `- [ ] **BL-n** [LINK] `P1 · High` **Title:** what and why`; the link appears after `--send`. Nothing is ever deleted from this file.
After adding an item run `node ~/.claude/scripts/backlog-linear.mjs --send`; `--start BL-n` when work begins, `--done BL-n` when it is finished, `--drop BL-n "why"` to drop it.

## Inbox


## Now

## Done

- [x] **BL-11** `P2 · Medium` **Connect Netlify to GitHub:** linked the Netlify project aat-tool to github.com/adigold/AAT-Tool (branch main, publish folder site/, no build step, previews from outside pull requests need approval). A test build from GitHub at commit a6a1f18 succeeded and is live. Adi, 2026-12-07. · done 2026-12-07
- [x] **BL-10** `P1 · Medium` **WordPress version on the landing page:** added an "On WordPress? There is a plugin." card to the Install section of site/index.html (download link, install guide link, credit to Tzur Rupin at Dots) and a "WordPress plugin" chip in the hero that jumps to it, as promised to Tzur. Adi, 2026-12-07. · done 2026-12-07
- [x] **BL-9** `P1 · High` **Review and merge Dots' WordPress plugin pull request (#1):** reviewed the pull request from Tzur (Dots) that adds wordpress/aat-review (access checks, guest link, stored comments, zip equals source, bundled screenshot library equals the official 4.7.0 release); no blockers, merged as a738027; reply to Tzur drafted. Three small notes kept for later (see chat). Adi, 2026-12-07. · done 2026-12-07
- [x] **BL-8** `P2 · Medium` **Reply to Tzur (Dots) about the WordPress plugin:** Dots adapted AAT into a WordPress plugin (shared comments, guest review link, resolve/reopen, Alpine and RTL fixes) and asked to contribute it back by pull request or publish it separately with credit. Draft the reply for Adi to send. Adi, 2026-12-07. · done 2026-12-07
- [x] **BL-7** `P1 · High` **Zero to hero GTM on X:** a full go-to-market plan for AAT as a solo founder (X content engine run through Instinct on WhatsApp, launch week, stars, feature voting and polls, interactive roadmap, contributor sandbox with dev to prod approval, managed version later). Written as a reusable playbook for other projects. Adi, 2026-10-16. Plan published at https://claude.ai/artifact/L6HNFAnUZeeU2E9JaMQLSD (private). · done 2026-10-16
- [x] **BL-5** `P1 · Medium` **Publish:** pushed to github.com/adigold/AAT-Tool, set the description, website (aat-tool.netlify.app) and topics. Netlify is the only host, so the GitHub Pages workflow was removed (it failed because Pages is off). · done 2026-10-16
- [x] **BL-6** `P1 · High` **Netlify deploy:** deploy site/ to a new Netlify project (aat-tool.netlify.app or close) so Adi can see it live. Adi, 2026-10-16. Live at https://aat-tool.netlify.app (Netlify project aat-tool, AGsoundtrax Team). · done 2026-10-16
- [x] **BL-4** `P1 · High` **Live playground, logo, neo-brutalist restyle:** full AAT widget running on a demo admin dashboard on the landing page, grayscale neo-brutalist look (reference: marjoballabani.me), and a logo. Adi, 2026-10-16. · done 2026-10-16
- [x] **BL-3** `P1 · High` **Demo video (HyperFrames):** short demo of pin, comment and prompt, no music, plays once (no loop), as MP4 and GIF for the README and the landing page. Adi, 2026-10-16. · done 2026-10-16
- [x] **BL-2** `P1 · High` **Landing page:** one-page, minimal, bright, not AI-slop, built from LANDING_PAGE_PRD.md, with a demo of how AAT works. Adi, 2026-10-16. · done 2026-10-16
- [x] **BL-1** `P1 · High` **GitHub repo content:** full open-source docs for github.com/adigold/AAT-Tool (README, CONTRIBUTING, SECURITY, CHANGELOG, issue and PR templates, .gitignore), all claims checked against the source. Adi, 2026-10-16. · done 2026-10-16
