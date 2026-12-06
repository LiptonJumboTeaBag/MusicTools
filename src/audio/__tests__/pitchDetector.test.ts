import { describe, expect, it } from 'vitest';
import { centsBetween } from '../../music/tuning';
import { detectPitchYin } from '../pitchDetector';

function synthesizeHarmonicWave(freqHz: number, sampleRate: number, length: number): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    // Saxophone-like harmonic blend (fundamental + 2nd + 3rd harmonic)
    buf[i] =
      0.55 * Math.sin(2 * Math.PI * freqHz * t) +
      0.28 * Math.sin(2 * Math.PI * 2 * freqHz * t) +
      0.12 * Math.sin(2 * Math.PI * 3 * freqHz * t);
  }
  return buf;
}

describe('YIN pitch detector', () => {
  const sampleRate = 44100;

  it('detects concert A4 (440 Hz) within 1 cent', () => {
    const buf = synthesizeHarmonicWave(440, sampleRate, 2048);
    const res = detectPitchYin(buf, sampleRate);
    expect(res).not.toBeNull();
    expect(Math.abs(centsBetween(res!.frequencyHz, 440))).toBeLessThan(1.0);
    expect(res!.clarity).toBeGreaterThan(0.9);
  });

  it('detects low Tenor Sax B♭ (103.83 Hz) accurately', () => {
    const buf = synthesizeHarmonicWave(103.826, sampleRate, 4096);
    const res = detectPitchYin(buf, sampleRate);
    expect(res).not.toBeNull();
    expect(Math.abs(centsBetween(res!.frequencyHz, 103.826))).toBeLessThan(1.5);
  });

  it('resolves a pure 6:5 minor third (264 Hz) accurately against 12-TET', () => {
    const buf = synthesizeHarmonicWave(264, sampleRate, 2048);
    const res = detectPitchYin(buf, sampleRate);
    expect(res).not.toBeNull();
    expect(Math.abs(centsBetween(res!.frequencyHz, 264))).toBeLessThan(1.0);
  });

  it('returns null for silence below noise gate', () => {
    const silence = new Float32Array(2048);
    expect(detectPitchYin(silence, sampleRate)).toBeNull();
  });
});
