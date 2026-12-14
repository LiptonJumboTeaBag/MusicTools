import { buildRootlessRhodesVoicing, buildWalkingBassBar } from '../audio/voiceLeading';
import type { DrillBar } from './drills';
import { spellInterval } from './theory';
import { INSTRUMENTS, type InstrumentId } from './transposition';

export interface MidiExportOptions {
  title: string;
  bpm: number;
  swingRatio: number;
  instrumentId: InstrumentId;
  includeBacking: boolean;
}

export interface MusicXmlExportOptions {
  title: string;
  bpm: number;
  instrumentId: InstrumentId;
  includeDegrees: boolean;
}

interface RawMidiEvent {
  tick: number;
  bytes: number[];
}

function encodeVarLen(val: number): number[] {
  const safe = Math.max(0, Math.round(val));
  const bytes = [safe & 0x7f];
  let v = safe >> 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>= 7;
  }
  return bytes;
}

function asciiBytes(str: string): number[] {
  return Array.from(str).map((c) => c.charCodeAt(0) & 0x7f);
}

function buildTrackChunk(name: string, events: RawMidiEvent[]): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick);
  const track: number[] = [];

  const nameBytes = asciiBytes(name);
  track.push(0x00, 0xff, 0x03, ...encodeVarLen(nameBytes.length), ...nameBytes);

  let lastTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, Math.round(ev.tick) - lastTick);
    lastTick += delta;
    track.push(...encodeVarLen(delta), ...ev.bytes);
  }

  // End of track
  track.push(0x00, 0xff, 0x2f, 0x00);

  const len = track.length;
  return [
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    (len >> 24) & 0xff,
    (len >> 16) & 0xff,
    (len >> 8) & 0xff,
    len & 0xff,
    ...track,
  ];
}

/**
 * Build a Standard MIDI File (Format 1, multi-track) with properly transposed
 * sounding saxophone pitch plus optional voice-led walking bass, rootless Rhodes,
 * and jazz ride + hi-hat drum track.
 */
export function buildMidiFile(bars: DrillBar[], options: MidiExportOptions): Uint8Array {
  const ppq = 480;
  const tempoUsec = Math.round(60_000_000 / options.bpm);
  const profile = INSTRUMENTS[options.instrumentId];

  // Track 0: Conductor (Tempo + Time Signature)
  const conductorTrack = buildTrackChunk(options.title, [
    {
      tick: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (tempoUsec >> 16) & 0xff,
        (tempoUsec >> 8) & 0xff,
        tempoUsec & 0xff,
      ],
    },
    { tick: 0, bytes: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08] },
  ]);

  // Track 1: Lead Saxophone (Channel 0)
  const saxEvents: RawMidiEvent[] = [{ tick: 0, bytes: [0xc0, profile.gmProgram] }];
  bars.forEach((bar, barIdx) => {
    const barTick = barIdx * 4 * ppq;
    for (const note of bar.notes) {
      const beatFloor = Math.floor(note.beatOffset);
      const beatFrac = note.beatOffset - beatFloor;
      const swungBeat =
        note.isOffbeatEighth && Math.abs(beatFrac - 0.5) < 0.01
          ? beatFloor + options.swingRatio
          : note.beatOffset;
      const startTick = Math.round(barTick + swungBeat * ppq);
      const durTicks = Math.max(60, Math.round(note.durationBeats * ppq * 0.9));
      const vel = note.noteIndexInBar === 0 ? 102 : 92;
      const pitch = Math.max(0, Math.min(127, note.concertMidi));

      saxEvents.push({ tick: startTick, bytes: [0x90, pitch, vel] });
      saxEvents.push({ tick: startTick + durTicks, bytes: [0x80, pitch, 0] });
    }
  });
  const saxTrack = buildTrackChunk(profile.label, saxEvents);

  const tracks: number[][] = [conductorTrack, saxTrack];

  if (options.includeBacking) {
    // Track 2: Walking Upright Bass (Channel 1, GM Program 32)
    const bassEvents: RawMidiEvent[] = [{ tick: 0, bytes: [0xc1, 32] }];
    let prevBassLast: number | undefined;

    // Track 3: Rootless Rhodes Comping (Channel 2, GM Program 4)
    const keysEvents: RawMidiEvent[] = [{ tick: 0, bytes: [0xc2, 4] }];
    let prevVoicing: number[] | undefined;

    // Track 4: Jazz Ride + Hi-Hat Chick (Channel 9 / GM Drums)
    const drumEvents: RawMidiEvent[] = [];

    bars.forEach((bar, barIdx) => {
      const barTick = barIdx * 4 * ppq;
      const nextBar = bars[(barIdx + 1) % bars.length] ?? bar;

      const bassLine = buildWalkingBassBar(
        bar.rootConcertMidi,
        nextBar.rootConcertMidi,
        bar.chordQuality,
        prevBassLast,
      );
      prevBassLast = bassLine[3];

      for (let b = 0; b < 4; b++) {
        const t = barTick + b * ppq;
        bassEvents.push({ tick: t, bytes: [0x91, bassLine[b], b === 0 ? 98 : 88] });
        bassEvents.push({ tick: t + Math.round(ppq * 0.9), bytes: [0x81, bassLine[b], 0] });
      }

      const voicing = buildRootlessRhodesVoicing(
        bar.rootConcertMidi,
        bar.chordQuality,
        prevVoicing,
      );
      prevVoicing = voicing;

      const compHits: Array<{ offsetBeats: number; durBeats: number; vel: number }> = [
        { offsetBeats: 0, durBeats: 1.5, vel: 66 },
        { offsetBeats: 2 + options.swingRatio, durBeats: 1.05, vel: 58 },
      ];
      for (const hit of compHits) {
        const t = Math.round(barTick + hit.offsetBeats * ppq);
        const dur = Math.round(hit.durBeats * ppq);
        for (const m of voicing) {
          keysEvents.push({ tick: t, bytes: [0x92, m, hit.vel] });
          keysEvents.push({ tick: t + dur, bytes: [0x82, m, 0] });
        }
      }

      for (let b = 0; b < 4; b++) {
        const t = barTick + b * ppq;
        // Ride Cymbal 1 = MIDI 51
        drumEvents.push({ tick: t, bytes: [0x99, 51, b === 0 || b === 2 ? 78 : 64] });
        drumEvents.push({ tick: t + 120, bytes: [0x89, 51, 0] });
        if (b === 1 || b === 3) {
          // Pedal Hi-Hat = MIDI 44
          drumEvents.push({ tick: t, bytes: [0x99, 44, 72] });
          drumEvents.push({ tick: t + 90, bytes: [0x89, 44, 0] });
          // Swung skip ride
          const skipT = Math.round(t + options.swingRatio * ppq);
          drumEvents.push({ tick: skipT, bytes: [0x99, 51, 56] });
          drumEvents.push({ tick: skipT + 90, bytes: [0x89, 51, 0] });
        }
      }
    });

    tracks.push(
      buildTrackChunk('Upright Bass', bassEvents),
      buildTrackChunk('Rhodes Comping', keysEvents),
      buildTrackChunk('Jazz Drums', drumEvents),
    );
  }

  const numTracks = tracks.length;
  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    0x00, 0x00, 0x00, 0x06, // header length = 6
    0x00, 0x01,             // Format 1 (multi-track)
    (numTracks >> 8) & 0xff,
    numTracks & 0xff,
    (ppq >> 8) & 0xff,
    ppq & 0xff,
  ];

  const totalBytes = header.length + tracks.reduce((s, t) => s + t.length, 0);
  const out = new Uint8Array(totalBytes);
  let offset = 0;
  out.set(header, offset);
  offset += header.length;
  for (const t of tracks) {
    out.set(t, offset);
    offset += t.length;
  }
  return out;
}

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function chordKindXml(quality: DrillBar['chordQuality']): string {
  if (quality === 'min') return 'minor';
  if (quality === 'dom') return 'dominant';
  return 'major-seventh';
}

/**
 * Generate a valid MusicXML 4.0 score-partwise document with written horn pitches,
 * proper `<transpose>` metadata for MuseScore / Dorico / Sibelius, harmony chord symbols,
 * and optional scale-degree lyrics.
 */
export function buildMusicXml(bars: DrillBar[], options: MusicXmlExportOptions): string {
  const profile = INSTRUMENTS[options.instrumentId];
  const divisions = 2; // 1 = eighth, 2 = quarter

  const measuresXml = bars
    .map((bar, idx) => {
      const measureNum = idx + 1;
      const attrs =
        idx === 0
          ? `      <attributes>
        <divisions>${divisions}</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>${
          profile.transpositionSemitones !== 0
            ? `
        <transpose>
          <diatonic>${profile.xmlDiatonic}</diatonic>
          <chromatic>${profile.xmlChromatic}</chromatic>${
            profile.xmlOctaveChange !== 0
              ? `\n          <octave-change>${profile.xmlOctaveChange}</octave-change>`
              : ''
          }
        </transpose>`
            : ''
        }
      </attributes>
      <direction placement="above">
        <direction-type>
          <metronome>
            <beat-unit>quarter</beat-unit>
            <per-minute>${Math.round(options.bpm)}</per-minute>
          </metronome>
        </direction-type>
        <sound tempo="${Math.round(options.bpm)}"/>
      </direction>\n`
          : '';

      const rootXml = spellInterval(bar.root, 0, 0).xml;
      const rootStep = rootXml.step;
      const rootAlter = rootXml.alter;
      const harmonyXml = `      <harmony>
        <root>
          <root-step>${rootStep}</root-step>${
            rootAlter !== 0 ? `\n          <root-alter>${rootAlter}</root-alter>` : ''
          }
        </root>
        <kind text="${escapeXml(bar.writtenChordLabel.replace(bar.root.label, ''))}">${chordKindXml(bar.chordQuality)}</kind>
      </harmony>\n`;

      const notesXml = bar.notes
        .map((n) => {
          const dur = Math.round(n.durationBeats * divisions);
          const type = n.durationBeats === 0.5 ? 'eighth' : 'quarter';
          const alterXml =
            n.xml.alter !== 0 ? `\n          <alter>${n.xml.alter}</alter>` : '';
          const lyricXml = options.includeDegrees
            ? `\n        <lyric number="1"><syllabic>single</syllabic><text>${escapeXml(n.degreeLabel)}</text></lyric>`
            : '';

          return `      <note>
        <pitch>
          <step>${n.xml.step}</step>${alterXml}
          <octave>${n.xml.octave}</octave>
        </pitch>
        <duration>${dur}</duration>
        <type>${type}</type>${lyricXml}
      </note>`;
        })
        .join('\n');

      const finalBarline =
        idx === bars.length - 1
          ? `\n      <barline location="right"><bar-style>light-heavy</bar-style></barline>`
          : '';

      return `    <measure number="${measureNum}">\n${attrs}${harmonyXml}${notesXml}${finalBarline}\n    </measure>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work>
    <work-title>${escapeXml(options.title)}</work-title>
  </work>
  <identification>
    <encoding>
      <software>MusicTools Practice Studio</software>
    </encoding>
  </identification>
  <part-list>
    <score-part id="P1">
      <part-name>${escapeXml(profile.label)}</part-name>
      <score-instrument id="P1-I1">
        <instrument-name>${escapeXml(profile.label)}</instrument-name>
      </score-instrument>
      <midi-instrument id="P1-I1">
        <midi-channel>1</midi-channel>
        <midi-program>${profile.gmProgram + 1}</midi-program>
      </midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
${measuresXml}
  </part>
</score-partwise>
`;
}

export function triggerFileDownload(content: BlobPart, mimeType: string, filename: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
