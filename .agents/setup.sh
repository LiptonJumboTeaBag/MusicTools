#!/usr/bin/env bash
set -euo pipefail

# 1. Configure ~/.bashrc so non-interactive shells pick up exported env vars
touch "$HOME/.bashrc"
sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true
SOUNDFONT_EXPORT='export SOUNDFONT_PATH="/usr/share/sounds/sf2/FluidR3_GM.sf2"'
grep -qxF "$SOUNDFONT_EXPORT" "$HOME/.bashrc" || echo "$SOUNDFONT_EXPORT" >> "$HOME/.bashrc"

# 2. Install audio, MIDI, synthesis, and sheet-music system packages (idempotent)
APT_PACKAGES=(
  ffmpeg
  sox
  libsox-fmt-all
  libsndfile1
  libsndfile1-dev
  rubberband-cli
  aubio-tools
  lilypond
  ghostscript
  abcmidi
  fluidsynth
  libfluidsynth-dev
  fluid-soundfont-gm
  libasound2-dev
  portaudio19-dev
)

MISSING_APT=()
for pkg in "${APT_PACKAGES[@]}"; do
  if ! dpkg -s "$pkg" >/dev/null 2>&1; then
    MISSING_APT+=("$pkg")
  fi
done

if (( ${#MISSING_APT[@]} > 0 )); then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "${MISSING_APT[@]}"
fi

# 3. Install Python music theory, MIDI, synthesis, and DSP libraries (idempotent)
PY_PACKAGES=(
  music21
  mido
  pretty_midi
  pyfluidsynth
  numpy
  scipy
  librosa
  soundfile
  pydub
  pytest
  ruff
)

if command -v pyenv >/dev/null 2>&1; then
  PYTHON_BIN="$(pyenv which python3)"
else
  PYTHON_BIN="$(command -v python3)"
fi

if command -v uv >/dev/null 2>&1; then
  uv pip install --python "$PYTHON_BIN" "${PY_PACKAGES[@]}"
else
  "$PYTHON_BIN" -m pip install --no-input "${PY_PACKAGES[@]}"
fi

if command -v pyenv >/dev/null 2>&1; then
  pyenv rehash
fi

# 4. Install global TypeScript CLI tooling (idempotent)
if ! command -v tsc >/dev/null 2>&1 || ! command -v tsx >/dev/null 2>&1; then
  npm install -g --no-audit --no-fund typescript tsx
fi

# 5. Install repository npm dependencies if package.json exists (idempotent)
if [ -f "package.json" ]; then
  if [ -f "package-lock.json" ]; then
    npm ci --no-audit --no-fund
  else
    npm install --no-audit --no-fund
  fi
fi
