# NIX Design landing page

Static page, no build step and no dependencies.

    cd landing && python3 -m http.server 8000

- `index.html`: all copy
- `style.css`: colour tokens at the top. Ink on orange is the tightest text pair at 4.58:1, so recheck contrast if you change either
- `main.js`: kinetic type, hero lens, defect hunt, contrast lab, factory, prototypes, self-audit
- `glass.js`: the WebGL glass lens. Without WebGL, or on a device that can't keep up, the hero falls back to a flat lens
- `hero-lens.js`: draws the x-ray view of the hero for the glass to refract
- `faces.js`: team portraits, all built on one grid
- `screen.js`: "Put your own screen under the lens". Pictures are read in the browser and never uploaded
- `agents.js`: the agents arguing over the statement
- `vibes.js`: "Vibe-code this page" and "Nix it". The replacement copy is the `SLOP` list, the look is under `.vibed` in `style.css`
- `fonts/`: Outfit and Handjet (Latin subsets from Google Fonts, SIL Open Font License)

NIX Design here is a fictional studio. Names, timelines and the email address are placeholders.
