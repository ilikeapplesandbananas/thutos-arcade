# Security Policy

## Scope
**Thuto's Arcade** is a client-side static web application hosted on GitHub Pages. It has no backend server, no user accounts, no database, and no analytics or third-party tracking scripts.

## Built-in Protections
- **Content Security Policy (CSP)**: Enforced in [`index.html`](index.html) with `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `upgrade-insecure-requests`. Only Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) are permitted externally for typography.
- **XSS Prevention**: The UI is built with React auto-escaping. Automated checks in [`scripts/check-engine.mjs`](scripts/check-engine.mjs) block `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, and `dangerouslySetInnerHTML` across `js/` and `src/`.
- **Input & Storage Hardening**: Player names, opponent names, difficulty/mode settings, and high scores stored in `localStorage` are validated, control-character stripped, and length/range bounded (`MAX_SCORE = 1,000,000`). All `localStorage` accesses are wrapped in `try/catch`.
- **Error Isolation**: React `ErrorBoundary` components and guarded engine lifecycle/audio calls isolate failures so matches recover cleanly without breaking saved data.
- **CI Verification**: GitHub Actions (`.github/workflows/ci.yml`) runs TypeScript checking, static engine/security checks, and production builds with minimal read-only permissions.

## Data Privacy
Only the following keys are stored locally in your browser's `localStorage`:
- `arcade.name` — player display name
- `arcade.p2name` — Pass & Play opponent name
- `arcade.mode` / `arcade.level` — last selected opponent mode and CPU difficulty
- `arcade.muted` — audio mute preference
- `arcade.highscore.<gameId>` — personal best score per game

## Reporting a Vulnerability
If you discover a security issue, please open a private security advisory on GitHub (or avoid posting exploit details publicly) via the repository's **Security → Advisories** tab at `https://github.com/ilikeapplesandbananas/thutos-arcade/security/advisories`.
