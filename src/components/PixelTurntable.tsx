import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  Music2,
  Pause,
  Play,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
  Eye,
} from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import type { BinTheme } from '../types/wallStudio';
import { getPixelTheme, pixelShadow } from './wall-studio/pixelTheme';
import type { ItunesTrackPreview } from '../lib/itunes';
import { getAlbumKey } from '../lib/wallStudioStore';

interface PixelTurntableProps {
  album: AlbumEntry | null;
  binTheme: BinTheme;
  binDarkMode: boolean;
  isSpinning: boolean;
  isDragOver: boolean;
  preview: ItunesTrackPreview | null;
  audioPlaying: boolean;
  autoplayBlocked: boolean;
  progress: number;
  muted: boolean;
  volume: number;
  canShuffle: boolean;
  onToggleSpin: (e: React.MouseEvent) => void;
  onShuffle: (e: React.MouseEvent) => void;
  onToggleMute: (e: React.MouseEvent) => void;
  onChangeVolume: (val: number) => void;
  onInspect: (album: AlbumEntry) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onNavigateAdd: () => void;
}

type SwitchPhase = 'idle' | 'ejecting' | 'dropping';

export default function PixelTurntable({
  album,
  binTheme,
  binDarkMode,
  isSpinning,
  isDragOver,
  preview,
  audioPlaying,
  autoplayBlocked,
  progress,
  muted,
  volume,
  canShuffle,
  onToggleSpin,
  onShuffle,
  onToggleMute,
  onChangeVolume,
  onInspect,
  onDragOver,
  onDragLeave,
  onDrop,
  onNavigateAdd,
}: PixelTurntableProps) {
  const t = getPixelTheme(binTheme, binDarkMode);
  const albumKey = album ? getAlbumKey(album) : '';

  // Track record-switching animation whenever the selected album changes
  const [displayedAlbum, setDisplayedAlbum] = useState<AlbumEntry | null>(album);
  const [switchPhase, setSwitchPhase] = useState<SwitchPhase>('idle');
  const prevKeyRef = useRef<string>(albumKey);

  useEffect(() => {
    if (albumKey === prevKeyRef.current) {
      setDisplayedAlbum(album);
      return;
    }

    const hadPrevious = Boolean(prevKeyRef.current);
    prevKeyRef.current = albumKey;

    if (!hadPrevious) {
      setDisplayedAlbum(album);
      setSwitchPhase('dropping');
      const doneTimer = window.setTimeout(() => setSwitchPhase('idle'), 380);
      return () => window.clearTimeout(doneTimer);
    }

    // Eject old vinyl, swap, then drop new vinyl onto platter
    setSwitchPhase('ejecting');
    const swapTimer = window.setTimeout(() => {
      setDisplayedAlbum(album);
      setSwitchPhase('dropping');
    }, 240);
    const settleTimer = window.setTimeout(() => {
      setSwitchPhase('idle');
    }, 640);

    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(settleTimer);
    };
  }, [album, albumKey]);

  const activelySpinning = isSpinning && switchPhase === 'idle' && Boolean(displayedAlbum);
  const tonearmEngaged = isSpinning && switchPhase === 'idle' && Boolean(displayedAlbum);
  const hasCover =
    displayedAlbum?.CoverArt && displayedAlbum.CoverArt !== 'Not Found';

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`relative flex flex-col items-center text-center p-4 sm:p-5 transition-transform ${
        isDragOver ? 'scale-[1.01]' : ''
      }`}
      style={{
        backgroundColor: t.shellBg,
        border: `4px solid ${t.shellBorder}`,
        boxShadow: isDragOver
          ? `0 0 0 3px ${t.accent}, ${pixelShadow(t.shellBorder, 6)}`
          : pixelShadow(t.shellBorder, 6),
        color: t.textMain,
        imageRendering: 'pixelated',
      }}
    >
      {/* Drag-over overlay */}
      {isDragOver && (
        <div
          className="absolute inset-0 z-40 flex flex-col items-center justify-center pointer-events-none"
          style={{ backgroundColor: 'rgba(0,0,0,0.72)' }}
        >
          <Disc3
            className="w-10 h-10 animate-spin mb-2"
            style={{ color: t.accent }}
          />
          <p
            className="text-[10px] tracking-wider text-white"
            style={{ fontFamily: '"Press Start 2P", monospace' }}
          >
            DROP RECORD TO SPIN
          </p>
        </div>
      )}

      {/* Pixel Header Bar */}
      <div
        className="flex items-center justify-between w-full pb-2.5 mb-3 border-b-4 gap-2"
        style={{ borderColor: t.shellBorder }}
      >
        <div className="flex items-center gap-2">
          {/* Animated Pixel EQ bars */}
          <div className="flex items-end gap-0.5 h-3.5 px-1">
            {[0, 1, 2].map((bar) => (
              <span
                key={bar}
                className={activelySpinning ? 'pixel-eq-bar' : ''}
                style={{
                  width: '4px',
                  height: activelySpinning ? '100%' : '4px',
                  backgroundColor: activelySpinning ? t.accent : t.textMuted,
                  animationDelay: `${bar * 140}ms`,
                  display: 'inline-block',
                }}
              />
            ))}
          </div>
          <span
            className="text-[9px] sm:text-[10px] tracking-wider"
            style={{
              fontFamily: '"Press Start 2P", monospace',
              color: t.accent,
            }}
          >
            SPINNING NOW
          </span>
        </div>

        {album && (
          <div className="flex items-center gap-1.5">
            {canShuffle && (
              <button
                type="button"
                onClick={onShuffle}
                title="Spin random album"
                aria-label="Spin random album"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold cursor-pointer transition-transform active:translate-y-0.5"
                style={{
                  fontFamily: '"VT323", monospace',
                  backgroundColor: t.btnBg,
                  color: t.textMain,
                  border: `2px solid ${t.shellBorder}`,
                  boxShadow: pixelShadow(t.shellBorder, 2),
                }}
              >
                <Shuffle className="w-3 h-3" />
                RANDOM
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSpin}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-transform active:translate-y-0.5"
              style={{
                fontFamily: '"VT323", monospace',
                backgroundColor: isSpinning && !autoplayBlocked ? t.accent : t.btnBg,
                color: isSpinning && !autoplayBlocked ? t.accentText : t.textMain,
                border: `2px solid ${t.shellBorder}`,
                boxShadow: pixelShadow(t.shellBorder, 2),
              }}
            >
              {isSpinning && !autoplayBlocked ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              {isSpinning && !autoplayBlocked ? 'PAUSE' : 'PLAY'}
            </button>
          </div>
        )}
      </div>

      {album ? (
        <>
          {/* ── 3D Isometric Pixel-Art Suitcase Turntable Stage ── */}
          <div
            onClick={onToggleSpin}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onToggleSpin(e as unknown as React.MouseEvent);
              }
            }}
            title={
              autoplayBlocked
                ? 'Click to play 30s preview'
                : 'Click turntable to play / pause'
            }
            className="relative w-full max-w-[330px] aspect-[160/122] my-1 select-none cursor-pointer group"
          >
            {/* Floating pixel music notes when spinning */}
            {activelySpinning && (
              <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
                <span
                  className="pixel-note-float absolute left-[52%] top-[28%] text-sm font-bold"
                  style={{
                    color: t.accent,
                    fontFamily: '"Press Start 2P", monospace',
                    textShadow: `2px 2px 0 ${t.shellBorder}`,
                  }}
                >
                  ♪
                </span>
                <span
                  className="pixel-note-float absolute left-[62%] top-[22%] text-xs font-bold"
                  style={{
                    color: t.starColor,
                    fontFamily: '"Press Start 2P", monospace',
                    textShadow: `2px 2px 0 ${t.shellBorder}`,
                    animationDelay: '0.9s',
                  }}
                >
                  ♫
                </span>
              </div>
            )}

            {/* ── SVG 3D Pixel Suitcase Chassis (Back Lid + Angled Base + Controls) ── */}
            <svg
              viewBox="0 0 160 122"
              className="w-full h-full block"
              shapeRendering="crispEdges"
              style={{ imageRendering: 'pixelated' }}
            >
              {/* Hard pixel ground shadow */}
              <polygon
                points="16,102 102,118 150,92 142,86 100,108 18,96"
                fill="rgba(0,0,0,0.42)"
              />

              {/* ── OPEN HINGED LID (3D angled back) ── */}
              {/* Lid outer back frame */}
              <polygon
                points="46,10 132,20 132,68 46,56"
                fill={t.crateFront}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Lid top thickness rim */}
              <polygon
                points="46,10 50,7 136,17 132,20"
                fill={t.btnBg}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Lid right thickness edge */}
              <polygon
                points="132,20 136,17 136,65 132,68"
                fill={t.crateLip}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Lid inner recessed panel */}
              <polygon
                points="51,15 127,24 127,63 51,53"
                fill={t.panelBg}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Pixel dithering / retro poster lines inside lid */}
              <g opacity="0.35" fill={t.textMuted}>
                <rect x="57" y="20" width="2" height="12" />
                <rect x="61" y="22" width="2" height="16" />
                <rect x="65" y="19" width="2" height="10" />
                <rect x="82" y="24" width="2" height="18" />
                <rect x="86" y="27" width="2" height="14" />
                <rect x="108" y="26" width="2" height="16" />
                <rect x="112" y="29" width="2" height="12" />
                <rect x="116" y="25" width="2" height="18" />
              </g>
              {/* Metallic corner brackets on lid */}
              <rect x="46" y="8" width="5" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />
              <rect x="129" y="18" width="5" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />

              {/* ── 3D SUITCASE BASE ── */}
              {/* Top angled deck */}
              <polygon
                points="46,56 132,68 96,96 10,82"
                fill={t.badgeBg}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Subtle deck highlight strip */}
              <polygon
                points="47,58 128,69 124,72 43,61"
                fill="rgba(255,255,255,0.14)"
              />

              {/* Front-left wall (facing viewer-left) */}
              <polygon
                points="10,82 96,96 96,114 10,100"
                fill={t.crateFront}
                stroke={t.shellBorder}
                strokeWidth="2"
              />
              {/* Front-right wall (darker shaded side) */}
              <polygon
                points="96,96 132,68 132,86 96,114"
                fill={t.crateLip}
                stroke={t.shellBorder}
                strokeWidth="2"
              />

              {/* Front speaker grille / latch insets on front-left wall */}
              <polygon
                points="18,88 34,90.5 34,98.5 18,96"
                fill={t.crateInner}
                stroke={t.shellBorder}
                strokeWidth="1.5"
              />
              <polygon
                points="70,96.5 86,99 86,107 70,104.5"
                fill={t.crateInner}
                stroke={t.shellBorder}
                strokeWidth="1.5"
              />

              {/* Pixel Suitcase Handle in center-front */}
              <rect x="44" y="92" width="4" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />
              <rect x="58" y="94" width="4" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />
              <path
                d="M46,97 L46,104 L60,106 L60,99"
                fill="none"
                stroke={t.shellBorder}
                strokeWidth="4"
              />
              <path
                d="M46,97 L46,104 L60,106 L60,99"
                fill="none"
                stroke="#e4e4e7"
                strokeWidth="2"
              />

              {/* Front-right speaker slats */}
              <g stroke={t.shellBorder} strokeWidth="1.5">
                <line x1="103" y1="95" x2="125" y2="78" />
                <line x1="103" y1="100" x2="125" y2="83" />
                <line x1="103" y1="105" x2="125" y2="88" />
              </g>

              {/* Corner bumper brackets */}
              <rect x="9" y="96" width="5" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />
              <rect x="93" y="109" width="6" height="6" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />
              <rect x="128" y="82" width="5" height="5" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="1.5" />

              {/* ── DECK CONTROLS (Right side of top deck) ── */}
              {/* Control strip plate */}
              <polygon
                points="94,69 122,73 102,89 74,85"
                fill={t.btnBg}
                stroke={t.shellBorder}
                strokeWidth="1.5"
              />
              {/* Knob 1 (Volume/Speed) */}
              <ellipse cx="90" cy="83" rx="4.5" ry="2.8" fill={t.crateInner} stroke={t.shellBorder} strokeWidth="1.5" />
              <ellipse cx="90" cy="80.5" rx="4.5" ry="2.8" fill={t.accent} stroke={t.shellBorder} strokeWidth="1.5" />
              {/* Knob 2 */}
              <ellipse cx="101" cy="76" rx="4" ry="2.4" fill={t.crateInner} stroke={t.shellBorder} strokeWidth="1.5" />
              <ellipse cx="101" cy="73.5" rx="4" ry="2.4" fill={t.accent} stroke={t.shellBorder} strokeWidth="1.5" />

              {/* Power / Spin LED Indicator */}
              <rect
                x="110"
                y="73"
                width="4"
                height="3"
                fill={activelySpinning ? '#4ade80' : '#f59e0b'}
                stroke={t.shellBorder}
                strokeWidth="1"
              />
            </svg>

            {/* ── 3D ANGLED PLATTER + SPINNING VINYL RECORD ── */}
            <div
              className="pointer-events-none absolute left-[17%] top-[44%] w-[47%] aspect-square"
              style={{ perspective: '420px' }}
            >
              <div
                className="w-full h-full relative"
                style={{
                  transform: 'rotateX(58deg) rotateZ(-8deg)',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* Platter dark base */}
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    backgroundColor: '#111116',
                    border: `4px solid ${t.shellBorder}`,
                    boxShadow: '0 8px 0 rgba(0,0,0,0.45)',
                  }}
                />

                {/* Animated Switching & Spinning Vinyl Disc */}
                <AnimatePresence mode="wait">
                  {displayedAlbum && switchPhase !== 'ejecting' && (
                    <motion.div
                      key={getAlbumKey(displayedAlbum)}
                      initial={
                        switchPhase === 'dropping'
                          ? { y: -64, scale: 0.88, opacity: 0 }
                          : false
                      }
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      exit={{ y: -56, scale: 0.84, opacity: 0 }}
                      transition={{
                        type: 'spring',
                        stiffness: 260,
                        damping: 20,
                      }}
                      className="absolute inset-[4%] rounded-full"
                    >
                      <motion.div
                        animate={
                          activelySpinning ? { rotate: 360 } : { rotate: 0 }
                        }
                        transition={
                          activelySpinning
                            ? { repeat: Infinity, ease: 'linear', duration: 3.6 }
                            : { duration: 0.35 }
                        }
                        className="w-full h-full rounded-full relative flex items-center justify-center overflow-hidden"
                        style={{
                          background:
                            'repeating-radial-gradient(circle, #18181f 0px, #18181f 3px, #252530 4px, #121217 6px)',
                          border: `3px solid ${t.shellBorder}`,
                        }}
                      >
                        {/* Pixelated highlight wedge so rotation is super visible */}
                        <div
                          className="absolute inset-0 rounded-full pointer-events-none"
                          style={{
                            background:
                              'conic-gradient(from 0deg, rgba(255,255,255,0.18) 0deg 26deg, transparent 26deg 180deg, rgba(255,255,255,0.12) 180deg 204deg, transparent 204deg 360deg)',
                          }}
                        />
                        {/* Center Album Art Label */}
                        <div
                          className="w-[44%] h-[44%] rounded-full overflow-hidden relative z-10 flex items-center justify-center"
                          style={{
                            border: `3px solid ${t.shellBorder}`,
                            backgroundColor: t.accent,
                          }}
                        >
                          {hasCover ? (
                            <img
                              src={displayedAlbum.CoverArt}
                              alt={String(displayedAlbum.Album)}
                              className="w-full h-full object-cover"
                              style={{ imageRendering: 'pixelated' }}
                              draggable={false}
                            />
                          ) : (
                            <Disc3 className="w-5 h-5 text-white" />
                          )}
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Center Spindle */}
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[11%] h-[11%] rounded-full z-20"
                  style={{
                    backgroundColor: '#e4e4e7',
                    border: `2px solid ${t.shellBorder}`,
                  }}
                />
              </div>
            </div>

            {/* ── ANIMATED 3D PIXEL TONEARM ── */}
            <motion.div
              initial={false}
              animate={{
                rotate: tonearmEngaged ? 28 : 4,
                y: tonearmEngaged ? 2 : -3,
              }}
              transition={{ type: 'spring', stiffness: 150, damping: 16 }}
              style={{ transformOrigin: '14px 10px' }}
              className={`pointer-events-none absolute right-[20%] top-[48%] w-9 h-20 z-20 ${
                activelySpinning ? 'pixel-needle-bob' : ''
              }`}
            >
              <svg
                viewBox="0 0 24 52"
                className="w-full h-full"
                shapeRendering="crispEdges"
                style={{ imageRendering: 'pixelated' }}
              >
                {/* Pivot mount */}
                <rect x="6" y="2" width="12" height="10" fill={t.btnBg} stroke={t.shellBorder} strokeWidth="2" />
                <rect x="10" y="5" width="4" height="4" fill={t.accent} />
                {/* Arm shaft */}
                <rect x="10" y="12" width="4" height="28" fill="#d4d4d8" stroke={t.shellBorder} strokeWidth="2" />
                {/* Headshell & cartridge */}
                <rect x="7" y="38" width="9" height="10" fill={t.crateInner} stroke={t.shellBorder} strokeWidth="2" />
                {/* Stylus LED dot */}
                <rect
                  x="10"
                  y="42"
                  width="3"
                  height="3"
                  fill={tonearmEngaged ? t.accent : '#9ca3af'}
                />
              </svg>
            </motion.div>
          </div>

          {/* Album Title, Artist & Rating */}
          <p
            className="text-xl sm:text-2xl font-bold leading-tight line-clamp-1 mt-1"
            style={{ fontFamily: '"VT323", monospace', color: t.textMain }}
          >
            {String(album.Album)}
          </p>
          <div className="flex items-center justify-center gap-2 mt-0.5 max-w-full">
            <p
              className="text-base leading-none truncate"
              style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
            >
              {album.Artist}
            </p>
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold shrink-0"
              style={{
                fontFamily: '"Press Start 2P", monospace',
                backgroundColor: t.badgeBg,
                border: `2px solid ${t.shellBorder}`,
                color: t.textMain,
              }}
            >
              <Star
                className="w-2.5 h-2.5"
                style={{ color: t.starColor, fill: t.starColor }}
              />
              {album.Rating.toFixed(1)}
            </span>
          </div>

          {/* Audio Preview + Volume Controls */}
          <div className="w-full max-w-[250px] mt-2.5">
            {preview && (
              <>
                <div
                  className="flex items-center justify-center gap-1 text-sm truncate"
                  style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
                >
                  <Music2
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: t.accent }}
                  />
                  <span className="truncate">
                    {autoplayBlocked
                      ? `Click record: ${preview.trackName}`
                      : audioPlaying
                        ? `30s Preview: ${preview.trackName}`
                        : preview.trackName}
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden mt-1"
                  style={{
                    backgroundColor: t.crateInner,
                    border: `2px solid ${t.shellBorder}`,
                  }}
                >
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{ width: `${progress}%`, backgroundColor: t.accent }}
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-center gap-2 mt-2">
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Unmute preview' : 'Mute preview'}
                aria-label={muted ? 'Unmute preview' : 'Mute preview'}
                className="p-1 cursor-pointer"
                style={{
                  backgroundColor: t.btnBg,
                  border: `2px solid ${t.shellBorder}`,
                  color: t.textMain,
                }}
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="Turntable preview volume"
                className="w-24 cursor-pointer"
                style={{ accentColor: t.accent }}
              />
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect(album);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[9px] cursor-pointer transition-transform active:translate-y-0.5"
              style={{
                fontFamily: '"Press Start 2P", monospace',
                backgroundColor: t.btnBg,
                color: t.textMain,
                border: `2px solid ${t.shellBorder}`,
                boxShadow: pixelShadow(t.shellBorder, 2),
              }}
            >
              <Eye className="w-3 h-3" /> INSPECT
            </button>
            <span
              className="text-sm hidden sm:inline"
              style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
            >
              or pick from Record Bin below ↓
            </span>
          </div>
        </>
      ) : (
        <div className="py-6 text-center">
          <Disc3 className="w-10 h-10 mx-auto mb-2 opacity-40" />
          <p
            className="text-lg mb-3"
            style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
          >
            No albums in your crate yet.
          </p>
          <button
            type="button"
            onClick={onNavigateAdd}
            className="px-3 py-1.5 text-[10px] cursor-pointer"
            style={{
              fontFamily: '"Press Start 2P", monospace',
              backgroundColor: t.accent,
              color: t.accentText,
              border: `2px solid ${t.shellBorder}`,
              boxShadow: pixelShadow(t.shellBorder, 3),
            }}
          >
            ADD FIRST ALBUM
          </button>
        </div>
      )}
    </div>
  );
}
