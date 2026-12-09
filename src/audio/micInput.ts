import { computeRms, detectPitchYin, type PitchDetectionResult } from './pitchDetector';

export interface MicSession {
  sampleRate: number;
  deviceLabel: string;
  /** Read current microphone buffer, returning live RMS level (0..1) and detected pitch if periodic */
  poll: () => { rms: number; pitch: PitchDetectionResult | null };
  stop: () => void;
}

/**
 * Start a cross-browser live microphone capture session.
 *
 * Key reliability fixes for Chrome, Safari/iOS, Firefox, and Android:
 * 1. Creates AudioContext synchronously inside the click gesture BEFORE awaiting getUserMedia.
 * 2. Falls back to `{ audio: true }` if raw-audio constraints throw OverconstrainedError.
 * 3. Explicitly resumes AudioContext after stream acquisition.
 * 4. Connects AnalyserNode -> silent GainNode (gain = 0) -> ctx.destination so browsers
 *    never prune or zero-fill an unconnected analyser branch.
 */
export async function startMicSession(): Promise<MicSession> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Microphone API requires HTTPS or localhost.');
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  // Create & unlock AudioContext synchronously while still inside user gesture
  const ctx = new AudioCtx();
  const resumeEarly = ctx.resume().catch(() => {});

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
  } catch (err) {
    // Some mobile/USB mics reject strict false constraints; retry with generic audio
    if (
      err instanceof DOMException &&
      (err.name === 'OverconstrainedError' || err.name === 'TypeError')
    ) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } else {
      void ctx.close();
      throw err;
    }
  }

  await resumeEarly;
  if (ctx.state !== 'running') {
    await ctx.resume();
  }

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0;

  // Keep audio graph actively pulled without feeding back microphone audio to speakers
  const silentSink = ctx.createGain();
  silentSink.gain.value = 0;

  source.connect(analyser);
  analyser.connect(silentSink);
  silentSink.connect(ctx.destination);

  const buffer = new Float32Array(analyser.fftSize);
  const track = stream.getAudioTracks()[0];
  const deviceLabel = track?.label || 'Microphone';

  const poll = () => {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    analyser.getFloatTimeDomainData(buffer);
    const rms = computeRms(buffer);
    const pitch = detectPitchYin(buffer, ctx.sampleRate, {
      minRms: 0.003,
      threshold: 0.2,
      fallbackThreshold: 0.35,
    });
    return { rms, pitch };
  };

  const stop = () => {
    try {
      source.disconnect();
      analyser.disconnect();
      silentSink.disconnect();
    } catch {
      // ignore disconnect errors
    }
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  return {
    sampleRate: ctx.sampleRate,
    deviceLabel,
    poll,
    stop,
  };
}
