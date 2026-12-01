import { Mp3Encoder } from '@breezystack/lamejs';
import type { CreatureDspConfig } from '../types/studio';

export interface ParsedWav {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  pcmData: Uint8Array;
}

/**
 * Parses a RIFF/WAVE ArrayBuffer cleanly by scanning subchunks for fmt and data.
 */
export function parseWavBuffer(buffer: ArrayBuffer): ParsedWav {
  const view = new DataView(buffer);
  if (buffer.byteLength < 44) {
    throw new Error('Invalid WAV buffer: too small.');
  }

  const riff = readAscii(view, 0, 4);
  const wave = readAscii(view, 8, 4);
  if (riff !== 'RIFF' || wave !== 'WAVE') {
    throw new Error('Invalid WAV buffer: missing RIFF/WAVE header.');
  }

  let sampleRate = 24000;
  let channels = 1;
  let bitsPerSample = 16;
  let pcmOffset = 44;
  let pcmLength = buffer.byteLength - 44;

  let offset = 12;
  while (offset + 8 <= buffer.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;

    if (chunkId === 'fmt ') {
      channels = view.getUint16(dataStart + 2, true) || 1;
      sampleRate = view.getUint32(dataStart + 4, true) || 24000;
      bitsPerSample = view.getUint16(dataStart + 14, true) || 16;
    } else if (chunkId === 'data') {
      pcmOffset = dataStart;
      pcmLength = Math.min(chunkSize, buffer.byteLength - dataStart);
      break;
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  return {
    sampleRate,
    channels,
    bitsPerSample,
    pcmData: new Uint8Array(buffer, pcmOffset, pcmLength),
  };
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

export function createWavHeader(
  pcmByteLength: number,
  sampleRate: number = 24000,
  channels: number = 1,
  bitsPerSample: number = 16
): ArrayBuffer {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const blockAlign = channels * (bitsPerSample / 8);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + pcmByteLength, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, pcmByteLength, true);

  return header;
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Merges multiple WAV ArrayBuffers into one seamless WAV ArrayBuffer with optional inter-chunk silence.
 */
export function mergeWavBuffers(
  wavBuffers: ArrayBuffer[],
  silenceMs: number = 300
): ArrayBuffer {
  if (wavBuffers.length === 0) {
    return createWavHeader(0, 24000, 1, 16);
  }

  const parsedList = wavBuffers.map(parseWavBuffer);
  const sampleRate = parsedList[0].sampleRate;
  const channels = parsedList[0].channels;
  const bitsPerSample = parsedList[0].bitsPerSample;
  const bytesPerSample = bitsPerSample / 8;

  const silenceSamples = Math.max(0, Math.round((sampleRate * silenceMs) / 1000));
  const silenceByteLength = silenceSamples * channels * bytesPerSample;

  let totalPcmBytes = 0;
  for (let i = 0; i < parsedList.length; i++) {
    totalPcmBytes += parsedList[i].pcmData.byteLength;
    if (i < parsedList.length - 1) {
      totalPcmBytes += silenceByteLength;
    }
  }

  const header = createWavHeader(totalPcmBytes, sampleRate, channels, bitsPerSample);
  const output = new Uint8Array(44 + totalPcmBytes);
  output.set(new Uint8Array(header), 0);

  let writePos = 44;
  for (let i = 0; i < parsedList.length; i++) {
    const pcm = parsedList[i].pcmData;
    output.set(pcm, writePos);
    writePos += pcm.byteLength;
    if (i < parsedList.length - 1 && silenceByteLength > 0) {
      // Zero-filled silence already in Uint8Array
      writePos += silenceByteLength;
    }
  }

  return output.buffer;
}

/**
 * Applies optional Web Audio API OfflineAudioContext DSP chain for the Unknown Creature profile
 * (controlled pitch shift, chest formant resonance, dark chamber tail, soft limiter)
 * and outputs a clean 16-bit mono WAV ArrayBuffer.
 */
export async function applyCreatureDspToWav(
  wavBuffer: ArrayBuffer,
  dsp: CreatureDspConfig
): Promise<ArrayBuffer> {
  if (!dsp.enabled) {
    return wavBuffer;
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tempCtx = new AudioCtx();
  const decoded = await tempCtx.decodeAudioData(wavBuffer.slice(0));
  await tempCtx.close();

  const pitchFactor = Math.pow(2, dsp.pitchSemitones / 12);
  const reverbTailSec = dsp.ambience > 5 ? 0.9 : 0.1;
  const targetSampleRate = decoded.sampleRate;
  const outLength = Math.ceil((decoded.length / pitchFactor) + targetSampleRate * reverbTailSec);

  const offline = new OfflineAudioContext(1, outLength, targetSampleRate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.playbackRate.value = pitchFactor;

  // Low chest resonance boost (145 Hz) + crispness presence without harshness
  const lowShelf = offline.createBiquadFilter();
  lowShelf.type = 'peaking';
  lowShelf.frequency.value = 145;
  lowShelf.Q.value = 1.1;
  lowShelf.gain.value = (dsp.resonance / 100) * 6.5;

  // Tame high screech frequencies above 5.2kHz
  const highRollOff = offline.createBiquadFilter();
  highRollOff.type = 'lowpass';
  highRollOff.frequency.value = 5400;
  highRollOff.Q.value = 0.7;

  // Subtle dark hall reverb via synthesized impulse response
  const dryGain = offline.createGain();
  const wetGain = offline.createGain();
  const wetAmount = (dsp.ambience / 100) * 0.28;
  dryGain.gain.value = 1.0 - wetAmount * 0.25;
  wetGain.gain.value = wetAmount;

  const convolver = offline.createConvolver();
  convolver.buffer = createDarkRoomImpulse(offline, targetSampleRate, 0.85);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.18;

  source.connect(lowShelf);
  lowShelf.connect(highRollOff);

  highRollOff.connect(dryGain);
  dryGain.connect(compressor);

  if (dsp.ambience > 2) {
    highRollOff.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(compressor);
  }

  compressor.connect(offline.destination);
  source.start(0);

  const rendered = await offline.startRendering();
  return audioBufferToWav(rendered);
}

function createDarkRoomImpulse(
  ctx: OfflineAudioContext,
  sampleRate: number,
  durationSec: number
): AudioBuffer {
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(1, length, sampleRate);
  const data = impulse.getChannelData(0);

  let lp = 0;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    const envelope = Math.pow(1 - t, 3.2);
    const white = Math.random() * 2 - 1;
    // Simple 1-pole low-pass to keep reverb dark and warm
    lp = lp * 0.75 + white * 0.25;
    data[i] = lp * envelope;
  }

  return impulse;
}

function audioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const sampleRate = buffer.sampleRate;
  const channel = buffer.getChannelData(0);
  const pcmBytes = channel.length * 2;
  const header = createWavHeader(pcmBytes, sampleRate, 1, 16);
  const out = new Uint8Array(44 + pcmBytes);
  out.set(new Uint8Array(header), 0);

  const view = new DataView(out.buffer);
  let offset = 44;
  for (let i = 0; i < channel.length; i++) {
    const clamped = Math.max(-1, Math.min(1, channel[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }
  return out.buffer;
}

/**
 * Converts a WAV ArrayBuffer (16-bit mono/stereo PCM) into a genuine MP3 Blob using @breezystack/lamejs.
 */
export function convertWavBufferToMp3Blob(wavBuffer: ArrayBuffer, kbps: number = 192): Blob {
  const parsed = parseWavBuffer(wavBuffer);
  if (parsed.bitsPerSample !== 16) {
    throw new Error('MP3 conversion supports 16-bit PCM WAV.');
  }

  const samples = new Int16Array(
    parsed.pcmData.buffer,
    parsed.pcmData.byteOffset,
    Math.floor(parsed.pcmData.byteLength / 2)
  );

  const mp3Encoder = new Mp3Encoder(parsed.channels, parsed.sampleRate, kbps);
  const blockSize = 1152;
  const mp3Parts: Uint8Array[] = [];

  if (parsed.channels === 1) {
    for (let i = 0; i < samples.length; i += blockSize) {
      const chunk = samples.subarray(i, i + blockSize);
      const mp3Buf = mp3Encoder.encodeBuffer(chunk);
      if (mp3Buf.length > 0) {
        mp3Parts.push(new Uint8Array(mp3Buf));
      }
    }
  } else {
    // Deinterleave stereo if ever encountered
    const half = Math.floor(samples.length / 2);
    const left = new Int16Array(half);
    const right = new Int16Array(half);
    for (let i = 0; i < half; i++) {
      left[i] = samples[i * 2];
      right[i] = samples[i * 2 + 1];
    }
    for (let i = 0; i < half; i += blockSize) {
      const lChunk = left.subarray(i, i + blockSize);
      const rChunk = right.subarray(i, i + blockSize);
      const mp3Buf = mp3Encoder.encodeBuffer(lChunk, rChunk);
      if (mp3Buf.length > 0) {
        mp3Parts.push(new Uint8Array(mp3Buf));
      }
    }
  }

  const flushed = mp3Encoder.flush();
  if (flushed.length > 0) {
    mp3Parts.push(new Uint8Array(flushed));
  }

  return new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
