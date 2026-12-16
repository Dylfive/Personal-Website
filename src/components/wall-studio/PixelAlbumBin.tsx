import { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  Disc3,
  Music,
  Eye,
  Play,
  Star,
} from 'lucide-react';
import type { AlbumEntry } from '../../types/album';
import type { BinTheme } from '../../types/wallStudio';
import { getAlbumKey } from '../../lib/wallStudioStore';
import {
  PixelGrid,
  getStudioPixelPalette,
  type PixelRun,
  type StudioPixelPalette,
} from '../pixelArtDraw';

interface PixelAlbumBinProps {
  allAlbums: AlbumEntry[];
  currentlyPlayingKey?: string;
  binTheme: BinTheme;
  binDarkMode: boolean;
  onChangeBinTheme: (theme: BinTheme) => void;
  onToggleDarkMode: () => void;
  onSelectRecordToPlay: (album: AlbumEntry) => void;
  onInspectAlbum: (album: AlbumEntry) => void;
}

type BinSort = 'rating' | 'year' | 'alpha';

const BIN_THEMES: { id: BinTheme; label: string }[] = [
  { id: 'site-theme', label: 'Studio (Match Theme)' },
  { id: 'cupid-pink', label: 'Rosewood Pink' },
  { id: 'sky-blue', label: 'Cobalt Blue' },
  { id: 'cream-arcade', label: 'Warm Walnut' },
  { id: 'dark-lofi', label: 'Midnight Lo-Fi' },
  { id: 'gameboy-mint', label: 'Mint Studio' },
  { id: 'neon-cyber', label: 'Neon Violet' },
  { id: 'sunset-peach', label: 'Sunset Amber' },
];

function ratingTierLabel(r: number): string {
  if (r >= 9.5) return 'GRAIL';
  if (r >= 9.0) return 'CLASSIC';
  if (r >= 8.0) return 'GREAT';
  if (r >= 7.0) return 'GOOD';
  if (r >= 5.5) return 'DECENT';
  return 'MEH';
}

function buildCrateLayers(p: StudioPixelPalette): {
  backRuns: PixelRun[];
  frontRuns: PixelRun[];
} {
  // Square-front, low-profile 3D elevated crate on a 116x96 integer pixel grid
  // Front rim: (10,72)-(88,72), height 14px (72..86), depth offset (+14, -26)
  const back = new PixelGrid(116, 96);

  // Hard ground shadow
  back.fillPoly(
    [
      [12, 87],
      [90, 87],
      [108, 60],
      [102, 58],
      [88, 84],
      [12, 84],
    ],
    'rgba(0,0,0,0.42)'
  );

  // Inner back wall: (24,46) -> (102,46) -> (102,60) -> (24,72)
  back.fillPoly(
    [
      [24, 46],
      [102, 46],
      [102, 60],
      [24, 72],
    ],
    p.crateInner
  );
  // Inner left side wall: (10,72) -> (24,46) -> (24,72) -> (10,86)
  back.fillPoly(
    [
      [10, 72],
      [24, 46],
      [24, 72],
      [10, 86],
    ],
    p.crateSide
  );
  // Back top rim lip
  back.fillPoly(
    [
      [23, 44],
      [103, 44],
      [102, 47],
      [24, 47],
    ],
    p.crateLip
  );
  back.line(23, 43, 103, 43, p.outline);
  back.line(10, 71, 23, 44, p.outline);
  back.line(102, 44, 102, 47, p.outline);

  // Layer 2: Low-profile horizontal front slatted wall + angled right side wall
  const front = new PixelGrid(116, 96);

  // Front crate wall: (10,72) -> (88,72) -> (88,86) -> (10,86) (only 14px tall!)
  const frontPoly: [number, number][] = [
    [10, 72],
    [88, 72],
    [88, 86],
    [10, 86],
  ];
  front.fillPoly(frontPoly, p.crateFront);
  // Top lip highlight strip
  front.rect(11, 73, 76, 2, p.crateLip);
  // Horizontal crate plank groove
  front.line(11, 79, 87, 79, p.outline);
  front.outlinePoly(frontPoly, p.outline);

  // Outer right side wall: (88,72) -> (102,46) -> (102,60) -> (88,86)
  const sidePoly: [number, number][] = [
    [88, 72],
    [102, 46],
    [102, 60],
    [88, 86],
  ];
  front.fillPoly(sidePoly, p.crateSide);
  // Side plank groove matching front
  front.line(89, 79, 101, 54, p.outline);
  front.outlinePoly(sidePoly, p.outline);

  // Flush outlined corner brackets
  // Front-left
  front.rect(10, 81, 5, 5, p.outline);
  front.rect(11, 82, 3, 3, p.metal);
  // Front-right (3D wrapped)
  front.rect(84, 81, 5, 5, p.outline);
  front.rect(85, 82, 3, 3, p.metal);
  // Back-right
  front.rect(98, 56, 4, 4, p.outline);
  front.rect(99, 57, 2, 2, p.metalShade);

  return { backRuns: back.toRuns(), frontRuns: front.toRuns() };
}

export default function PixelAlbumBin({
  allAlbums,
  currentlyPlayingKey,
  binTheme,
  binDarkMode,
  onChangeBinTheme,
  onSelectRecordToPlay,
  onInspectAlbum,
}: PixelAlbumBinProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<BinSort>('rating');
  const [activeIndex, setActiveIndex] = useState(0);
  const [launchingKey, setLaunchingKey] = useState<string | null>(null);
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (launchTimerRef.current) window.clearTimeout(launchTimerRef.current);
    };
  }, []);

  const palette = useMemo(
    () => getStudioPixelPalette(binTheme, binDarkMode),
    [binTheme, binDarkMode]
  );
  const { backRuns, frontRuns } = useMemo(
    () => buildCrateLayers(palette),
    [palette]
  );

  const binAlbums = useMemo(() => {
    let list = [...allAlbums];

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (a) =>
          String(a.Album).toLowerCase().includes(q) ||
          a.Artist.toLowerCase().includes(q) ||
          a.Genre.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'rating') list.sort((a, b) => b.Rating - a.Rating);
    else if (sortBy === 'year')
      list.sort((a, b) => b['Release Year'] - a['Release Year']);
    else list.sort((a, b) => String(a.Album).localeCompare(String(b.Album)));

    return list;
  }, [allAlbums, search, sortBy]);

  const safeIndex =
    binAlbums.length === 0 ? 0 : Math.min(activeIndex, binAlbums.length - 1);

  const stepPrev = () => {
    if (binAlbums.length === 0) return;
    setActiveIndex(Math.max(0, safeIndex - 1));
  };

  const stepNext = () => {
    if (binAlbums.length === 0) return;
    setActiveIndex(Math.min(binAlbums.length - 1, safeIndex + 1));
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 8 && Math.abs(e.deltaX) < 8) return;
    if (e.deltaY > 0 || e.deltaX > 0) stepNext();
    else stepPrev();
  };

  const triggerPlayRecord = (album: AlbumEntry) => {
    const key = getAlbumKey(album);
    setLaunchingKey(key);
    onSelectRecordToPlay(album);
    if (launchTimerRef.current) window.clearTimeout(launchTimerRef.current);
    launchTimerRef.current = window.setTimeout(() => {
      setLaunchingKey(null);
    }, 520);
  };

  const activeAlbum = binAlbums[safeIndex] ?? null;
  const activeKey = activeAlbum ? getAlbumKey(activeAlbum) : '';
  const activeIsSpinning = Boolean(
    activeKey && currentlyPlayingKey === activeKey
  );

  // Render upcoming stack behind active record + smoothly exit flipped-past record
  const visibleSlice = useMemo(() => {
    const items: { album: AlbumEntry; index: number; offset: number }[] = [];
    for (let offset = -1; offset <= 3; offset++) {
      const idx = safeIndex + offset;
      if (idx >= 0 && idx < binAlbums.length) {
        items.push({ album: binAlbums[idx], index: idx, offset });
      }
    }
    return items;
  }, [binAlbums, safeIndex]);

  const filledStars = activeAlbum ? Math.round(activeAlbum.Rating / 2) : 0;

  return (
    <div className="bg-black/35 backdrop-blur-md rounded-2xl border border-white/10 p-4 sm:p-5">
      {/* ── Sleek Dashboard Header Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-white/15"
            style={{
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 28%, transparent), transparent)',
              color: 'var(--accent-primary)',
            }}
          >
            <Disc3 className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white tracking-tight">
                Record Crate
              </h3>
              <span className="text-[11px] text-white/45 font-medium">
                {binAlbums.length} vinyl{binAlbums.length !== 1 ? 's' : ''}
              </span>
            </div>
            <p className="text-xs text-white/45">
              Flip through your collection and drop any record onto the turntable
            </p>
          </div>
        </div>

        {/* Search, Sort & Pixel Palette Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/10">
            <Search className="w-3.5 h-3.5 text-white/40" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Search crate..."
              className="bg-transparent text-xs text-white placeholder:text-white/35 w-28 sm:w-36 focus:outline-none"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as BinSort);
              setActiveIndex(0);
            }}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] border border-white/10 text-white/80 cursor-pointer focus:outline-none"
          >
            <option value="rating" className="bg-[#16161d]">
              Sort: Rating
            </option>
            <option value="year" className="bg-[#16161d]">
              Sort: Year
            </option>
            <option value="alpha" className="bg-[#16161d]">
              Sort: A → Z
            </option>
          </select>

          <select
            value={binTheme}
            onChange={(e) => onChangeBinTheme(e.target.value as BinTheme)}
            aria-label="Turntable and crate palette"
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.05] border border-white/10 text-white/80 cursor-pointer focus:outline-none"
          >
            {BIN_THEMES.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-[#16161d]">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Main 3D Angled Crate Stage ── */}
      {binAlbums.length === 0 ? (
        <div className="py-12 text-center rounded-xl border border-dashed border-white/15 bg-black/20">
          <Sparkles className="w-7 h-7 mx-auto mb-2 text-white/30" />
          <p className="text-sm font-semibold text-white/75">Crate is empty</p>
          <p className="text-xs text-white/45 mt-1">
            {search
              ? 'No matching records found.'
              : 'Add some albums to start flipping through your crate.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left/Center: Unified 3D Isometric Pixel Crate + Records Inside */}
          <div
            className="lg:col-span-7 relative flex flex-col items-center pt-4 pb-2 select-none"
            onWheel={handleWheel}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                stepPrev();
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                stepNext();
              }
            }}
          >
            {/* Unified Crate Container (aspect 116:96 matches SVG pixel grid) */}
            <div
              className="relative w-full max-w-[390px] aspect-[116/96]"
              style={{ perspective: '950px' }}
            >
              {/* Layer 1: Crate Back & Inner Walls */}
              <svg
                viewBox="0 0 116 96"
                className="absolute inset-0 w-full h-full z-10 pointer-events-none"
                shapeRendering="crispEdges"
                style={{ imageRendering: 'pixelated' }}
              >
                {backRuns.map((r, i) => (
                  <rect
                    key={i}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={1}
                    fill={r.color}
                  />
                ))}
              </svg>

              {/* Layer 2: Square-Facing Record Sleeves Seated Inside Low-Profile Crate */}
              <div
                className="absolute left-[16.5%] top-[19.5%] w-[52%] aspect-square z-20"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {visibleSlice.map(({ album, index, offset }) => {
                  const key = getAlbumKey(album);
                  const hasCover =
                    album.CoverArt && album.CoverArt !== 'Not Found';
                  const isActive = offset === 0;
                  const isPast = offset < 0;
                  const isLaunching = launchingKey === key;
                  const isSpinningNow = currentlyPlayingKey === key;

                  let transform: string;
                  let opacity = 1;
                  let zIdx: number;

                  if (isLaunching) {
                    transform =
                      'translateX(0px) translateY(-28px) translateZ(22px) scale(1.04)';
                    zIdx = 40;
                  } else if (isActive) {
                    transform =
                      'translateX(0px) translateY(0px) translateZ(10px)';
                    zIdx = 30;
                  } else if (isPast) {
                    // Slide cleanly forward & fade out so active cover is never blocked
                    transform =
                      'translateX(-28px) translateY(12px) translateZ(20px)';
                    opacity = 0;
                    zIdx = 35;
                  } else {
                    // Step gently up-right matching the crate's (+14, -26) depth angle
                    transform = `translateX(${offset * 12}px) translateY(${-offset * 18}px) translateZ(${10 - offset * 18}px) scale(${1 - offset * 0.025})`;
                    opacity = Math.max(0.5, 1 - offset * 0.14);
                    zIdx = 25 - offset;
                  }

                  return (
                    <div
                      key={key}
                      onClick={() => {
                        if (isPast) return;
                        if (!isActive) {
                          setActiveIndex(index);
                        } else {
                          triggerPlayRecord(album);
                        }
                      }}
                      style={{
                        transform,
                        opacity,
                        zIndex: zIdx,
                        pointerEvents: isPast ? 'none' : 'auto',
                        transition:
                          'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease',
                        border: `3px solid ${palette.outline}`,
                        boxShadow: isActive
                          ? `0 10px 22px rgba(0,0,0,0.55), 0 0 0 2px var(--accent-primary)`
                          : '0 4px 10px rgba(0,0,0,0.45)',
                      }}
                      className="absolute inset-0 bg-zinc-900 cursor-pointer overflow-visible"
                      title={
                        isActive
                          ? `Click to spin "${String(album.Album)}"`
                          : `Flip to ${String(album.Album)}`
                      }
                    >
                      {/* Peeking vinyl edge on active record */}
                      {isActive && !isLaunching && (
                        <div
                          className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 w-[78%] h-4 rounded-t-full -z-10"
                          style={{
                            background:
                              'repeating-radial-gradient(circle at 50% 100%, #1a1a22 0px, #1a1a22 3px, #2b2b38 4px, #111116 6px)',
                            border: `2px solid ${palette.outline}`,
                          }}
                        />
                      )}

                      {/* Vinyl disc launching upward toward turntable on selection */}
                      <AnimatePresence>
                        {isLaunching && (
                          <motion.div
                            initial={{ y: 8, opacity: 1, scale: 0.92 }}
                            animate={{
                              y: -115,
                              opacity: 0,
                              scale: 0.85,
                              rotate: 90,
                            }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.48, ease: 'easeOut' }}
                            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-6 w-[84%] aspect-square rounded-full -z-10 flex items-center justify-center"
                            style={{
                              background:
                                'repeating-radial-gradient(circle, #181820 0px, #181820 3px, #2b2b36 4px, #111116 6px)',
                              border: `3px solid ${palette.outline}`,
                            }}
                          >
                            <div
                              className="w-1/3 h-1/3 rounded-full"
                              style={{
                                backgroundColor: 'var(--accent-primary)',
                                border: `2px solid ${palette.outline}`,
                              }}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="w-full h-full overflow-hidden relative">
                        {hasCover ? (
                          <img
                            src={album.CoverArt}
                            alt={String(album.Album)}
                            className="w-full h-full object-cover"
                            style={{ imageRendering: 'pixelated' }}
                            draggable={false}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-zinc-800">
                            <Music className="w-10 h-10 text-white/30" />
                          </div>
                        )}

                        <div className="absolute top-0 left-0 right-0 h-1 bg-white/25" />

                        {isSpinningNow && (
                          <div
                            className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[9px] font-bold flex items-center gap-1 text-white shadow"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          >
                            <Disc3 className="w-2.5 h-2.5 animate-spin" />
                            Spinning
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Layer 3: Crate Front & Right Slatted Walls (overlaps only bottom ~11% of records) */}
              <svg
                viewBox="0 0 116 96"
                className="absolute inset-0 w-full h-full z-30 pointer-events-none"
                shapeRendering="crispEdges"
                style={{ imageRendering: 'pixelated' }}
              >
                {frontRuns.map((r, i) => (
                  <rect
                    key={i}
                    x={r.x}
                    y={r.y}
                    width={r.w}
                    height={1}
                    fill={r.color}
                  />
                ))}
              </svg>
            </div>

            {/* Crate Flip Controls */}
            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={stepPrev}
                disabled={safeIndex <= 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/85 disabled:opacity-35 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>

              <span className="text-xs font-semibold text-white/55 tabular-nums px-1">
                {safeIndex + 1} / {binAlbums.length}
              </span>

              <button
                type="button"
                onClick={stepNext}
                disabled={safeIndex >= binAlbums.length - 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/85 disabled:opacity-35 cursor-pointer transition-colors"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right: Sleek Active Record Plaque */}
          {activeAlbum && (
            <div className="lg:col-span-5 rounded-xl bg-white/[0.04] border border-white/10 p-4 sm:p-5 space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      activeIsSpinning
                        ? 'text-white'
                        : 'bg-white/10 text-white/75'
                    }`}
                    style={
                      activeIsSpinning
                        ? { backgroundColor: 'var(--accent-primary)' }
                        : undefined
                    }
                  >
                    {activeIsSpinning ? (
                      <>
                        <Disc3 className="w-2.5 h-2.5 animate-spin" />
                        Spinning on Player
                      </>
                    ) : (
                      'Selected in Crate'
                    )}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-0.5 text-xs">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className="w-3 h-3"
                          style={{
                            color:
                              i < filledStars
                                ? 'var(--accent-primary)'
                                : 'rgba(255,255,255,0.2)',
                            fill:
                              i < filledStars
                                ? 'var(--accent-primary)'
                                : 'transparent',
                          }}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-bold text-white">
                      {activeAlbum.Rating.toFixed(1)}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                      · {ratingTierLabel(activeAlbum.Rating)}
                    </span>
                  </div>
                </div>

                <h4 className="text-lg sm:text-xl font-bold text-white leading-snug break-words">
                  {String(activeAlbum.Album)}
                </h4>
                <p className="text-sm text-white/55 mt-0.5">
                  {activeAlbum.Artist}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-white/10 text-center">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">
                    Year
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {activeAlbum['Release Year']}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">
                    Length
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {activeAlbum.Length || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-white/40 font-semibold">
                    Genre
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5 truncate px-1">
                    {activeAlbum.Genre?.split(',')[0]?.trim() || '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerPlayRecord(activeAlbum)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white cursor-pointer transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {activeIsSpinning ? 'Replay on Turntable' : 'Play on Turntable'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectAlbum(activeAlbum)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white/85 cursor-pointer transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" /> Details
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
