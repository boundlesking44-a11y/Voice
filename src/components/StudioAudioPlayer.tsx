import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Loader2,
} from 'lucide-react';
import {
  convertWavBufferToMp3Blob,
  formatDuration,
  parseWavBuffer,
  triggerBlobDownload,
} from '../utils/audioProcessor';

export interface PlayerTrack {
  label: string;
  wavBuffer: ArrayBuffer;
  filenameBase: string;
}

interface StudioAudioPlayerProps {
  tracks: PlayerTrack[]; // Usually [mergedTrack] or individual chunk tracks
  activeTrackIndex: number;
  onSelectTrack: (index: number) => void;
  mode: 'merged' | 'chunks';
  onModeChange?: (mode: 'merged' | 'chunks') => void;
  hasMerged: boolean;
  hasChunks: boolean;
  uiLang: 'ru' | 'en';
}

export const StudioAudioPlayer: React.FC<StudioAudioPlayerProps> = ({
  tracks,
  activeTrackIndex,
  onSelectTrack,
  mode,
  onModeChange,
  hasMerged,
  hasChunks,
  uiLang,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.95);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [isEncodingMp3, setIsEncodingMp3] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const currentTrack = tracks[activeTrackIndex] ?? tracks[0] ?? null;

  const objectUrl = useMemo(() => {
    if (!currentTrack) return null;
    const blob = new Blob([currentTrack.wavBuffer], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  }, [currentTrack]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  // Compute waveform peaks from WAV PCM data
  const peaks = useMemo(() => {
    if (!currentTrack) return [];
    try {
      const parsed = parseWavBuffer(currentTrack.wavBuffer);
      const samples = new Int16Array(
        parsed.pcmData.buffer,
        parsed.pcmData.byteOffset,
        Math.floor(parsed.pcmData.byteLength / 2)
      );
      const barCount = 96;
      const step = Math.max(1, Math.floor(samples.length / barCount));
      const out: number[] = [];
      for (let i = 0; i < barCount; i++) {
        let maxAbs = 0;
        const start = i * step;
        const end = Math.min(samples.length, start + step);
        const stride = Math.max(1, Math.floor((end - start) / 40));
        for (let j = start; j < end; j += stride) {
          const val = Math.abs(samples[j]) / 32768;
          if (val > maxAbs) maxAbs = val;
        }
        out.push(Math.max(0.06, Math.min(1, maxAbs)));
      }
      return out;
    } catch {
      return [];
    }
  }, [currentTrack]);

  // Draw waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);
    if (peaks.length === 0) return;

    const progress = duration > 0 ? currentTime / duration : 0;
    const gap = 2;
    const barWidth = Math.max(2, (width - gap * (peaks.length - 1)) / peaks.length);

    peaks.forEach((peak, idx) => {
      const x = idx * (barWidth + gap);
      const barHeight = Math.max(4, peak * (height - 8));
      const y = (height - barHeight) / 2;
      const ratio = idx / peaks.length;
      ctx.fillStyle = ratio <= progress ? '#F59E0B' : 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 1.5);
      ctx.fill();
    });
  }, [peaks, currentTime, duration]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
    }
  }, [objectUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        audio.playbackRate = playbackRate;
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const seekBy = (deltaSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(0, Math.min(duration || 0, audio.currentTime + deltaSec));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleCanvasSeek = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio || !duration) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = ratio * duration;
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const handleDownloadWav = () => {
    if (!currentTrack) return;
    setExportError(null);
    const blob = new Blob([currentTrack.wavBuffer], { type: 'audio/wav' });
    triggerBlobDownload(blob, `${currentTrack.filenameBase}.wav`);
  };

  const handleDownloadMp3 = async () => {
    if (!currentTrack) return;
    setExportError(null);
    setIsEncodingMp3(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const mp3Blob = convertWavBufferToMp3Blob(currentTrack.wavBuffer, 192);
      triggerBlobDownload(mp3Blob, `${currentTrack.filenameBase}.mp3`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'MP3 encoding failed.');
    } finally {
      setIsEncodingMp3(false);
    }
  };

  if (!currentTrack) {
    return (
      <div className="rounded-xl border border-white/8 bg-[#111318] p-5 text-sm text-zinc-400">
        {uiLang === 'ru'
          ? 'Сгенерируйте хотя бы один фрагмент, чтобы активировать студийный плеер и экспорт WAV / MP3.'
          : 'Generate at least one audio chunk to enable the studio player and WAV / MP3 export.'}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#111318] p-5 space-y-4">
      <audio
        ref={audioRef}
        src={objectUrl ?? undefined}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setIsPlaying(false);
          if (mode === 'chunks' && activeTrackIndex < tracks.length - 1) {
            onSelectTrack(activeTrackIndex + 1);
          }
        }}
      />

      {/* Top row: Mode switch + Active track label + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {onModeChange && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#090A0D] border border-white/8">
              <button
                type="button"
                disabled={!hasMerged}
                onClick={() => onModeChange('merged')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'merged'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-40'
                }`}
              >
                {uiLang === 'ru' ? 'Объединённое аудио' : 'Merged Audio'}
              </button>
              <button
                type="button"
                disabled={!hasChunks}
                onClick={() => onModeChange('chunks')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'chunks'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-40'
                }`}
              >
                {uiLang === 'ru' ? 'По фрагментам' : 'Individual Chunks'}
              </button>
            </div>
          )}
          <span className="text-sm font-medium text-zinc-200 truncate max-w-md">
            {currentTrack.label}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadWav}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/12 bg-[#171A21] hover:bg-[#1E222B] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            WAV
          </button>
          <button
            type="button"
            disabled={isEncodingMp3}
            onClick={handleDownloadMp3}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isEncodingMp3 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            MP3
          </button>
        </div>
      </div>

      {/* Interactive Waveform Seekbar */}
      <div className="space-y-1.5">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasSeek}
          className="w-full h-14 rounded-lg bg-[#090A0D] border border-white/6 cursor-pointer"
          title={uiLang === 'ru' ? 'Нажмите для перемотки' : 'Click to seek'}
        />
        <div className="flex items-center justify-between text-xs text-zinc-400 font-mono-tabular">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Transport + Speed + Volume */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-2">
          {tracks.length > 1 && (
            <button
              type="button"
              disabled={activeTrackIndex <= 0}
              onClick={() => onSelectTrack(Math.max(0, activeTrackIndex - 1))}
              className="p-2 rounded-lg border border-white/8 bg-[#171A21] hover:bg-[#1F242E] text-zinc-300 disabled:opacity-35 transition-colors"
              aria-label="Previous chunk"
            >
              <SkipBack className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => seekBy(-10)}
            className="p-2 rounded-lg border border-white/8 bg-[#171A21] hover:bg-[#1F242E] text-zinc-300 transition-colors"
            title="-10s"
            aria-label="Rewind 10 seconds"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors shrink-0"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => seekBy(10)}
            className="p-2 rounded-lg border border-white/8 bg-[#171A21] hover:bg-[#1F242E] text-zinc-300 transition-colors"
            title="+10s"
            aria-label="Forward 10 seconds"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          {tracks.length > 1 && (
            <button
              type="button"
              disabled={activeTrackIndex >= tracks.length - 1}
              onClick={() => onSelectTrack(Math.min(tracks.length - 1, activeTrackIndex + 1))}
              className="p-2 rounded-lg border border-white/8 bg-[#171A21] hover:bg-[#1F242E] text-zinc-300 disabled:opacity-35 transition-colors"
              aria-label="Next chunk"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Speed */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-zinc-500">
              {uiLang === 'ru' ? 'Скорость:' : 'Speed:'}
            </span>
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              className="bg-[#090A0D] border border-white/10 rounded-md px-2 py-1 text-xs text-zinc-200 font-mono-tabular focus:outline-none focus:border-amber-500"
            >
              <option value={0.75}>0.75x</option>
              <option value={0.9}>0.90x</option>
              <option value={1}>1.00x</option>
              <option value={1.15}>1.15x</option>
              <option value={1.3}>1.30x</option>
              <option value={1.5}>1.50x</option>
            </select>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMuted(!isMuted)}
              className="text-zinc-400 hover:text-zinc-200 transition-colors"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                setIsMuted(false);
                setVolume(Number(e.target.value));
              }}
              className="studio-range w-24"
              aria-label="Volume"
            />
          </div>
        </div>
      </div>

      {exportError && (
        <div className="text-xs text-red-400 bg-red-950/30 border border-red-500/20 rounded-lg px-3 py-2">
          {exportError}
        </div>
      )}
    </div>
  );
};
