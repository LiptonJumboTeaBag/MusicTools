import { describe, expect, it } from 'vitest';
import { generateAbcNotation } from '../abcGenerator';
import { generateDrillBars } from '../drills';
import { concertToWrittenMidi, writtenToConcertMidi } from '../transposition';

describe('transposition', () => {
  it('converts written B♭ Tenor and E♭ Alto pitches accurately to concert pitch', () => {
    // Written C4 (60) on B♭ Tenor sounds B♭2 (46 = -14 semitones)
    expect(writtenToConcertMidi(60, 'tenor')).toBe(46);
    expect(concertToWrittenMidi(46, 'tenor')).toBe(60);

    // Written C4 (60) on E♭ Alto sounds E♭3 (51 = -9 semitones)
    expect(writtenToConcertMidi(60, 'alto')).toBe(51);
    expect(concertToWrittenMidi(51, 'alto')).toBe(60);

    // Concert C is identity
    expect(writtenToConcertMidi(60, 'concert')).toBe(60);
  });
});

describe('drill generator', () => {
  it('reproduces the exact 12 keys and written pitches of Minor 1-3-4-5', () => {
    const bars = generateDrillBars({
      patternId: 'minor-1345',
      direction: 'up',
      keyOrder: 'chromatic-up',
      instrumentId: 'tenor',
    });

    expect(bars).toHaveLength(12);
    expect(bars[0].writtenChordLabel).toBe('B♭m');
    expect(bars[0].notesSummary).toBe('B♭ D♭ E♭ F');
    expect(bars[0].notes.map((n) => n.writtenMidi)).toEqual([58, 61, 63, 65]);
    // On B♭ Tenor, written B♭m sounds a major 9th lower = concert A♭m
    expect(bars[0].concertChordLabel).toBe('A♭m');
    expect(bars[0].notes.map((n) => n.concertMidi)).toEqual([44, 47, 49, 51]);

    // Check C♯m spelling (C♯ E F♯ G♯) and Am spelling (A C D E)
    expect(bars[3].writtenChordLabel).toBe('C♯m');
    expect(bars[3].notesSummary).toBe('C♯ E F♯ G♯');
    expect(bars[11].writtenChordLabel).toBe('Am');
    expect(bars[11].notesSummary).toBe('A C D E');
  });

  it('builds a 4-beat bar for Up & Down (1-b3-4-5-4-b3-1)', () => {
    const bars = generateDrillBars({
      patternId: 'minor-1345',
      direction: 'up-down',
      keyOrder: 'circle-4ths',
      instrumentId: 'alto',
    });

    expect(bars).toHaveLength(12);
    // Circle of 4ths starts B♭ -> E♭ -> G♯/A♭ ...
    expect(bars[0].root.pc).toBe(10);
    expect(bars[1].root.pc).toBe(3);
    expect(bars[2].root.pc).toBe(8);

    // 6 eighths + 1 quarter = 4 beats total
    const totalBeats = bars[0].notes.reduce((sum, n) => sum + n.durationBeats, 0);
    expect(totalBeats).toBe(4);
    expect(bars[0].notes.map((n) => n.degreeLabel)).toEqual([
      '1', '♭3', '4', '5', '4', '♭3', '1',
    ]);
  });

  it('generates clean ABC notation with matching note counts', () => {
    const bars = generateDrillBars({
      patternId: 'minor-1345',
      direction: 'up',
      keyOrder: 'chromatic-up',
      instrumentId: 'tenor',
    });
    const abc = generateAbcNotation(bars, {
      bpm: 60,
      showChords: true,
      showDegrees: true,
      showNoteNames: false,
    });

    expect(abc).toContain('"B♭m"_B, _D _E F |');
    expect(abc).toContain('"Am"A c d e |]');
    expect(abc).toContain('w: 1 ♭3 4 5');
  });

  it('generates 2-1-3-5 and 3-5-2-1 permutations accurately in minor and major keys', () => {
    const min2135 = generateDrillBars({
      patternId: 'minor-2135',
      direction: 'up',
      keyOrder: 'chromatic-up',
      instrumentId: 'concert',
    });
    // Bar 2 is Cm7: 2=D, 1=C, ♭3=E♭, 5=G
    expect(min2135[2].writtenChordLabel).toBe('Cm7');
    expect(min2135[2].notesSummary).toBe('D C E♭ G');
    expect(min2135[2].notes.map((n) => n.degreeLabel)).toEqual(['2', '1', '♭3', '5']);
    expect(min2135[2].notes.map((n) => n.writtenMidi)).toEqual([62, 60, 63, 67]);

    const maj3521 = generateDrillBars({
      patternId: 'major-3521',
      direction: 'up',
      keyOrder: 'chromatic-up',
      instrumentId: 'concert',
    });
    // Bar 2 is Cmaj7: 3=E, 5=G, 2=D, 1=C
    expect(maj3521[2].writtenChordLabel).toBe('Cmaj7');
    expect(maj3521[2].notesSummary).toBe('E G D C');
    expect(maj3521[2].notes.map((n) => n.degreeLabel)).toEqual(['3', '5', '2', '1']);
    expect(maj3521[2].notes.map((n) => n.writtenMidi)).toEqual([64, 67, 62, 60]);
  });
});
