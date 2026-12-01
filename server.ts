import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
]);

const ALLOWED_SPEAKERS = new Set([
  'Charon',
  'Fenrir',
  'Puck',
  'Kore',
  'Zephyr',
]);

const LANGUAGE_STYLE_HINTS: Record<string, string> = {
  en: 'English narration with natural, clear cinematic pronunciation',
  ru: 'Russian narration with natural literary pronunciation and accurate word stress',
  hi: 'Hindi narration with clear, natural pronunciation',
  zh: 'Standard Mandarin Chinese (Putonghua) with accurate tones and smooth cadence',
  fr: 'French narration with natural Parisian phrasing and fluid liaison',
  de: 'German narration with clear standard pronunciation and balanced cadence',
  ja: 'Japanese narration with natural pitch accent and calm storytelling cadence',
  ko: 'Korean narration with natural Seoul standard pronunciation and smooth flow',
  pt: 'Portuguese narration with warm, natural phrasing',
  es: 'Mexican Spanish accent (es-MX) with natural Latin American pronunciation and cadence',
  kk: 'Kazakh narration — articulate every Kazakh syllable and vowel harmony carefully and slowly',
  th: 'Thai narration with careful tonal accuracy and clear spacing',
  ar: 'Modern Standard Arabic with clear articulation and measured phrasing',
};

const EMOTION_STYLE_MAP: Record<string, string> = {
  neutral: 'neutral, poised, balanced storytelling tone',
  calm: 'calm, soothing, relaxed audiobook delivery',
  friendly: 'warm, approachable, engaging narrative tone',
  dramatic: 'dramatic, cinematic, emotionally resonant performance',
  sad: 'melancholic, gentle, sorrowful emotional weight',
  joyful: 'bright, warm, genuinely uplifting tone',
  fearful: 'tense, anxious, slightly breathless delivery conveying fear',
  mysterious: 'mysterious, hushed, intriguing nocturnal narration',
  sinister: 'dark, ominous, chillingly composed menacing delivery',
  surprised: 'astonished, expressive, intrigued delivery',
};

const INTENSITY_MODIFIER: Record<string, string> = {
  subtle: 'subtle and restrained',
  moderate: 'balanced and natural',
  strong: 'deeply expressive and pronounced',
};

const SPEED_STYLE_MAP: Record<string, string> = {
  very_slow: 'Speak at a very slow, lingering, deliberate storytelling pace.',
  slow: 'Speak at a measured, slightly unhurried narrative pace.',
  normal: 'Speak at a steady, natural conversational pace.',
  brisk: 'Speak at a slightly brisk, engaging pace.',
  fast: 'Speak at an urgent, rapid narrative pace.',
};

interface TtsGenerateBody {
  text?: unknown;
  language?: unknown;
  category?: unknown;
  speaker?: unknown;
  model?: unknown;
  emotion?: unknown;
  intensity?: unknown;
  speedPreset?: unknown;
  customInstructions?: unknown;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey === 'your_api_key_here') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSpeechStyle(body: {
  language: string;
  category: string;
  emotion: string;
  intensity: string;
  speedPreset: string;
  customInstructions: string;
}): string {
  const parts: string[] = [];

  const langHint = LANGUAGE_STYLE_HINTS[body.language];
  if (langHint) {
    parts.push(langHint);
  }

  if (body.category === 'male') {
    parts.push(
      'Pleasant, clear, confident male storyteller voice suitable for long listening; natural intonation, never robotic or overly boomy'
    );
  } else if (body.category === 'female') {
    parts.push(
      'Warm, smooth, professional female audiobook narrator voice; comfortable for extended listening, gentle and articulate, never shrill'
    );
  } else if (body.category === 'creature') {
    parts.push(
      'Unique non-human ancient intelligent creature voice: mysterious otherworldly timbre, subtle deep chest resonance, soft controlled gravelly rasp, unusual yet completely intelligible diction; eerie and atmospheric without harsh screeching or painful distortion'
    );
  }

  const emotionDesc = EMOTION_STYLE_MAP[body.emotion] ?? EMOTION_STYLE_MAP.neutral;
  const intensityDesc = INTENSITY_MODIFIER[body.intensity] ?? INTENSITY_MODIFIER.moderate;
  parts.push(`Emotional tone: ${intensityDesc}, ${emotionDesc}`);

  const speedDesc = SPEED_STYLE_MAP[body.speedPreset] ?? SPEED_STYLE_MAP.normal;
  parts.push(speedDesc);

  if (body.customInstructions.trim()) {
    parts.push(`Direction: ${body.customInstructions.trim().slice(0, 400)}`);
  }

  return parts.join('. ');
}

function parseWavDurationSeconds(wavBuffer: Buffer): number {
  // Standard 24kHz mono 16-bit PCM WAV has 44-byte header -> 48000 bytes/sec
  if (wavBuffer.length <= 44) return 0;
  try {
    const sampleRate = wavBuffer.readUInt32LE(24) || 24000;
    const channels = wavBuffer.readUInt16LE(22) || 1;
    const bitsPerSample = wavBuffer.readUInt16LE(34) || 16;
    const byteRate = sampleRate * channels * (bitsPerSample / 8);
    if (byteRate <= 0) return 0;
    return Number(((wavBuffer.length - 44) / byteRate).toFixed(2));
  } catch {
    return Number(((wavBuffer.length - 44) / 48000).toFixed(2));
  }
}

function classifyGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('unauthorized')
  ) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message:
        'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in your environment or Settings > Secrets.',
      retryable: false,
    };
  }

  if (
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('429') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMIT_OR_QUOTA',
      message:
        'Gemini API rate limit or quota exceeded (429 RESOURCE_EXHAUSTED). Pause briefly, check billing/credits, and resume from the saved chunk.',
      retryable: true,
    };
  }

  if (lower.includes('404') || lower.includes('not_found') || lower.includes('not found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Requested TTS model or endpoint was not found: ${rawMessage}`,
      retryable: false,
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('unavailable') ||
    lower.includes('timeout') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed')
  ) {
    return {
      status: 502,
      code: 'TRANSIENT_UPSTREAM_ERROR',
      message: `Temporary Gemini API error: ${rawMessage}`,
      retryable: true,
    };
  }

  return {
    status: 500,
    code: 'TTS_GENERATION_FAILED',
    message: rawMessage || 'Failed to generate speech with Gemini TTS.',
    retryable: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const client = getGenAIClient();
    res.json({
      ok: true,
      hasApiKey: Boolean(client),
      models: Array.from(ALLOWED_MODELS),
      speakers: Array.from(ALLOWED_SPEAKERS),
    });
  });

  app.post('/api/tts/generate', async (req: Request, res: Response) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_API_KEY_MISSING',
        retryable: false,
        error:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in .env (for local run) or Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as TtsGenerateBody;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        retryable: false,
        error: 'Text input is required.',
      });
      return;
    }

    if (text.length > 5000) {
      res.status(400).json({
        code: 'CHUNK_TOO_LARGE',
        retryable: false,
        error:
          'Single TTS request exceeds 5000 characters. Split long scripts into chunks before sending.',
      });
      return;
    }

    const language = typeof body.language === 'string' && body.language in LANGUAGE_STYLE_HINTS
      ? body.language
      : 'en';

    const category =
      body.category === 'male' || body.category === 'female' || body.category === 'creature'
        ? body.category
        : 'male';

    const speaker =
      typeof body.speaker === 'string' && ALLOWED_SPEAKERS.has(body.speaker)
        ? body.speaker
        : category === 'female'
          ? 'Kore'
          : 'Charon';

    const requestedModel =
      typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
        ? body.model
        : category === 'creature'
          ? 'gemini-3.8-flash-tts'
          : 'gemini-3.8-flash-lite-tts';

    const emotion = typeof body.emotion === 'string' ? body.emotion : 'neutral';
    const intensity = typeof body.intensity === 'string' ? body.intensity : 'moderate';
    const speedPreset = typeof body.speedPreset === 'string' ? body.speedPreset : 'normal';
    const customInstructions =
      typeof body.customInstructions === 'string' ? body.customInstructions : '';

    const style = buildSpeechStyle({
      language,
      category,
      emotion,
      intensity,
      speedPreset,
      customInstructions,
    });

    try {
      const response = await ai.models.generateContent({
        model: requestedModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: speaker,
              },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const base64Audio = part?.inlineData?.data;
      const mimeType = part?.inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        const finishReason = response.candidates?.[0]?.finishReason;
        res.status(422).json({
          code: 'EMPTY_AUDIO_RESPONSE',
          retryable: false,
          error: finishReason
            ? `Gemini returned no audio (finishReason: ${finishReason}). Try adjusting text or style instructions.`
            : 'Gemini returned an empty audio response. Try rephrasing or shortening the fragment.',
        });
        return;
      }

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      const durationSec = parseWavDurationSeconds(wavBuffer);

      res.json({
        audioBase64: base64Audio,
        mimeType,
        model: requestedModel,
        speaker,
        durationSec,
        bytes: wavBuffer.length,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({
        code: classified.code,
        retryable: classified.retryable,
        error: classified.message,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOCTIS VOICE STUDIO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NOCTIS VOICE STUDIO server:', err);
  process.exit(1);
});
