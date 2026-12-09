import { describe, expect, it } from 'vitest';
import { centsBetween } from '../../music/tuning';
import { computeRms, detectPitchYin } from '../pitchDetector';

function synthesizeHarmonicWave(
  freqHz: number,
  sampleRate: number,
  length: number,
  amplitude = 0.5,
  dcOffset = 0,
  noiseAmplitude = 0,
): Float32Array {
  const buf = new Float32Array(length);
  let seed = 1337;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = ((seed / 0xffffffff) * 2 - 1) * noiseAmplitude;
    buf[i] =
      dcOffset +
      amplitude *
        (0.55 * Math.sin(2 * Math.PI * freqHz * t) +
          0.3 * Math.sin(2 * Math.PI * 2 * freqHz * t) +
          0.15 * Math.sin(2 * Math.PI * 3 * freqHz * t)) +
      noise;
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

  it('picks up quiet acoustic mic signals (~0.01 amplitude) with DC offset and breath noise', () => {
    // Typical unamplified laptop mic across a room: low amplitude + slight DC bias + breath noise
    const buf = synthesizeHarmonicWave(293.665, sampleRate, 4096, 0.012, 0.04, 0.0012);
    const rms = computeRms(buf);
    expect(rms).toBeGreaterThan(0.004);
    expect(rms).toBeLessThan(0.02);

    const res = detectPitchYin(buf, sampleRate);
    expect(res).not.toBeNull();
    expect(Math.abs(centsBetween(res!.frequencyHz, 293.665))).toBeLessThan(3.0);
  });

  it('returns null for silence below noise gate', () => {
    const silence = new Float32Array(2048);
    expect(detectPitchYin(silence, sampleRate)).toBeNull();
  });
});
