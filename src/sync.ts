import type { Cue } from "./parser";

const STEP_SEC = 0.05;

export interface SyncResult {
  shiftSeconds: number;
  correlation: number;
  part1Shift: number;
  part2Shift: number;
  driftSeconds: number;
  likelyMismatch: boolean;
}

function buildCueMask(cues: Cue[], nFrames: number): Float32Array {
  const m = new Float32Array(nFrames);
  for (const c of cues) {
    const i0 = Math.max(0, Math.floor(c.start / STEP_SEC));
    const i1 = Math.min(nFrames, Math.ceil(c.end / STEP_SEC));
    for (let i = i0; i < i1; i++) m[i] = 1;
  }
  return m;
}

function bestCorrelationLag(
  ref: Float32Array,
  test: Float32Array,
  maxLagSec = 25
): { shift: number; corr: number } {
  const len = Math.min(ref.length, test.length);
  if (len < 20) return { shift: 0, corr: 0 };

  let meanR = 0;
  let meanT = 0;
  for (let i = 0; i < len; i++) {
    meanR += ref[i];
    meanT += test[i];
  }
  meanR /= len;
  meanT /= len;

  const rZ = new Float32Array(len);
  const tZ = new Float32Array(len);
  let normR = 0;
  let normT = 0;
  for (let i = 0; i < len; i++) {
    const rv = ref[i] - meanR;
    const tv = test[i] - meanT;
    rZ[i] = rv;
    tZ[i] = tv;
    normR += rv * rv;
    normT += tv * tv;
  }
  const denom = Math.sqrt(normR) * Math.sqrt(normT) + 1e-9;
  const maxLag = Math.min(Math.floor(maxLagSec / STEP_SEC), Math.floor(len / 3));

  let bestL = 0;
  let bestCorr = -1;
  for (let l = -maxLag; l <= maxLag; l++) {
    let dot = 0;
    if (l >= 0) {
      const end = len - l;
      for (let i = 0; i < end; i++) dot += rZ[i + l] * tZ[i];
    } else {
      const shift = -l;
      const end = len - shift;
      for (let i = 0; i < end; i++) dot += rZ[i] * tZ[i + shift];
    }
    const corr = dot / denom;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestL = l;
    }
  }
  return {
    shift: Math.round(bestL * STEP_SEC * 1000) / 1000,
    corr: Math.round(bestCorr * 10000) / 10000,
  };
}

export function computeSubtitleSync(
  candidateCues: Cue[],
  reference: Cue[] | Float32Array,
  maxLagSec = 25
): SyncResult {
  const isAudio = reference instanceof Float32Array;
  let refSig: Float32Array;
  let nFrames: number;

  if (isAudio) {
    refSig = reference;
    nFrames = reference.length;
  } else {
    const maxEnd = Math.max(
      ...candidateCues.map((c) => c.end),
      ...reference.map((c) => c.end),
      60
    );
    nFrames = Math.ceil((maxEnd + 30) / STEP_SEC);
    refSig = buildCueMask(reference, nFrames);
  }

  const candSig = buildCueMask(candidateCues, nFrames);
  const full = bestCorrelationLag(refSig, candSig, maxLagSec);
  const mid = Math.floor(nFrames / 2);
  const p1 = bestCorrelationLag(refSig.subarray(0, mid), candSig.subarray(0, mid), maxLagSec);
  const p2 = bestCorrelationLag(refSig.subarray(mid), candSig.subarray(mid), maxLagSec);

  const driftSeconds = Math.round((p2.shift - p1.shift) * 1000) / 1000;
  const threshold = isAudio ? 0.12 : 0.25;

  return {
    shiftSeconds: full.shift,
    correlation: full.corr,
    part1Shift: p1.shift,
    part2Shift: p2.shift,
    driftSeconds,
    likelyMismatch: full.corr < threshold,
  };
}

export function applyShift(cues: Cue[], shiftSeconds: number): Cue[] {
  return cues.map((c) => {
    const start = Math.max(0, Math.round((c.start + shiftSeconds) * 1000) / 1000);
    const end = Math.max(start + 0.1, Math.round((c.end + shiftSeconds) * 1000) / 1000);
    return { ...c, start, end };
  });
}

export async function extractAudioActivity(streamUrl: string): Promise<Float32Array | null> {
  try {
    const proc = Bun.spawn(
      [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        streamUrl,
        "-map",
        "0:a:0",
        "-ac",
        "1",
        "-ar",
        "8000",
        "-f",
        "s16le",
        "pipe:1",
      ],
      { stdout: "pipe", stderr: "pipe" }
    );
    const buf = await new Response(proc.stdout).arrayBuffer();
    const code = await proc.exited;
    if (code !== 0 || buf.byteLength < 8000 * 2 * 10) return null;

    const samples = new Int16Array(buf);
    const hop = Math.floor(8000 * STEP_SEC);
    const nFrames = Math.floor(samples.length / hop);
    const logE = new Float32Array(nFrames);

    for (let f = 0; f < nFrames; f++) {
      let sumSq = 0;
      const base = f * hop;
      for (let j = 0; j < hop; j++) {
        const s = samples[base + j];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / hop + 1e-8);
      logE[f] = Math.log10(rms + 1);
    }

    const sorted = Float32Array.from(logE).sort();
    const med = sorted[Math.floor(sorted.length / 2)];
    const act = new Float32Array(nFrames);
    for (let i = 0; i < nFrames; i++) {
      act[i] = logE[i] > med + 0.15 ? 1 : 0;
    }
    return act;
  } catch {
    return null;
  }
}
