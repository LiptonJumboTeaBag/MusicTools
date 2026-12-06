import { describe, expect, it } from 'vitest';
import { generateDrillBars } from '../drills';
import { buildMidiFile, buildMusicXml } from '../exporters';

describe('MIDI & MusicXML exporters', () => {
  const bars = generateDrillBars({
    patternId: 'minor-1345',
    direction: 'up',
    keyOrder: 'chromatic-up',
    instrumentId: 'tenor',
  });

  it('builds a valid Format 1 multi-track MIDI file with full jazz backing', () => {
    const midi = buildMidiFile(bars, {
      title: 'Minor 1-3-4-5 Drill',
      bpm: 80,
      swingRatio: 0.62,
      instrumentId: 'tenor',
      includeBacking: true,
    });

    // Header magic "MThd"
    expect(String.fromCharCode(midi[0], midi[1], midi[2], midi[3])).toBe('MThd');
    // Format 1
    expect((midi[8] << 8) | midi[9]).toBe(1);
    // 5 tracks: conductor + sax + bass + rhodes + drums
    expect((midi[10] << 8) | midi[11]).toBe(5);
    // First track magic "MTrk"
    expect(String.fromCharCode(midi[14], midi[15], midi[16], midi[17])).toBe('MTrk');
  });

  it('builds a 2-track MIDI file when backing is omitted', () => {
    const midi = buildMidiFile(bars, {
      title: 'Minor 1-3-4-5 Sax Only',
      bpm: 60,
      swingRatio: 0.5,
      instrumentId: 'alto',
      includeBacking: false,
    });
    expect((midi[10] << 8) | midi[11]).toBe(2);
  });

  it('generates valid MusicXML 4.0 with B♭ Tenor transpose block and 12 measures', () => {
    const xml = buildMusicXml(bars, {
      title: 'Minor 1-3-4-5',
      bpm: 60,
      instrumentId: 'tenor',
      includeDegrees: true,
    });

    expect(xml).toContain('<score-partwise version="4.0">');
    expect(xml).toContain('<transpose>');
    expect(xml).toContain('<chromatic>-2</chromatic>');
    expect(xml).toContain('<octave-change>-1</octave-change>');
    expect(xml).toContain('<measure number="1">');
    expect(xml).toContain('<measure number="12">');
    expect(xml).toContain('<text>♭3</text>');
  });
});
