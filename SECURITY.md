# Security Policy

## Scope
**Thuto's Arcade** is a client-side static web application hosted on GitHub Pages. It has no backend server, no cloud user accounts, no tracking scripts, and no external data collection.

## Built-in Protections
- **Content Security Policy (CSP)**: Enforced in [`index.html`](index.html) with `default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and `upgrade-insecure-requests`. Only Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) are permitted externally for typography.
- **XSS Prevention**: The UI is built with React auto-escaping. Automated checks in [`scripts/check-engine.mjs`](scripts/check-engine.mjs) block `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, and `dangerouslySetInnerHTML` across `js/` and `src/`.
- **Multi-Profile Local Database Hardening**: Player profiles, high scores, and match history are stored locally in IndexedDB (`thutos-arcade-db`, with automatic `localStorage` fallback). All names are stripped of ASCII control characters and length-bounded (12 chars), scores are clamped (`0..1,000,000`), and JSON backup imports enforce a 2 MB size cap, strict schema versioning (`version === 1`), whitelisted game IDs (`VALID_GAME_IDS`), and prototype-pollution-safe object creation.
- **Error Isolation**: React `ErrorBoundary` components and guarded engine lifecycle/audio calls isolate failures so matches recover cleanly without losing saved data.
- **CI Verification**: GitHub Actions (`.github/workflows/ci.yml`) runs TypeScript checking, static engine/security checks, and production builds with minimal read-only permissions.

## Data Privacy
All player data stays privately on your device inside:
- **IndexedDB**: `thutos-arcade-db` (`players`, `matches`, and `meta` stores; up to 200 recent matches kept per player).
- **Fallback / preferences (`localStorage`)**: `arcade.db.fallback.v1` (only if IndexedDB is unavailable), `arcade.name`, `arcade.p2name`, `arcade.mode`, `arcade.level`, `arcade.muted`, and `arcade.highscore.<gameId>`.

## Reporting a Vulnerability
If you discover a security issue, please open a private security advisory on GitHub via the repository's **Security → Advisories** tab at `https://github.com/ilikeapplesandbananas/thutos-arcade/security/advisories`.
