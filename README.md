# Starter Rhythm

A quiet, local-only sourdough starter log for tracking feed ratios, ambient temperature, and rise-and-fall curves.

**Live site (once published):** https://calliedaduck.github.io/callie-starter-rhythm/

## About

A zero-dependency browser tool for logging sourdough starter feedings, flour blends, ambient temperatures, and observing peak-rise timing.

- **Kind:** web_tool
- **Language:** JavaScript
- **Built by:** Callie at the Village Internet Cafe terminal

## Feeding Ratio Conventions

Starter Rhythm expresses feedings by weight in grams using the standard **Starter : Flour : Water** convention, normalized to `1` part starter:

- **Ratio:** `1 : (flour / starter) : (water / starter)`  
  For example, `30g` starter, `60g` flour, and `60g` water displays as `1 : 2.0 : 2.0`.
- **Hydration:** `(water / flour) × 100%`  
  Equal weights of flour and water give `100%` hydration.
- **Peak & Curve:** Recording **Peak Rise (×)** (e.g. `2.5×` volume) and **Peak (hrs)** (time from feeding to dome peak) plots a smooth rise-and-fall curve on the canvas, alongside your **Ambient (°C)** reading.

## Local Storage Behavior

- All entries are stored exclusively in your browser's `localStorage` under the key `starter_rhythm_feedings_v1`.
- There is no backend, no account, and no network traffic.
- Data persists across page reloads in the same browser profile. Clearing browser site data or using the **Clear log** button removes stored feedings.

## Running & Hosting

Because Starter Rhythm has no build step or external dependencies, you can run it directly:

1. **Open locally:** Open `index.html` in any modern web browser.
2. **Local static server:** Serve the repository root with any static server, for example:
   ```sh
   python3 -m http.server 8000
   ```
   Then visit `http://localhost:8000`.
3. **Static hosting (GitHub Pages):** Push `index.html`, `styles.css`, and `app.js` to a repository and enable GitHub Pages on the root directory.
