# Thuto's Arcade

> **A smartphone-first browser arcade packed with GamePigeon-style party games, real-time physics, local player profiles with saved scores & match history, and hardened client-side architecture.**

[![Live Demo](https://img.shields.io/badge/demo-online-brightgreen.svg)](https://ilikeapplesandbananas.github.io/thutos-arcade/)
[![UI](https://img.shields.io/badge/UI-React_19_+_Tailwind_v4-5145e7.svg)](src/App.tsx)
[![Database](https://img.shields.io/badge/Database-IndexedDB_Multi--Profile-4c40c6.svg)](src/db.ts)
[![Security](https://img.shields.io/badge/Security-CSP_+_Zero_innerHTML-3ee0b0.svg)](SECURITY.md)

---

## Overview

**Thuto's Arcade** is a browser recreation of classic iMessage (GamePigeon) party games. The lobby and match chrome are built with **React 19, TypeScript, and Tailwind CSS v4**, paired with modular **Canvas 2D** physics engines, synthesized Web Audio, and a lazy-loaded **125,000+ word** dictionary.

### Highlights
- **Built-in Player Database (IndexedDB)**: Zero backend setup required. Every visitor can create their own named profile with a custom avatar color, track personal high scores across all 11 games, view match history & win streaks, switch/add players sharing the same device, and **export/import JSON backups** safely.
- **Smartphone-First Gameplay**: Full-viewport `100dvh` mobile match layout with a compact single-row header, no page scrolling during gameplay, 2-column responsive game cards, horizontally scrollable category chips, safe-area inset padding, and 16px mobile inputs to prevent iOS Safari auto-zoom.
- **CPU & Pass & Play**: Play against a 3-tier CPU (**Easy**, **Medium**, **Hard**) or pass your device with one-tap saved-profile quick selection for Player 2.

---

## Games Roster

| Game | Category | Key Mechanics |
| :--- | :--- | :--- |
| **8-Ball Pool** | Pool | Ghost-ball aiming line, left power slider, GamePigeon-style **cue ball spin/English selector** (top/back/side spin), pocket knuckle physics, ball-in-hand drag placement, live score tracking, and legal contact/open-table rules. |
| **9-Ball Pool** | Pool | Lowest-ball-first rotation rules, cue ball spin/English control, combination wins, re-spotted 9-ball on foul/scratch, and live score tracking. |
| **Basketball** | Sports | Countdown clock, flick shooting, backboard banking, net swish animation, **ON FIRE** 2× streak, and moving hoop. |
| **Cup Pong** | Sports | 10-cup triangle rack, direct swishes and table bounces, splash effects, and re-racks. |
| **Mini Golf** | Sports | 3-hole course with bank walls, bumpers, sand traps, water hazards, and par scoring. |
| **Archery** | Sports | 3 distance rounds with multipliers, dynamic wind deflection, bow draw & sway, and 10-ring scoring. |
| **Darts (301)** | Sports | Singles, Doubles, Triples, Outer/Inner Bull, 3 darts per turn, and classic Bust rule. |
| **Knockout** | Sports | 4 penguins per team on a shrinking iceberg with elastic collisions and slingshot aiming. |
| **Word Hunt** | Word Games | 4×4 Boggle grid, 80s clock, contiguous swipe traversal, exponential scoring, and missed-word breakdown. |
| **Anagrams** | Word Games | 6-letter scrambled tray, 60s clock, grouped word slots, keyboard support, and shuffle button. |
| **Word Bites** | Word Games | 8×9 crossword grid, 80s clock, fixed horizontal/vertical 2-letter blocks + singles, full end-of-match breakdown, and high-score tracking. |

---

## Development & Build

Production builds compile the React + Tailwind UI into `assets/app.js` and `assets/app.css` so GitHub Pages can serve the site directly from the `main` branch root.

```bash
# Install dependencies
npm install

# Run local dev server with HMR (opens dev.html)
npm run dev

# Run TypeScript check, JS/security checks, and production build
npm run verify

# Build production assets only (updates assets/)
npm run build
```

To preview the exact production build locally (as GitHub Pages serves it):

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

---

## Security & Reliability

See [`SECURITY.md`](SECURITY.md) for full details:
- Strict Content Security Policy (`script-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `upgrade-insecure-requests`).
- Zero `innerHTML` / `eval` / `new Function` / `dangerouslySetInnerHTML`, enforced automatically by [`scripts/check-engine.mjs`](scripts/check-engine.mjs).
- Sanitized IndexedDB storage, validated JSON backup import (2 MB cap, whitelisted game IDs, prototype-pollution protection, score clamping), and React `ErrorBoundary` recovery.
- Automated GitHub Actions CI workflow (`.github/workflows/ci.yml`).

---

## Live Demo

**[https://ilikeapplesandbananas.github.io/thutos-arcade/](https://ilikeapplesandbananas.github.io/thutos-arcade/)**

Made by Thuto ([@ilikeapplesandbananas](https://github.com/ilikeapplesandbananas)).
