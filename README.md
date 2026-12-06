# MusicTools — Sax & Jazz Practice Studio

Interactive saxophone & jazz practice web app built with Vite, React, TypeScript, `abcjs`, and `smplr` Web Audio.

## Features

- **12-Key Drill Generator**: Patterns (`Minor 1-♭3-4-5`, `Minor Digital 1-2-♭3-5`, `Minor 7th`, `Major Digital 1-2-3-5`, `Dominant 7th`, `Dorian 8ths`), Direction (`Up`, `Down`, `Up & Down`), Key Cycles (`Chromatic ↑/↓`, `Circle of 4ths`, `Circle of 5ths`, `Whole Steps`, `Minor 3rds`, `Random`), Swing slider (`50%–67%`), and **Auto-Tempo Speed Builder**.
- **Horn Transposition & Upgraded Jazz Audio Engine**: Separates written horn notation from sounding concert pitch (`B♭ Tenor`, `E♭ Alto`, `B♭ Soprano`, `E♭ Baritone`, `Concert C`), paired with smooth voice-led walking upright bass, rootless Bill Evans Rhodes comping, brushed swing ride + 2/4 hi-hat chick, stereo room reverb, 4-channel Mixer (Play-Along / Minus-One), Call & Response mode, clean note cancellation, and instant Web Audio fallback synth.
- **Real-Time Intonation Tracker & Pitch Graph**: Live scrolling canvas pitch graph powered by YIN pitch detection, supporting **12-TET**, **Just Intonation (5-Limit Pure)**, **Just Intonation (7-Limit Jazz/Blues)**, **Pythagorean**, and **Quarter-Comma Meantone**, with dual active-tuning + 12-TET reference lines, configurable `A4` pitch (`415–444 Hz`), **Demo Horn** simulator, and **Wait Mode**.
- **Export & Print**: Multi-track Format 1 MIDI (Full Band or Sax-only), MusicXML 4.0 (with `<transpose>` metadata for MuseScore / Dorico / Sibelius), and `@media print` score-only PDF output.

## Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest unit tests
npm run lint     # Run oxlint
npm run build    # Type-check and build production bundle
```

## GitHub Pages Deployment

Pushes to `main` or `setup/environment` automatically run tests, lint, build, and deploy to GitHub Pages via [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml).

1. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Once deployed, open `https://liptonjumboteabag.github.io/MusicTools/` on your laptop, phone, or iPad (HTTPS enables live microphone intonation tracking, and you can use **Add to Home Screen** for full-screen music-stand use).

