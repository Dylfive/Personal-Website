import { useEffect, useMemo, useRef, useState } from 'react';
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
} from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import type { BinTheme } from '../types/wallStudio';
import type { ItunesTrackPreview } from '../lib/itunes';
import { getAlbumKey } from '../lib/wallStudioStore';
import {
  PixelGrid,
  getStudioPixelPalette,
  type PixelRun,
  type StudioPixelPalette,
} from './pixelArtDraw';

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

function buildTurntableRuns(p: StudioPixelPalette): PixelRun[] {
  const g = new PixelGrid(96, 72);

  // 1. Hard isometric ground shadow (bottom-right)
  g.fillPoly(
    [
      [14, 58],
      [62, 70],
      [93, 52],
      [86, 46],
      [60, 62],
      [12, 54],
    ],
    'rgba(0,0,0,0.42)'
  );

  // 2. Open hinged lid (standing back, sloped +50,+13)
  const lidBackOuter: [number, number][] = [
    [33, 6],
    [83, 19],
    [86, 46],
    [36, 33],
  ];
  g.fillPoly(lidBackOuter, p.caseMain);
  // Lid top thickness bevel
  g.fillPoly(
    [
      [33, 6],
      [36, 4],
      [86, 17],
      [83, 19],
    ],
    p.caseLight
  );
  // Lid right edge bevel
  g.fillPoly(
    [
      [83, 19],
      [86, 17],
      [88, 44],
      [86, 46],
    ],
    p.caseShade
  );
  g.outlinePoly(lidBackOuter, p.outline);
  g.line(33, 6, 36, 4, p.outline);
  g.line(36, 4, 86, 17, p.outline);
  g.line(86, 17, 88, 44, p.outline);
  g.line(88, 44, 86, 46, p.outline);

  // Lid interior recessed panel with pixel dithering
  const lidInner: [number, number][] = [
    [37, 10],
    [80, 21],
    [82, 42],
    [39, 31],
  ];
  g.fillPoly(lidInner, p.lidInner);
  // Retro dithered shading columns inside lid (like reference image 1)
  const ditherCols = [42, 44, 48, 55, 57, 64, 66, 73, 75];
  for (let i = 0; i < ditherCols.length; i++) {
    const cx = ditherCols[i];
    const t = (cx - 37) / (80 - 37);
    const yTop = Math.round(12 + t * 11);
    const len = 8 + (i % 3) * 4;
    for (let dy = 0; dy < len; dy++) {
      if ((cx + dy) % 2 === 0) g.set(cx, yTop + dy, p.lidDither);
    }
  }
  g.outlinePoly(lidInner, p.outline);

  // Flush outlined metallic lid corner brackets
  g.rect(33, 5, 5, 5, p.outline);
  g.rect(34, 6, 3, 3, p.metal);
  g.rect(82, 17, 5, 5, p.outline);
  g.rect(83, 18, 3, 3, p.metal);

  // 3. Suitcase base top deck: BackLeft(36,33) -> BackRight(86,46) -> FrontRight(62,61) -> FrontLeft(12,48)
  const deckPoly: [number, number][] = [
    [36, 33],
    [86, 46],
    [62, 61],
    [12, 48],
  ];
  g.fillPoly(deckPoly, p.deck);
  // Subtle rear deck highlight band
  g.fillPoly(
    [
      [36, 33],
      [86, 46],
      [83, 48],
      [33, 35],
    ],
    p.deckHighlight
  );
  g.outlinePoly(deckPoly, p.outline);

  // 4. Front-left suitcase wall: (12,48) -> (62,61) down 10px
  const frontWall: [number, number][] = [
    [12, 48],
    [62, 61],
    [62, 70],
    [12, 57],
  ];
  g.fillPoly(frontWall, p.caseMain);
  g.line(13, 49, 61, 61, p.caseLight); // top highlight edge
  g.outlinePoly(frontWall, p.outline);

  // 5. Right-side suitcase wall: (62,61) -> (86,46) down 9px
  const sideWall: [number, number][] = [
    [62, 61],
    [86, 46],
    [86, 55],
    [62, 70],
  ];
  g.fillPoly(sideWall, p.caseShade);
  g.outlinePoly(sideWall, p.outline);

  // Front speaker / latch insets
  g.fillPoly(
    [
      [17, 52],
      [26, 54],
      [26, 58],
      [17, 56],
    ],
    p.grill
  );
  g.outlinePoly(
    [
      [17, 52],
      [26, 54],
      [26, 58],
      [17, 56],
    ],
    p.outline
  );
  g.fillPoly(
    [
      [48, 60],
      [57, 62],
      [57, 66],
      [48, 64],
    ],
    p.grill
  );
  g.outlinePoly(
    [
      [48, 60],
      [57, 62],
      [57, 66],
      [48, 64],
    ],
    p.outline
  );

  // Center pixel suitcase handle
  g.rect(31, 55, 3, 3, p.metal);
  g.rect(40, 57, 3, 3, p.metal);
  g.line(32, 58, 32, 62, p.outline);
  g.line(32, 62, 41, 64, p.outline);
  g.line(41, 64, 41, 60, p.outline);
  g.line(33, 58, 33, 61, p.metal);
  g.line(33, 61, 40, 63, p.metal);
  g.line(40, 63, 40, 60, p.metal);

  // Side wall speaker slats
  g.line(67, 62, 81, 53, p.outline);
  g.line(67, 64, 81, 55, p.outline);

  // Flush 3D wrapped corner bumper brackets on base
  // Bottom-left
  g.rect(12, 53, 4, 4, p.outline);
  g.rect(13, 54, 2, 2, p.metal);
  // Front-center 3D wrapped L-bracket
  g.rect(59, 65, 4, 5, p.outline);
  g.rect(62, 64, 4, 5, p.outline);
  g.rect(60, 66, 2, 3, p.metal);
  g.rect(62, 65, 3, 3, p.metalShade);
  // Bottom-right
  g.rect(82, 51, 4, 4, p.outline);
  g.rect(83, 52, 2, 2, p.metalShade);

  // 6. Control panel plate on right half of deck (clear of platter center (40,45))
  const ctrlPlate: [number, number][] = [
    [60, 42],
    [80, 47],
    [64, 57],
    [46, 53],
  ];
  g.fillPoly(ctrlPlate, p.caseShade);
  g.outlinePoly(ctrlPlate, p.outline);

  // Two chunky 3D pixel knobs on front-right of deck (clear of tonearm)
  // Knob 1 at (62, 53)
  g.rect(60, 52, 5, 3, p.outline);
  g.rect(60, 51, 5, 2, p.caseLight);
  g.rect(61, 50, 3, 2, p.metal);
  // Knob 2 at (71, 48)
  g.rect(69, 47, 5, 3, p.outline);
  g.rect(69, 46, 5, 2, p.caseLight);
  g.rect(70, 45, 3, 2, p.metal);

  // Tonearm rest/pivot pedestal at back-right (68, 43)
  g.rect(66, 41, 5, 4, p.outline);
  g.rect(67, 42, 3, 2, p.metal);

  return g.toRuns();
}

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
  const palette = useMemo(
    () => getStudioPixelPalette(binTheme, binDarkMode),
    [binTheme, binDarkMode]
  );
  const chassisRuns = useMemo(() => buildTurntableRuns(palette), [palette]);

  const albumKey = album ? getAlbumKey(album) : '';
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

    setSwitchPhase('ejecting');
    const swapTimer = window.setTimeout(() => {
      setDisplayedAlbum(album);
      setSwitchPhase('dropping');
    }, 240);
    const settleTimer = window.setTimeout(() => {
      setSwitchPhase('idle');
    }, 620);

    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(settleTimer);
    };
  }, [album, albumKey]);

  const activelySpinning =
    isSpinning && switchPhase === 'idle' && Boolean(displayedAlbum);
  const tonearmEngaged =
    isSpinning && switchPhase === 'idle' && Boolean(displayedAlbum);
  const hasCover =
    displayedAlbum?.CoverArt && displayedAlbum.CoverArt !== 'Not Found';

  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`relative flex flex-col items-center text-center bg-black/35 backdrop-blur-md rounded-2xl border p-5 transition-all ${
        isDragOver
          ? 'border-[color:var(--accent-primary)] ring-2 ring-[color:var(--accent-primary)]/40 bg-black/55 scale-[1.01]'
          : 'border-white/10'
      }`}
    >
      {isDragOver && (
        <div className="absolute inset-0 z-40 rounded-2xl bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-none">
          <Disc3 className="w-10 h-10 text-[color:var(--accent-primary)] animate-spin mb-2" />
          <p className="text-xs font-bold uppercase tracking-widest text-white">
            Drop Record to Spin
          </p>
        </div>
      )}

      {/* Sleek Dashboard Header */}
      <div className="flex items-center justify-between w-full mb-2 gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-end gap-0.5 h-3">
            {[0, 1, 2].map((bar) => (
              <span
                key={bar}
                className={activelySpinning ? 'pixel-eq-bar' : ''}
                style={{
                  width: '3px',
                  height: activelySpinning ? '100%' : '3px',
                  backgroundColor: activelySpinning
                    ? 'var(--accent-primary)'
                    : 'rgba(255,255,255,0.28)',
                  animationDelay: `${bar * 140}ms`,
                  display: 'inline-block',
                }}
              />
            ))}
          </div>
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[color:var(--accent-primary)]">
            Spinning Now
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
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
              >
                <Shuffle className="w-2.5 h-2.5" />
                Random
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSpin}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
            >
              {isSpinning && !autoplayBlocked ? (
                <Pause className="w-2.5 h-2.5" />
              ) : (
                <Play className="w-2.5 h-2.5" />
              )}
              {isSpinning && !autoplayBlocked ? 'Pause' : 'Play'}
            </button>
          </div>
        )}
      </div>

      {album ? (
        <>
          {/* ── 3D Isometric Integer-Pixel Suitcase Turntable ── */}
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
            className="relative w-full max-w-[330px] aspect-[96/72] my-1 select-none cursor-pointer group"
          >
            {/* Floating pixel music notes */}
            {activelySpinning && (
              <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
                <span
                  className="pixel-note-float absolute left-[54%] top-[34%] text-xs font-bold"
                  style={{
                    color: 'var(--accent-primary)',
                    fontFamily: '"Press Start 2P", monospace',
                    textShadow: '2px 2px 0 rgba(0,0,0,0.75)',
                  }}
                >
                  ♪
                </span>
                <span
                  className="pixel-note-float absolute left-[63%] top-[26%] text-[10px] font-bold"
                  style={{
                    color: 'var(--accent-secondary)',
                    fontFamily: '"Press Start 2P", monospace',
                    textShadow: '2px 2px 0 rgba(0,0,0,0.75)',
                    animationDelay: '0.9s',
                  }}
                >
                  ♫
                </span>
              </div>
            )}

            {/* Crisp Integer-Pixel-Grid SVG Suitcase */}
            <svg
              viewBox="0 0 96 72"
              className="w-full h-full block"
              shapeRendering="crispEdges"
              style={{ imageRendering: 'pixelated' }}
            >
              {chassisRuns.map((r, i) => (
                <rect
                  key={i}
                  x={r.x}
                  y={r.y}
                  width={r.w}
                  height={1}
                  fill={r.color}
                />
              ))}
              {/* Live LED dot on control deck */}
              <rect
                x={76}
                y={46}
                width={2}
                height={2}
                fill={activelySpinning ? '#4ade80' : '#f59e0b'}
              />
            </svg>

            {/* ── Centered Isometric Platter & Vinyl Disc (exact deck center: x=40, y=45) ── */}
            <div
              className="pointer-events-none absolute left-[41.67%] top-[62.5%] -translate-x-1/2 -translate-y-1/2 w-[28%] aspect-square"
              style={{ perspective: '380px' }}
            >
              <div
                className="w-full h-full relative"
                style={{
                  transform: 'rotateX(60deg) rotateZ(14deg)',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* Platter ring */}
                <div
                  className="absolute inset-0 rounded-full"
                  style={{
                    backgroundColor: '#0e0e14',
                    border: `3px solid ${palette.outline}`,
                    boxShadow: '0 6px 0 rgba(0,0,0,0.55)',
                  }}
                />

                {/* Animated Switching & Spinning Vinyl Disc */}
                <AnimatePresence mode="wait">
                  {displayedAlbum && switchPhase !== 'ejecting' && (
                    <motion.div
                      key={getAlbumKey(displayedAlbum)}
                      initial={
                        switchPhase === 'dropping'
                          ? { y: -54, scale: 0.88, opacity: 0 }
                          : false
                      }
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      exit={{ y: -48, scale: 0.84, opacity: 0 }}
                      transition={{
                        type: 'spring',
                        stiffness: 270,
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
                            'repeating-radial-gradient(circle, #181820 0px, #181820 2px, #272733 3px, #111117 5px)',
                          border: `2px solid ${palette.outline}`,
                        }}
                      >
                        {/* Specular glint wedges so spin rotation is super clear */}
                        <div
                          className="absolute inset-0 rounded-full pointer-events-none"
                          style={{
                            background:
                              'conic-gradient(from 0deg, rgba(255,255,255,0.2) 0deg 24deg, transparent 24deg 180deg, rgba(255,255,255,0.14) 180deg 202deg, transparent 202deg 360deg)',
                          }}
                        />
                        {/* Center Album Art Label */}
                        <div
                          className="w-[46%] h-[46%] rounded-full overflow-hidden relative z-10 flex items-center justify-center"
                          style={{
                            border: `2px solid ${palette.outline}`,
                            backgroundColor: palette.accent,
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
                            <Disc3 className="w-4 h-4 text-white" />
                          )}
                        </div>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Center Spindle */}
                <div
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[12%] h-[12%] rounded-full z-20"
                  style={{
                    backgroundColor: '#e4e4e7',
                    border: `2px solid ${palette.outline}`,
                  }}
                />
              </div>
            </div>

            {/* ── Animated Pixel Tonearm (Pivot centered on (68, 43) = 70.83%, 59.72%) ── */}
            <motion.div
              initial={false}
              animate={{
                rotate: tonearmEngaged ? 80 : 46,
                y: tonearmEngaged ? 1 : -1,
              }}
              transition={{ type: 'spring', stiffness: 160, damping: 16 }}
              style={{ transformOrigin: '50% 11%' }}
              className={`pointer-events-none absolute left-[70.83%] top-[56.5%] -translate-x-1/2 w-[7.5%] h-[32%] z-20 ${
                activelySpinning ? 'pixel-needle-bob' : ''
              }`}
            >
              <svg
                viewBox="0 0 12 44"
                className="w-full h-full"
                shapeRendering="crispEdges"
                style={{ imageRendering: 'pixelated' }}
              >
                {/* Pivot cap */}
                <rect x="3" y="2" width="6" height="6" fill={palette.outline} />
                <rect x="4" y="3" width="4" height="4" fill={palette.metal} />
                <rect x="5" y="4" width="2" height="2" fill={palette.accent} />
                {/* Tonearm shaft */}
                <rect x="4" y="8" width="4" height="28" fill={palette.outline} />
                <rect x="5" y="8" width="2" height="27" fill={palette.metal} />
                {/* Cartridge headshell */}
                <rect x="3" y="34" width="6" height="7" fill={palette.outline} />
                <rect x="4" y="35" width="4" height="5" fill={palette.caseLight} />
                {/* Stylus tip */}
                <rect
                  x="5"
                  y="38"
                  width="2"
                  height="2"
                  fill={tonearmEngaged ? '#4ade80' : '#a1a1aa'}
                />
              </svg>
            </motion.div>
          </div>

          {/* Album Title, Artist & Rating */}
          <p className="text-base font-bold text-white mt-1 line-clamp-1">
            {String(album.Album)}
          </p>
          <div className="flex items-center justify-center gap-2 mt-0.5 max-w-full">
            <p className="text-xs text-white/55 truncate">{album.Artist}</p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-white shrink-0">
              <Star className="w-2.5 h-2.5 text-[color:var(--accent-primary)] fill-[color:var(--accent-primary)]" />
              {album.Rating.toFixed(1)}
            </span>
          </div>

          {/* Audio Preview + Persistent Volume Controls */}
          <div className="w-full max-w-[240px] mt-2.5">
            {preview && (
              <>
                <div className="flex items-center justify-center gap-1 text-[10px] text-white/60 truncate">
                  <Music2 className="w-3 h-3 text-[color:var(--accent-primary)] shrink-0" />
                  <span className="truncate">
                    {autoplayBlocked
                      ? `Click record to play: ${preview.trackName}`
                      : audioPlaying
                        ? `30s Preview: ${preview.trackName}`
                        : preview.trackName}
                  </span>
                </div>
                <div className="h-1 bg-white/10 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full rounded-full transition-[width] duration-150"
                    style={{
                      width: `${progress}%`,
                      background: 'var(--accent-primary)',
                    }}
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
                className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3 h-3" />
                ) : (
                  <Volume2 className="w-3 h-3" />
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
                className="w-24 accent-[color:var(--accent-primary)] cursor-pointer"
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
              className="text-[11px] font-semibold text-[color:var(--accent-primary)] hover:underline cursor-pointer"
            >
              Inspect Record →
            </button>
            <span className="text-[10px] text-white/35 hidden sm:inline">
              · Pick from crate below
            </span>
          </div>
        </>
      ) : (
        <div className="py-6 text-center">
          <Disc3 className="w-10 h-10 text-white/20 mx-auto mb-2" />
          <p className="text-xs text-white/50 mb-3">No albums in your crate yet.</p>
          <button
            type="button"
            onClick={onNavigateAdd}
            className="px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent-primary)' }}
          >
            Add First Album
          </button>
        </div>
      )}
    </div>
  );
}
