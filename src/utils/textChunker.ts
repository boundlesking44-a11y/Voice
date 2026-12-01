export interface TextChunkDraft {
  index: number;
  text: string;
  charCount: number;
}

const SENTENCE_TERMINATORS = /([.!?…।。！？؟]+(?:["'»”’)\]]+)?)(?:\s+|$)/g;

/**
 * Splits arbitrarily long scripts into TTS-friendly chunks while preserving:
 * - Paragraphs
 * - Dialogue lines
 * - Complete sentences and natural pauses
 * Never truncates input text.
 */
export function splitScriptIntoChunks(
  rawText: string,
  maxChunkChars: number = 1400
): TextChunkDraft[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const safeLimit = Math.max(300, Math.min(4000, maxChunkChars));
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  for (const paragraph of paragraphs) {
    // If paragraph fits inside current chunk with separator
    const sep = current ? '\n\n' : '';
    if (current.length + sep.length + paragraph.length <= safeLimit) {
      current += sep + paragraph;
      continue;
    }

    // If paragraph alone fits inside a fresh chunk
    if (paragraph.length <= safeLimit) {
      pushCurrent();
      current = paragraph;
      continue;
    }

    // Otherwise split paragraph by lines (preserving dialogue turns) then sentences
    const lines = paragraph
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      const lineSep = current ? '\n' : '';
      if (current.length + lineSep.length + line.length <= safeLimit) {
        current += lineSep + line;
        continue;
      }

      if (line.length <= safeLimit) {
        pushCurrent();
        current = line;
        continue;
      }

      // Split long line into complete sentences
      const sentences = extractSentences(line);
      for (const sentence of sentences) {
        const sSep = current ? ' ' : '';
        if (current.length + sSep.length + sentence.length <= safeLimit) {
          current += sSep + sentence;
          continue;
        }

        if (sentence.length <= safeLimit) {
          pushCurrent();
          current = sentence;
          continue;
        }

        // Last resort: split overly long single sentence on clause punctuation or spaces
        pushCurrent();
        const subParts = splitOversizedSentence(sentence, safeLimit);
        for (const sub of subParts) {
          const subSep = current ? ' ' : '';
          if (current.length + subSep.length + sub.length <= safeLimit) {
            current += subSep + sub;
          } else {
            pushCurrent();
            current = sub;
          }
        }
      }
    }
  }

  pushCurrent();

  return chunks.map((text, index) => ({
    index,
    text,
    charCount: text.length,
  }));
}

function extractSentences(text: string): string[] {
  const results: string[] = [];
  let lastIndex = 0;
  SENTENCE_TERMINATORS.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = SENTENCE_TERMINATORS.exec(text)) !== null) {
    const endPos = match.index + match[1].length;
    const slice = text.slice(lastIndex, endPos).trim();
    if (slice) results.push(slice);
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex).trim();
    if (tail) results.push(tail);
  }

  return results.length > 0 ? results : [text];
}

function splitOversizedSentence(sentence: string, limit: number): string[] {
  const clauses = sentence.split(/(?<=[,;:\-—])\s+/);
  const out: string[] = [];
  let buf = '';

  for (const clause of clauses) {
    if (clause.length > limit) {
      if (buf) {
        out.push(buf.trim());
        buf = '';
      }
      // Hard word-boundary split if a single clause exceeds limit
      const words = clause.split(/\s+/);
      let wordBuf = '';
      for (const word of words) {
        if ((wordBuf ? wordBuf.length + 1 : 0) + word.length <= limit) {
          wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
        } else {
          if (wordBuf) out.push(wordBuf);
          // If a single token (e.g., CJK text without spaces) exceeds limit
          if (word.length > limit) {
            for (let i = 0; i < word.length; i += limit) {
              out.push(word.slice(i, i + limit));
            }
            wordBuf = '';
          } else {
            wordBuf = word;
          }
        }
      }
      if (wordBuf) out.push(wordBuf);
    } else if ((buf ? buf.length + 1 : 0) + clause.length <= limit) {
      buf = buf ? `${buf} ${clause}` : clause;
    } else {
      if (buf) out.push(buf.trim());
      buf = clause;
    }
  }

  if (buf.trim()) out.push(buf.trim());
  return out;
}

export function estimateWordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateAudioSeconds(charCount: number): number {
  // Average storytelling speech ~13.5 chars/sec
  return Math.round(charCount / 13.5);
}
