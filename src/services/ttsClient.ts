import type { VoiceSettings } from '../types/studio';
import { base64ToArrayBuffer } from '../utils/audioProcessor';

export interface ServerHealth {
  ok: boolean;
  hasApiKey: boolean;
  models: string[];
  speakers: string[];
}

export interface GeneratedAudioResult {
  wavBuffer: ArrayBuffer;
  durationSec: number;
  model: string;
  speaker: string;
  bytes: number;
}

export class TtsApiError extends Error {
  code: string;
  status: number;
  retryable: boolean;

  constructor(message: string, code: string, status: number, retryable: boolean) {
    super(message);
    this.name = 'TtsApiError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export async function checkServerHealth(): Promise<ServerHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json();
}

export async function generateSpeechChunk(
  text: string,
  settings: VoiceSettings,
  options?: {
    maxRetries?: number;
    signal?: AbortSignal;
    onRetryAttempt?: (attempt: number, delayMs: number, reason: string) => void;
  }
): Promise<GeneratedAudioResult> {
  const maxRetries = Math.max(0, Math.min(4, options?.maxRetries ?? 2));
  let attempt = 0;

  while (true) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    try {
      const res = await fetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: options?.signal,
        body: JSON.stringify({
          text,
          language: settings.language,
          category: settings.category,
          speaker: settings.speaker,
          model: settings.model,
          emotion: settings.emotion,
          intensity: settings.intensity,
          speedPreset: settings.speedPreset,
          customInstructions: settings.customInstructions,
        }),
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const apiErr = new TtsApiError(
          payload.error || `Request failed with status ${res.status}`,
          payload.code || 'HTTP_ERROR',
          res.status,
          Boolean(payload.retryable)
        );

        if (apiErr.retryable && attempt < maxRetries) {
          attempt += 1;
          const delayMs = Math.min(12000, 1500 * Math.pow(2, attempt - 1));
          options?.onRetryAttempt?.(attempt, delayMs, apiErr.message);
          await sleep(delayMs, options?.signal);
          continue;
        }

        throw apiErr;
      }

      const wavBuffer = base64ToArrayBuffer(payload.audioBase64);
      return {
        wavBuffer,
        durationSec: payload.durationSec ?? 0,
        model: payload.model,
        speaker: payload.speaker,
        bytes: payload.bytes ?? wavBuffer.byteLength,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof TtsApiError) {
        throw err;
      }
      // Network error
      if (attempt < maxRetries) {
        attempt += 1;
        const delayMs = Math.min(10000, 1200 * Math.pow(2, attempt - 1));
        options?.onRetryAttempt?.(
          attempt,
          delayMs,
          err instanceof Error ? err.message : 'Network error'
        );
        await sleep(delayMs, options?.signal);
        continue;
      }
      throw new TtsApiError(
        err instanceof Error ? err.message : 'Network request failed.',
        'NETWORK_ERROR',
        0,
        true
      );
    }
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
