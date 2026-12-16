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
  Moon,
  Sun,
  Play,
} from 'lucide-react';
import type { AlbumEntry } from '../../types/album';
import type { BinTheme } from '../../types/wallStudio';
import { getAlbumKey } from '../../lib/wallStudioStore';
import { getPixelTheme, pixelShadow } from './pixelTheme';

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
  { id: 'cupid-pink', label: 'CUPID PINK' },
  { id: 'sky-blue', label: 'SKY BLUE' },
  { id: 'cream-arcade', label: 'ARCADE' },
  { id: 'dark-lofi', label: 'LO-FI' },
  { id: 'gameboy-mint', label: 'GAMEBOY' },
  { id: 'neon-cyber', label: 'NEON CYBER' },
  { id: 'sunset-peach', label: 'SUNSET' },
  { id: 'site-theme', label: 'SITE THEME' },
];

function ratingTierLabel(r: number): string {
  if (r >= 9.5) return 'GRAIL';
  if (r >= 9.0) return 'CLASSIC';
  if (r >= 8.0) return 'GREAT';
  if (r >= 7.0) return 'GOOD';
  if (r >= 5.5) return 'DECENT';
  return 'MEH';
}

export default function PixelAlbumBin({
  allAlbums,
  currentlyPlayingKey,
  binTheme,
  binDarkMode,
  onChangeBinTheme,
  onToggleDarkMode,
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

  const t = getPixelTheme(binTheme, binDarkMode);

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
    else if (sortBy === 'year') list.sort((a, b) => b['Release Year'] - a['Release Year']);
    else list.sort((a, b) => String(a.Album).localeCompare(String(b.Album)));

    return list;
  }, [allAlbums, search, sortBy]);

  const safeIndex = binAlbums.length === 0 ? 0 : Math.min(activeIndex, binAlbums.length - 1);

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
  const activeIsSpinning = Boolean(activeKey && currentlyPlayingKey === activeKey);

  const visibleSlice = useMemo(() => {
    const items: { album: AlbumEntry; index: number; offset: number }[] = [];
    for (let offset = -2; offset <= 5; offset++) {
      const idx = safeIndex + offset;
      if (idx >= 0 && idx < binAlbums.length) {
        items.push({ album: binAlbums[idx], index: idx, offset });
      }
    }
    return items;
  }, [binAlbums, safeIndex]);

  const filledStars = activeAlbum ? Math.round(activeAlbum.Rating / 2) : 0;

  return (
    <div
      className="relative rounded-none p-4 sm:p-5 transition-colors duration-300"
      style={{
        backgroundColor: t.shellBg,
        border: `4px solid ${t.shellBorder}`,
        boxShadow: pixelShadow(t.shellBorder, 6),
        color: t.textMain,
        imageRendering: 'pixelated',
      }}
    >
      {/* ── Pixel Header Bar ── */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b-4"
        style={{ borderColor: t.shellBorder }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-8 h-8 flex items-center justify-center"
            style={{
              backgroundColor: t.accent,
              color: t.accentText,
              border: `3px solid ${t.shellBorder}`,
              boxShadow: pixelShadow(t.shellBorder, 2),
            }}
          >
            <Disc3 className="w-4 h-4" />
          </div>
          <div>
            <h2
              className="text-xs sm:text-sm tracking-tight leading-none"
              style={{ fontFamily: '"Press Start 2P", monospace' }}
            >
              RECORD BIN
            </h2>
            <p
              className="text-sm sm:text-base leading-none mt-1"
              style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
            >
              {binAlbums.length} records • flip &amp; click PLAY to spin on turntable
            </p>
          </div>
        </div>

        {/* Search, Sort, Theme & Dark Mode Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1.5 px-2 py-1"
            style={{
              backgroundColor: t.badgeBg,
              border: `2px solid ${t.shellBorder}`,
            }}
          >
            <Search className="w-3.5 h-3.5 opacity-60" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Search bin..."
              className="bg-transparent text-sm w-28 sm:w-36 focus:outline-none"
              style={{ fontFamily: '"VT323", monospace', color: t.textMain }}
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as BinSort);
              setActiveIndex(0);
            }}
            className="px-2 py-1 text-sm cursor-pointer focus:outline-none"
            style={{
              fontFamily: '"VT323", monospace',
              backgroundColor: t.badgeBg,
              border: `2px solid ${t.shellBorder}`,
              color: t.textMain,
            }}
          >
            <option value="rating">SORT: RATING</option>
            <option value="year">SORT: YEAR</option>
            <option value="alpha">SORT: A → Z</option>
          </select>

          <select
            value={binTheme}
            onChange={(e) => onChangeBinTheme(e.target.value as BinTheme)}
            aria-label="Pixel theme"
            className="px-2 py-1 text-sm cursor-pointer focus:outline-none"
            style={{
              fontFamily: '"VT323", monospace',
              backgroundColor: t.badgeBg,
              border: `2px solid ${t.shellBorder}`,
              color: t.textMain,
            }}
          >
            {BIN_THEMES.map((opt) => (
              <option key={opt.id} value={opt.id}>
                THEME: {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleDarkMode}
            title={binDarkMode ? 'Switch to Light Pastel Mode' : 'Switch to Dark Mode'}
            className="flex items-center gap-1 px-2.5 py-1 text-sm font-bold cursor-pointer transition-transform active:translate-y-0.5"
            style={{
              fontFamily: '"VT323", monospace',
              backgroundColor: t.btnBg,
              color: t.textMain,
              border: `2px solid ${t.shellBorder}`,
              boxShadow: pixelShadow(t.shellBorder, 2),
            }}
          >
            {binDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {binDarkMode ? 'LIGHT' : 'DARK'}
          </button>
        </div>
      </div>

      {/* ── Main 3D Angled Pixel-Art Crate Stage ── */}
      {binAlbums.length === 0 ? (
        <div
          className="py-14 text-center border-4 border-dashed"
          style={{ borderColor: t.shellBorder, backgroundColor: t.badgeBg }}
        >
          <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-60" />
          <p className="text-xs" style={{ fontFamily: '"Press Start 2P", monospace' }}>
            BIN IS EMPTY!
          </p>
          <p
            className="text-lg mt-2"
            style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
          >
            {search ? 'No matching records found.' : 'Add some albums to start flipping through your crate.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left/Center: 3D Angled Isometric Pixel-Art Crate */}
          <div
            className="lg:col-span-7 relative flex flex-col items-center pt-12 pb-3 select-none"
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
            {/* ── FLOATING RATING BADGE ABOVE THE BIN ── */}
            {activeAlbum && (
              <div
                key={`rating-${activeKey}`}
                className="pixel-float-bob relative z-40 mb-2 flex items-center gap-2.5 px-3.5 py-2"
                style={{
                  backgroundColor: t.badgeBg,
                  border: `3px solid ${t.shellBorder}`,
                  boxShadow: pixelShadow(t.shellBorder, 4),
                }}
              >
                <div
                  className="px-2 py-1 text-xs leading-none"
                  style={{
                    fontFamily: '"Press Start 2P", monospace',
                    backgroundColor: t.accent,
                    color: t.accentText,
                    border: `2px solid ${t.shellBorder}`,
                  }}
                >
                  {activeAlbum.Rating.toFixed(1)}
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-0.5 text-sm leading-none">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <span
                        key={i}
                        style={{
                          color: i < filledStars ? t.starColor : t.textMuted,
                          opacity: i < filledStars ? 1 : 0.3,
                        }}
                      >
                        ★
                      </span>
                    ))}
                  </div>
                  <span
                    className="text-xs leading-none mt-1 tracking-wider"
                    style={{
                      fontFamily: '"Press Start 2P", monospace',
                      fontSize: '8px',
                      color: t.textMuted,
                    }}
                  >
                    {ratingTierLabel(activeAlbum.Rating)}
                  </span>
                </div>
                <div
                  className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45"
                  style={{
                    backgroundColor: t.badgeBg,
                    borderRight: `3px solid ${t.shellBorder}`,
                    borderBottom: `3px solid ${t.shellBorder}`,
                  }}
                />
              </div>
            )}

            {/* ── 3D Isometric Angled Pixel Crate Container ── */}
            <div
              className="relative w-full max-w-[390px] h-[286px] flex items-end justify-center"
              style={{ perspective: '1050px' }}
            >
              {/* Back-angled 3D pixel crate shell (SVG for crisp 3D angled side walls + shadow) */}
              <svg
                viewBox="0 0 200 130"
                className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[360px] h-[234px] pointer-events-none"
                shapeRendering="crispEdges"
                style={{ imageRendering: 'pixelated' }}
              >
                {/* Hard pixel ground shadow */}
                <polygon
                  points="14,118 172,126 196,104 184,96 24,108"
                  fill="rgba(0,0,0,0.42)"
                />
                {/* Crate back wall */}
                <polygon
                  points="36,22 174,16 174,94 36,100"
                  fill={t.crateInner}
                  stroke={t.shellBorder}
                  strokeWidth="2.5"
                />
                {/* Left angled inner side wall */}
                <polygon
                  points="18,46 36,22 36,100 18,116"
                  fill={t.crateLip}
                  stroke={t.shellBorder}
                  strokeWidth="2.5"
                />
                {/* Right angled outer side wall */}
                <polygon
                  points="162,42 174,16 174,94 162,116"
                  fill={t.crateLip}
                  stroke={t.shellBorder}
                  strokeWidth="2.5"
                />
                {/* Slats on right angled wall */}
                <line x1="164" y1="64" x2="173" y2="42" stroke={t.shellBorder} strokeWidth="1.5" />
                <line x1="164" y1="86" x2="173" y2="66" stroke={t.shellBorder} strokeWidth="1.5" />
              </svg>

              {/* Stacked 3D Records inside the angled crate */}
              <div
                className="relative w-[192px] h-[192px] mb-11"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {visibleSlice.map(({ album, index, offset }) => {
                  const key = getAlbumKey(album);
                  const hasCover = album.CoverArt && album.CoverArt !== 'Not Found';
                  const isActive = offset === 0;
                  const isFlippedPast = offset < 0;
                  const isLaunching = launchingKey === key;
                  const isSpinningNow = currentlyPlayingKey === key;

                  let transform: string;
                  let opacity = 1;
                  let zIdx: number;

                  if (isLaunching) {
                    transform = 'translateZ(72px) translateY(-44px) rotateY(-8deg) rotateX(2deg) scale(1.06)';
                    zIdx = 90;
                  } else if (isActive) {
                    transform = 'translateZ(40px) translateY(-10px) rotateY(-8deg) rotateX(-4deg)';
                    zIdx = 50;
                  } else if (isFlippedPast) {
                    const abs = Math.abs(offset);
                    transform = `translateZ(${64 + abs * 14}px) translateY(${44 + abs * 10}px) rotateY(-8deg) rotateX(-66deg)`;
                    opacity = abs === 1 ? 0.88 : 0.45;
                    zIdx = 55 + abs;
                  } else {
                    transform = `translateZ(${-offset * 32}px) translateY(${-offset * 14}px) translateX(${offset * 5}px) rotateY(-8deg) rotateX(-16deg)`;
                    opacity = Math.max(0.4, 1 - offset * 0.13);
                    zIdx = 30 - offset;
                  }

                  return (
                    <div
                      key={key}
                      onClick={() => {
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
                        transition:
                          'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.28s ease',
                        border: `3px solid ${t.shellBorder}`,
                        boxShadow: isActive
                          ? `0 14px 28px rgba(0,0,0,0.45), 0 0 0 3px ${t.accent}`
                          : '0 6px 14px rgba(0,0,0,0.4)',
                      }}
                      className="absolute inset-0 bg-zinc-900 cursor-pointer overflow-visible group"
                      title={
                        isActive
                          ? `Click to spin "${String(album.Album)}" on turntable`
                          : `Flip to ${String(album.Album)}`
                      }
                    >
                      {/* Vinyl disc peeking & launching out of the sleeve when selected! */}
                      <AnimatePresence>
                        {isLaunching && (
                          <motion.div
                            initial={{ y: 8, opacity: 1, scale: 0.92 }}
                            animate={{ y: -115, opacity: 0, scale: 0.85, rotate: 90 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.48, ease: 'easeOut' }}
                            className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-6 w-[148px] h-[148px] rounded-full -z-10 flex items-center justify-center"
                            style={{
                              background:
                                'repeating-radial-gradient(circle, #18181f 0px, #18181f 3px, #2b2b36 4px, #111116 6px)',
                              border: `3px solid ${t.shellBorder}`,
                            }}
                          >
                            <div
                              className="w-12 h-12 rounded-full"
                              style={{
                                backgroundColor: t.accent,
                                border: `2px solid ${t.shellBorder}`,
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

                        <div className="absolute top-0 left-0 right-0 h-1.5 bg-white/25" />

                        {isSpinningNow && (
                          <div
                            className="absolute top-2 left-2 px-1.5 py-0.5 text-[7px] flex items-center gap-1"
                            style={{
                              fontFamily: '"Press Start 2P", monospace',
                              backgroundColor: t.accent,
                              color: t.accentText,
                              border: `2px solid ${t.shellBorder}`,
                            }}
                          >
                            <Disc3 className="w-2.5 h-2.5 animate-spin" /> SPINNING
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 3D Pixel Crate Front Wall */}
              <div
                className="absolute bottom-1 w-[312px] h-[72px] z-[70] flex flex-col items-center justify-center pointer-events-none"
                style={{
                  backgroundColor: t.crateFront,
                  border: `4px solid ${t.shellBorder}`,
                  boxShadow: pixelShadow(t.shellBorder, 5),
                }}
              >
                {/* Top pixel lip */}
                <div
                  className="absolute top-0 left-0 right-0 h-3 border-b-4"
                  style={{ backgroundColor: t.crateLip, borderColor: t.shellBorder }}
                />
                {/* Crate horizontal wood/arcade slat groove */}
                <div
                  className="absolute top-7 left-2 right-2 h-0.5 opacity-40"
                  style={{ backgroundColor: t.shellBorder }}
                />
                {/* Corner pixel brackets */}
                <div
                  className="absolute bottom-0 left-0 w-3 h-3 border-t-2 border-r-2"
                  style={{ backgroundColor: '#d4d4d8', borderColor: t.shellBorder }}
                />
                <div
                  className="absolute bottom-0 right-0 w-3 h-3 border-t-2 border-l-2"
                  style={{ backgroundColor: '#d4d4d8', borderColor: t.shellBorder }}
                />

                <div
                  className="relative z-10 mt-2 px-4 py-1"
                  style={{
                    backgroundColor: t.badgeBg,
                    border: `2px solid ${t.shellBorder}`,
                    fontFamily: '"Press Start 2P", monospace',
                    fontSize: '9px',
                    color: t.textMain,
                  }}
                >
                  {safeIndex + 1} / {binAlbums.length}
                </div>
              </div>
            </div>

            {/* ── Prev / Next Pixel Controls ── */}
            <div className="mt-4 flex items-center gap-3">
              <button
                type="button"
                onClick={stepPrev}
                disabled={safeIndex <= 0}
                className="flex items-center gap-1.5 px-3.5 py-2 text-[10px] disabled:opacity-40 cursor-pointer transition-transform active:translate-y-0.5"
                style={{
                  fontFamily: '"Press Start 2P", monospace',
                  backgroundColor: t.btnBg,
                  border: `3px solid ${t.shellBorder}`,
                  boxShadow: pixelShadow(t.shellBorder, 3),
                  color: t.textMain,
                }}
              >
                <ChevronLeft className="w-4 h-4" /> PREV
              </button>

              <button
                type="button"
                onClick={stepNext}
                disabled={safeIndex >= binAlbums.length - 1}
                className="flex items-center gap-1.5 px-3.5 py-2 text-[10px] disabled:opacity-40 cursor-pointer transition-transform active:translate-y-0.5"
                style={{
                  fontFamily: '"Press Start 2P", monospace',
                  backgroundColor: t.btnBg,
                  border: `3px solid ${t.shellBorder}`,
                  boxShadow: pixelShadow(t.shellBorder, 3),
                  color: t.textMain,
                }}
              >
                NEXT <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right: Active Record Info & Play Action Plaque */}
          {activeAlbum && (
            <div
              className="lg:col-span-5 p-4 space-y-4"
              style={{
                backgroundColor: t.badgeBg,
                border: `4px solid ${t.shellBorder}`,
                boxShadow: pixelShadow(t.shellBorder, 4),
              }}
            >
              <div>
                <span
                  className="inline-block px-2 py-0.5 text-[9px] mb-2"
                  style={{
                    fontFamily: '"Press Start 2P", monospace',
                    backgroundColor: activeIsSpinning ? t.accent : t.crateFront,
                    border: `2px solid ${t.shellBorder}`,
                    color: activeIsSpinning ? t.accentText : t.textMain,
                  }}
                >
                  {activeIsSpinning ? 'SPINNING ON PLAYER' : 'NOW BROWSING'}
                </span>
                <h3
                  className="text-2xl sm:text-3xl font-bold leading-tight break-words"
                  style={{ fontFamily: '"VT323", monospace', color: t.textMain }}
                >
                  {String(activeAlbum.Album)}
                </h3>
                <p
                  className="text-xl leading-tight"
                  style={{ fontFamily: '"VT323", monospace', color: t.textMuted }}
                >
                  by {activeAlbum.Artist}
                </p>
              </div>

              <div
                className="grid grid-cols-3 gap-2 py-2 border-y-2 text-center"
                style={{ borderColor: t.shellBorder, fontFamily: '"VT323", monospace' }}
              >
                <div>
                  <div className="text-xs opacity-60">YEAR</div>
                  <div className="text-lg font-bold">{activeAlbum['Release Year']}</div>
                </div>
                <div>
                  <div className="text-xs opacity-60">LENGTH</div>
                  <div className="text-lg font-bold">{activeAlbum.Length || '—'}</div>
                </div>
                <div>
                  <div className="text-xs opacity-60">GENRE</div>
                  <div className="text-lg font-bold truncate px-1">
                    {activeAlbum.Genre?.split(',')[0]?.trim() || '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerPlayRecord(activeAlbum)}
                  className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-[10px] cursor-pointer transition-transform active:translate-y-0.5"
                  style={{
                    fontFamily: '"Press Start 2P", monospace',
                    backgroundColor: t.accent,
                    color: t.accentText,
                    border: `3px solid ${t.shellBorder}`,
                    boxShadow: pixelShadow(t.shellBorder, 3),
                  }}
                >
                  <Play className="w-3.5 h-3.5" />
                  {activeIsSpinning ? 'REPLAY' : 'PLAY RECORD'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectAlbum(activeAlbum)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-[10px] cursor-pointer transition-transform active:translate-y-0.5"
                  style={{
                    fontFamily: '"Press Start 2P", monospace',
                    backgroundColor: t.shellBg,
                    color: t.textMain,
                    border: `3px solid ${t.shellBorder}`,
                    boxShadow: pixelShadow(t.shellBorder, 3),
                  }}
                >
                  <Eye className="w-3.5 h-3.5" /> INFO
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
