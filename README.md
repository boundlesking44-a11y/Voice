# NOCTIS VOICE STUDIO

**Personal AI Voice Generator** powered by the **Google Gemini Text-to-Speech API** (`@google/genai`), built for long-form storytelling, audiobooks, horror/mystery narrations, and **NOCTIS STORIES** YouTube productions.

- **No accounts, subscriptions, or third-party script uploads.** All projects, scripts, character presets, and audio files stay locally in your browser's IndexedDB.
- **Server-side Gemini API security.** All calls to Gemini TTS run through the Node.js / Express backend using `process.env.GEMINI_API_KEY`.

---

## Key Capabilities

1. **13 Supported Languages**
   - English (`en`), Русский (`ru`), हिन्दी (`hi`), 中文 (`zh` Mandarin), Français (`fr`), Deutsch (`de`), 日本語 (`ja`), 한국어 (`ko`), Português (`pt`), Español (`es` Mexican cadence), Қазақша (`kk` — with explicit quality advisory), ไทย (`th`), العربية (`ar`).
2. **3 Voice Categories & Verified Gemini Speakers**
   - **Male**: `Charon`, `Fenrir`, `Puck`
   - **Female**: `Kore`, `Zephyr`
   - **Unknown Creature**: Uses `gemini-3.8-flash-tts` Voice Design (`speechMetadata.style`) paired with an optional client-side Web Audio `OfflineAudioContext` DSP chain (pitch shift, chest resonance, dark chamber ambience, soft limiter) baked into both playback and exported files.
3. **10 Emotional Styles & Direction**
   - Neutral, Calm, Friendly, Dramatic, Sad, Joyful, Fearful, Mysterious, Sinister, Surprised + 3 intensity levels (`subtle`, `moderate`, `strong`) and pacing hints.
   - Transparently labels parameters not natively exposed in Gemini `speechConfig` (such as numeric pitch, which is handled by the local Studio DSP chain).
4. **Unlimited Long-Form Script Processing**
   - Smart paragraph, dialogue, and sentence-preserving text chunker (`src/utils/textChunker.ts`) — never truncates input text.
   - Sequential chunk generation with IndexedDB auto-save after each fragment, bounded retries on `429` / transient errors, resume from failed chunks, single-chunk regeneration, and seamless WAV/MP3 stitching.
5. **Characters, Multi-Language Batching & Studio Player**
   - Save reusable character profiles (`CHAR_01`, `CHAR_02`, `CHAR_03`).
   - Generate per-language audio exports (`story_ru.wav`, `story_en.wav`, `story_ja.wav`, etc.) without unsolicited auto-translation.
   - Interactive waveform canvas player with chunk navigation, playback speed (`0.75x–1.5x`), and lossless **WAV** + **MP3** (192kbps via `@breezystack/lamejs`) download.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Audio & Storage**: Web Audio API (`OfflineAudioContext`), `@breezystack/lamejs`, Browser IndexedDB
- **Backend**: Node.js (v22+), Express, `@google/genai` (`gemini-3.8-flash-lite-tts` & `gemini-3.8-flash-tts`)

---

## Getting Started (Local Setup)

### 1. Prerequisites
- Node.js **v20+** (Node v22+ recommended)
- A Google Gemini API Key from [Google AI Studio](https://aistudio.google.com/apikey)

### 2. Installation
```bash
git clone <your-repo-url>
cd noctis-voice-studio
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and insert your Gemini API key:
```bash
cp .env.example .env
```
Edit `.env`:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
APP_URL=http://localhost:3000
```
> **Never commit `.env` to GitHub.** `.gitignore` already excludes `.env*` while preserving `.env.example`.

### 4. Run in Development
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Production Build & Deployment

1. Build the frontend bundle:
   ```bash
   npm run build
   ```
2. Start the production server:
   ```bash
   NODE_ENV=production npm start
   ```
   *(Or deploy to Cloud Run / Railway / Render / Fly.io with `GEMINI_API_KEY` configured in your hosting provider's environment secrets and port `3000` exposed.)*

---

## Project Structure

```text
├── server.ts                        # Express + Vite + @google/genai TTS backend
├── .env.example                     # Environment variable template
├── .gitignore                       # Git exclusions (.env*, node_modules, dist)
├── index.html                       # HTML entry & typography fonts
├── src/
│   ├── App.tsx                      # Studio navigation & IndexedDB state
│   ├── index.css                    # Tailwind CSS v4 dark studio styles
│   ├── types/studio.ts              # Core TypeScript domain models
│   ├── data/
│   │   ├── catalog.ts               # 13 languages, 5 speakers, emotions, presets
│   │   └── i18n.ts                  # RU / EN UI copy
│   ├── services/
│   │   └── ttsClient.ts             # API client with bounded retries
│   ├── utils/
│   │   ├── textChunker.ts           # Paragraph/sentence-preserving splitter
│   │   ├── audioProcessor.ts        # WAV stitching, Creature DSP, MP3 encoder
│   │   └── indexedDb.ts             # Local IndexedDB persistence
│   └── components/
│       ├── StudioAudioPlayer.tsx    # Waveform player + WAV/MP3 export
│       ├── TextToSpeechView.tsx     # Main narration workspace
│       ├── VoiceLibraryView.tsx     # 13-language & speaker audition matrix
│       ├── CharactersView.tsx       # Saved character voice profiles
│       ├── MultiLanguageView.tsx    # Multi-language batch narration
│       ├── AudioHistoryView.tsx     # Local project & audio archive
│       └── SettingsView.tsx         # Chunking, retries & backup settings
```
