import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  Star,
  Calendar,
  Clock,
  X,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Loader2,
  Music2,
  Music,
  Pencil,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import {
  fetchAlbumTracksWithSource,
  type ItunesTrackPreview,
  type TrackSource,
} from '../lib/itunes';
import {
  getSavedMutePref,
  getSavedVolumePref,
  saveMutePref,
  saveVolumePref,
} from '../lib/audioPrefs';
import ViewingPlatformButtons from './ViewingPlatformButtons';
import RecommendationsPanel from './RecommendationsPanel';

export interface AlbumDetailModalProps {
  album: AlbumEntry | null;
  onClose: () => void;
  onEdit?: (album: AlbumEntry) => void;
  accentColor?: string;
  rank?: number;
  allAlbums?: AlbumEntry[];
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  index?: number;
  total?: number;
}

function formatSnippetTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function formatTrackDuration(ms?: number): string {
  if (!ms || ms <= 0) return '';
  return formatSnippetTime(ms / 1000);
}

function generateGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash % 360);
  const h2 = (h1 + 120) % 360;
  return `linear-gradient(135deg, hsl(${h1},70%,30%), hsl(${h2},80%,20%))`;
}

function ratingColor(rating: number): string {
  if (rating >= 9) return '#bc13fe';
  if (rating >= 8) return '#3b82f6';
  if (rating >= 7) return '#06b6d4';
  if (rating >= 6) return '#22c55e';
  if (rating >= 5) return '#f59e0b';
  return '#ef4444';
}

/**
 * Unified site-wide album detail modal.
 * Displays full album metadata, auto-plays a 30s iTunes preview of Track 1,
 * lets the user switch between any track in the album's tracklist, and
 * persists volume/mute preferences in localStorage.
 */
export default function AlbumDetailModal({
  album,
  onClose,
  onEdit,
  accentColor = 'var(--accent-primary)',
  rank,
  allAlbums,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  index,
  total,
}: AlbumDetailModalProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [tracks, setTracks] = useState<ItunesTrackPreview[]>([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [tracksUnavailable, setTracksUnavailable] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => getSavedMutePref());
  const [volume, setVolume] = useState<number>(() => getSavedVolumePref());
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [preferredSource, setPreferredSource] = useState<TrackSource | undefined>(undefined);
  const [activeSource, setActiveSource] = useState<TrackSource | 'none'>('none');

  const activeTrack = tracks[activeTrackIndex] ?? null;

  // Reset source override when switching to a different album
  useEffect(() => {
    setPreferredSource(undefined);
  }, [album]);

  // Keyboard shortcuts: Escape to close, ArrowLeft/ArrowRight to navigate
  useEffect(() => {
    if (!album) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev && onPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext && onNext) onNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [album, onClose, onPrev, onNext, hasPrev, hasNext]);

  // Fetch full tracklist & auto-select Track 1 when album changes
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }

    setTracks([]);
    setActiveTrackIndex(0);
    setTracksUnavailable(false);
    setIsPlaying(false);
    setAutoplayBlocked(false);
    setCurrentTime(0);
    setDuration(30);

    if (!album) {
      setLoadingTracks(false);
      return;
    }

    const controller = new AbortController();
    setLoadingTracks(true);

    fetchAlbumTracksWithSource(
      String(album.Album),
      album.Artist,
      album.AppleMusicLink,
      preferredSource,
      controller.signal
    )
      .then(({ tracks: result, source }) => {
        if (controller.signal.aborted) return;
        setLoadingTracks(false);
        setActiveSource(source);
        if (result.length === 0) {
          setTracksUnavailable(true);
          return;
        }
        setTracks(result);
        const firstPlayableIdx = result.findIndex((t) => Boolean(t.previewUrl));
        setActiveTrackIndex(firstPlayableIdx >= 0 ? firstPlayableIdx : 0);
        if (firstPlayableIdx < 0) {
          setTracksUnavailable(true);
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setLoadingTracks(false);
        setActiveSource('none');
        setTracksUnavailable(true);
      });

    return () => {
      controller.abort();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, [album, preferredSource]);

  const SOURCE_ORDER: TrackSource[] = ['itunes', 'deezer', 'musicbrainz'];
  const SOURCE_LABELS: Record<TrackSource | 'none', string> = {
    itunes: 'iTunes',
    deezer: 'Deezer',
    musicbrainz: 'MusicBrainz',
    none: 'No match',
  };

  const handleCycleSource = () => {
    const current = preferredSource ?? (activeSource !== 'none' ? activeSource : 'itunes');
    const nextIdx = (SOURCE_ORDER.indexOf(current) + 1) % SOURCE_ORDER.length;
    setPreferredSource(SOURCE_ORDER[nextIdx]);
  };

  // Auto-play whenever the active track changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeTrack?.previewUrl) return;

    audio.src = activeTrack.previewUrl;
    audio.muted = isMuted;
    audio.volume = volume;
    audio.currentTime = 0;
    setCurrentTime(0);

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          setIsPlaying(false);
          setAutoplayBlocked(true);
        });
    }
  }, [activeTrack?.previewUrl]);

  // Sync mute & volume to audio element + localStorage
  useEffect(() => {
    saveMutePref(isMuted);
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    saveVolumePref(volume);
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !activeTrack?.previewUrl) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => {
          setIsPlaying(true);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    }
  };

  const handleSelectTrack = (idx: number) => {
    const target = tracks[idx];
    if (!target?.previewUrl) return;
    if (idx === activeTrackIndex) {
      togglePlay();
      return;
    }
    setActiveTrackIndex(idx);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const hasCover = album?.CoverArt && album.CoverArt !== 'Not Found';
  const color = album ? ratingColor(album.Rating) : '#bc13fe';
  const trackCountDisplay = album?.TrackCount || (tracks.length > 0 ? tracks.length : 0);

  return (
    <AnimatePresence>
      {album && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-lg"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 60, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className="relative z-10 w-full sm:max-w-xl max-h-[92vh] sm:max-h-[88vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] border border-white/15 shadow-2xl"
            style={{ background: 'linear-gradient(180deg, #16161a 0%, #111113 100%)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <audio
              ref={audioRef}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) {
                  setDuration(e.currentTarget.duration);
                }
              }}
              onEnded={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
            />

            {/* Blurred hero header */}
            <div className="relative h-52 overflow-hidden rounded-t-[2rem] flex-shrink-0">
              {hasCover && (
                <img
                  src={album.CoverArt}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-35"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background: hasCover
                    ? 'linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, #111113 92%)'
                    : generateGradient(String(album.Album) + album.Artist),
                }}
              />

              {/* Top-right action buttons */}
              <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(album);
                    }}
                    className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/70 hover:text-[color:var(--accent-primary)] hover:border-[color:var(--accent-primary)]/40 transition-colors cursor-pointer"
                    title="Edit in Collection"
                    aria-label="Edit in Collection"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close album details"
                  className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cover + Title */}
              <div className="absolute bottom-0 left-0 right-0 flex items-end gap-4 px-5 pb-4 z-10">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden flex-shrink-0 shadow-2xl border border-white/15 bg-white/5">
                  {hasCover ? (
                    <img
                      src={album.CoverArt}
                      alt={String(album.Album)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center"
                      style={{ background: generateGradient(String(album.Album) + album.Artist) }}
                    >
                      <Music className="w-8 h-8 text-white/30" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 pb-1">
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-tight line-clamp-2">
                    {String(album.Album)}
                  </h2>
                  <p className="text-sm font-bold mt-1 truncate text-[color:var(--accent-primary)]">
                    {album.Artist}
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="px-5 pb-7 pt-3">
              {/* Metadata pills */}
              <div className="flex flex-wrap gap-2 mb-5">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black border"
                  style={{ background: `${color}1a`, borderColor: `${color}40`, color }}
                >
                  <Star className="w-3 h-3 fill-current" /> {album.Rating.toFixed(1)} / 10
                </span>
                {rank && rank > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white/5 border border-white/10 text-white/70">
                    #{rank} in collection
                  </span>
                )}
                {album['Release Year'] > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-white/65">
                    <Calendar className="w-3 h-3" /> {album['Release Year']}
                  </span>
                )}
                {album.Length && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-white/65">
                    <Clock className="w-3 h-3" /> {album.Length}
                  </span>
                )}
                {trackCountDisplay > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-white/65">
                    <Disc3 className="w-3 h-3" /> {trackCountDisplay} tracks
                  </span>
                )}
                {album.Genre && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/5 border border-white/10 text-white/55 max-w-[200px] truncate">
                    {album.Genre}
                  </span>
                )}
              </div>

              {/* 30-second iTunes Preview Player */}
              <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={loadingTracks || tracksUnavailable || !activeTrack}
                    aria-label={isPlaying ? 'Pause 30s preview' : 'Play 30s preview'}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white transition-transform active:scale-95 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                    style={{ background: accentColor }}
                  >
                    {loadingTracks ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 ml-0.5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--accent-primary)] flex items-center gap-1">
                        <Music2 className="w-3 h-3" />
                        30s Preview · Track {activeTrack?.trackNumber ?? 1}
                      </span>
                      <span className="text-[10px] font-mono text-white/45 shrink-0">
                        {formatSnippetTime(currentTime)} / {formatSnippetTime(duration)}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-white truncate mt-0.5">
                      {loadingTracks
                        ? 'Loading tracks & preview…'
                        : tracksUnavailable
                          ? tracks.length > 0
                            ? 'Audio preview unavailable (tracklist below)'
                            : 'Preview & tracklist unavailable'
                          : autoplayBlocked
                            ? `${activeTrack?.trackName ?? 'Track 1'} (click play to listen)`
                            : activeTrack?.trackName ?? 'Track 1'}
                    </p>

                    <div className="h-1 bg-white/10 rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full transition-[width] duration-150"
                        style={{ width: `${progressPct}%`, background: accentColor }}
                      />
                    </div>
                  </div>

                  {/* Persistent Mute + Volume Slider */}
                  {activeTrack && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsMuted((m) => !m)}
                        aria-label={isMuted ? 'Unmute preview' : 'Mute preview'}
                        className="p-1.5 rounded-lg text-white/55 hover:text-white hover:bg-white/10 cursor-pointer"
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
                          const next = Number(e.target.value);
                          setVolume(next);
                          if (next > 0 && isMuted) setIsMuted(false);
                        }}
                        aria-label="Preview volume"
                        className="w-16 hidden sm:block accent-[color:var(--accent-primary)] cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Full Tracklist + Source Switcher */}
                <div className="mt-3 pt-2.5 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                      {tracks.length > 0 ? `Tracklist (${tracks.length})` : 'Tracklist'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCycleSource}
                      disabled={loadingTracks}
                      title="Wrong songs? Click to cycle between iTunes, Deezer, and MusicBrainz"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-[10px] font-semibold text-white/75 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${loadingTracks ? 'animate-spin' : ''}`} />
                      <span>DB: {SOURCE_LABELS[preferredSource ?? activeSource]}</span>
                    </button>
                  </div>

                  {tracks.length > 0 && (
                    <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1">
                      {tracks.map((t, idx) => {
                        const isCurrent = idx === activeTrackIndex;
                        const playable = Boolean(t.previewUrl);
                        return (
                          <button
                            key={`${t.collectionId}-${t.discNumber ?? 1}-${t.trackNumber ?? idx}`}
                            type="button"
                            disabled={!playable}
                            onClick={() => handleSelectTrack(idx)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors ${
                              !playable
                                ? 'text-white/30 cursor-not-allowed'
                                : isCurrent
                                  ? 'bg-white/12 text-white font-semibold cursor-pointer'
                                  : 'text-white/65 hover:bg-white/5 hover:text-white cursor-pointer'
                            }`}
                          >
                            <span className="w-5 text-center font-mono text-[10px] text-white/40 shrink-0">
                              {isCurrent && isPlaying ? (
                                <Pause className="w-3 h-3 inline text-[color:var(--accent-primary)]" />
                              ) : (
                                t.trackNumber ?? idx + 1
                              )}
                            </span>
                            <span className="flex-1 truncate">{t.trackName}</span>
                            {t.trackTimeMillis && (
                              <span className="text-[10px] font-mono text-white/35 shrink-0">
                                {formatTrackDuration(t.trackTimeMillis)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <ViewingPlatformButtons
                albumName={String(album.Album)}
                artistName={album.Artist}
                appleMusicLink={album.AppleMusicLink}
              />

              {allAlbums && allAlbums.length > 0 && (
                <RecommendationsPanel album={album} allAlbums={allAlbums} />
              )}

              {/* Prev / Next Navigation */}
              {(onPrev || onNext) && (
                <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={onPrev}
                    disabled={!hasPrev}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-white/10 text-xs font-semibold text-white/60 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  {typeof index === 'number' && typeof total === 'number' && (
                    <span className="text-xs text-white/35 font-mono">
                      {index + 1} / {total}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={onNext}
                    disabled={!hasNext}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-white/10 text-xs font-semibold text-white/60 hover:text-white disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
