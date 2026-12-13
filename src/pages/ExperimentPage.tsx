import { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, Star, Calendar, Clock, Music,
  Loader2,
  FlaskConical, Palette, AlignLeft,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getUserAlbums } from '../lib/albumStore';
import type { AlbumEntry } from '../types/album';
import AlbumDetailModal from '../components/AlbumDetailModal';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash % 360);
  const h2 = (h1 + 120) % 360;
  return `linear-gradient(135deg, hsl(${h1},70%,30%), hsl(${h2},80%,20%))`;
}

/** Extract dominant hue (0-360) from a cover image via hidden canvas. */
async function extractDominantHue(src: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const SIZE = 32;
        canvas.width = SIZE;
        canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(0); return; }
        ctx.drawImage(img, 0, 0, SIZE, SIZE);
        const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
          if (lum > 20 && lum < 235) {
            r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
          }
        }
        if (count === 0) { resolve(0); return; }
        r /= count; g /= count; b /= count;
        const rn = r / 255, gn = g / 255, bn = b / 255;
        const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
        const d = max - min;
        let h = 0;
        if (d !== 0) {
          if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
          else if (max === gn) h = ((bn - rn) / d + 2) / 6;
          else h = ((rn - gn) / d + 4) / 6;
        }
        resolve(Math.round(h * 360));
      } catch { resolve(0); }
    };
    img.onerror = () => resolve(0);
    img.src = src;
  });
}

// ─── Sort options ──────────────────────────────────────────────────────────────

type SortMode = 'rating_desc' | 'rating_asc' | 'recent' | 'year_desc' | 'year_asc' | 'alpha' | 'color';

interface SortOption { key: SortMode; label: string; icon: React.ReactNode }

const SORT_OPTIONS: SortOption[] = [
  { key: 'rating_desc', label: 'Best First',     icon: <Star className="w-3.5 h-3.5" /> },
  { key: 'rating_asc',  label: 'Worst First',    icon: <Star className="w-3.5 h-3.5 opacity-40" /> },
  { key: 'recent',      label: 'Recently Added', icon: <Clock className="w-3.5 h-3.5" /> },
  { key: 'year_desc',   label: 'Newest Release', icon: <Calendar className="w-3.5 h-3.5" /> },
  { key: 'year_asc',    label: 'Oldest Release', icon: <Calendar className="w-3.5 h-3.5 opacity-40" /> },
  { key: 'alpha',       label: 'A → Z',          icon: <AlignLeft className="w-3.5 h-3.5" /> },
  { key: 'color',       label: 'By Color',       icon: <Palette className="w-3.5 h-3.5" /> },
];

function ratingColor(r: number): string {
  if (r >= 9)   return 'var(--accent-primary)';
  if (r >= 7.5) return '#06b6d4';
  if (r >= 6)   return '#3b82f6';
  if (r >= 4)   return '#f59e0b';
  return '#ef4444';
}

// ─── Album Tile ───────────────────────────────────────────────────────────────
type DisplayAlbum = AlbumEntry & { _globalRank: number };

function AlbumTile({
  album,
  onClick,
  showRank,
}: {
  album: DisplayAlbum;
  onClick: () => void;
  showRank: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const hasCover = album.CoverArt && album.CoverArt !== 'Not Found';
  const color = ratingColor(album.Rating);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      transition={{ duration: 0.22 }}
      className="relative aspect-square rounded-xl overflow-hidden cursor-pointer"
      style={{
        boxShadow: hovered
          ? `0 0 0 2px ${color}, 0 12px 36px rgba(0,0,0,0.7)`
          : '0 2px 8px rgba(0,0,0,0.5)',
        transform: hovered ? 'scale(1.07) translateZ(0)' : 'scale(1) translateZ(0)',
        transition: 'box-shadow 0.18s ease, transform 0.18s ease',
        zIndex: hovered ? 10 : 1,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      {hasCover ? (
        <img
          src={album.CoverArt}
          alt={`${String(album.Album)} by ${album.Artist}`}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{ background: generateGradient(String(album.Album) + album.Artist) }}
        >
          <Music className="w-6 h-6 text-white/20" />
        </div>
      )}

      {/* Rank badge */}
      {showRank && album._globalRank > 0 && (
        <div className="absolute top-1 left-1 bg-black/75 backdrop-blur-sm rounded px-1 py-0.5 z-10">
          <span className="text-[8px] font-black text-white leading-none">#{album._globalRank}</span>
        </div>
      )}

      {/* Rating badge */}
      <div
        className="absolute top-1 right-1 rounded px-1 py-0.5 z-10 text-[8px] font-black leading-none"
        style={{ background: `${color}cc`, color: '#fff', backdropFilter: 'blur(4px)' }}
      >
        {album.Rating.toFixed(1)}
      </div>

      {/* Hover overlay */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute inset-0 flex flex-col justify-end z-20"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.93) 50%, transparent 100%)' }}
          >
            <div className="p-2">
              <p className="text-white text-[11px] font-bold leading-tight truncate">{String(album.Album)}</p>
              <p className="text-white/55 text-[10px] truncate mt-0.5">{album.Artist}</p>
              <p className="text-white/35 text-[9px] mt-0.5">{album['Release Year']}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ExperimentPage() {
  const { user } = useAuth();
  const [albums, setAlbums] = useState<AlbumEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortMode, setSortMode] = useState<SortMode>('rating_desc');
  const [search, setSearch] = useState('');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hues, setHues] = useState<Map<string, number>>(new Map());
  const [colorExtracting, setColorExtracting] = useState(false);
  const extractionStarted = useRef(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const data = await getUserAlbums(user?.id);
      setAlbums(data.filter((a) => !a.IsHidden));
      setLoading(false);
    }
    load();
  }, [user?.id]);

  // Trigger color extraction when color sort is first selected
  useEffect(() => {
    if (sortMode !== 'color' || extractionStarted.current || albums.length === 0) return;
    extractionStarted.current = true;
    setColorExtracting(true);
    const withCovers = albums.filter((a) => a.CoverArt && a.CoverArt !== 'Not Found');
    const newMap = new Map<string, number>();
    let remaining = withCovers.length;
    if (remaining === 0) { setColorExtracting(false); return; }
    withCovers.forEach(async (a) => {
      const key = String(a.Album) + a.Artist;
      const hue = await extractDominantHue(a.CoverArt!);
      newMap.set(key, hue);
      remaining--;
      if (remaining === 0) {
        setHues(new Map(newMap));
        setColorExtracting(false);
      }
    });
  }, [sortMode, albums]);

  const albumKey = useCallback((a: AlbumEntry) => String(a.Album) + a.Artist, []);

  const byRating = useMemo(() => [...albums].sort((a, b) => b.Rating - a.Rating), [albums]);

  const deferredSearch = useDeferredValue(search);

  const displayAlbums: DisplayAlbum[] = useMemo(() => {
    const q = deferredSearch.toLowerCase().trim();
    let result = albums.filter((a) =>
      !q ||
      String(a.Album).toLowerCase().includes(q) ||
      a.Artist.toLowerCase().includes(q) ||
      a.Genre.toLowerCase().includes(q)
    );

    result = [...result].sort((a, b) => {
      switch (sortMode) {
        case 'rating_desc': return b.Rating - a.Rating;
        case 'rating_asc':  return a.Rating - b.Rating;
        case 'year_desc':   return b['Release Year'] - a['Release Year'];
        case 'year_asc':    return a['Release Year'] - b['Release Year'];
        case 'alpha':       return String(a.Album).localeCompare(String(b.Album));
        case 'color': {
          const ha = hues.get(albumKey(a)) ?? 999;
          const hb = hues.get(albumKey(b)) ?? 999;
          return ha - hb;
        }
        case 'recent':
          return (a.RankOrder ?? 9999) - (b.RankOrder ?? 9999);
        default: return 0;
      }
    });

    return result.map((a) => ({
      ...a,
      _globalRank: byRating.findIndex((x) => String(x.Album) === String(a.Album) && x.Artist === a.Artist) + 1,
    }));
  }, [albums, deferredSearch, sortMode, hues, albumKey, byRating]);

  const selectedAlbum = selectedIdx !== null ? displayAlbums[selectedIdx] ?? null : null;

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-80px)] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, ease: 'linear', duration: 1 }}
          className="w-10 h-10 border-2 border-white/20 border-t-accent-amber rounded-full"
        />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-80px)] px-4 py-10 relative overflow-hidden">
      {/* Ambient blobs */}
      <div className="absolute top-0 left-1/4 w-[700px] h-[600px] bg-accent-amber/[0.03] rounded-full blur-[160px] pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-[600px] h-[500px] bg-purple-500/[0.03] rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-1/2 left-0 w-[400px] h-[400px] bg-cyan-500/[0.02] rounded-full blur-[120px] pointer-events-none" />

      <div className="container mx-auto relative z-10 max-w-7xl">
        {/* Hero */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent-amber/10 border border-accent-amber/20 mb-4">
            <FlaskConical className="w-3.5 h-3.5 text-accent-amber" />
            <span className="text-xs text-accent-amber/80 font-bold uppercase tracking-wider">Experiment</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-serif font-black mb-3">
            Album <span className="gradient-text">Wall</span>
          </h1>
          <p className="text-white/40 text-sm max-w-xs mx-auto leading-relaxed">
            {albums.length} albums · hover to preview · click for details & AI picks
          </p>
        </div>

        {/* Controls panel */}
        <div className="glass-panel rounded-3xl border border-white/10 p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between mb-4">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
              <input
                id="experiment-search"
                type="text"
                placeholder="Search albums, artists, genres…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-full py-2 pl-10 pr-9 text-sm text-white placeholder-white/30 focus:outline-none focus:border-accent-amber/50 focus:ring-1 focus:ring-accent-amber/50 transition-all"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/35 hover:text-white transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-white/25 text-xs font-mono flex-shrink-0 tabular-nums">
              {displayAlbums.length} / {albums.length} albums
            </p>
          </div>

          {/* Sort pills */}
          <div className="flex flex-wrap gap-2 items-center">
            {SORT_OPTIONS.map(({ key, label, icon }) => (
              <button
                key={key}
                id={`sort-${key}`}
                onClick={() => setSortMode(key)}
                disabled={key === 'color' && colorExtracting}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all duration-200 ${
                  sortMode === key
                    ? 'bg-accent-amber text-black border-accent-amber shadow-[0_0_14px_var(--accent-glow)]'
                    : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white hover:border-white/20 hover:bg-white/[0.07]'
                } disabled:opacity-40 disabled:cursor-wait`}
              >
                {key === 'color' && colorExtracting
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : icon}
                {label}
              </button>
            ))}

            {/* Rainbow legend when color sort active */}
            {sortMode === 'color' && !colorExtracting && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-2 ml-1"
              >
                <div
                  className="h-3.5 w-20 rounded-full"
                  style={{ background: 'linear-gradient(to right, #ef4444, #f5a623, #84cc16, #22d3ee, #6366f1, #d946ef, #ef4444)' }}
                />
                <span className="text-[10px] text-white/30 font-mono">0° → 360°</span>
              </motion.div>
            )}
          </div>
        </div>

        {/* Wall Grid */}
        {displayAlbums.length === 0 ? (
          <div className="glass-panel rounded-3xl border border-white/10 py-20 text-center">
            <Search className="w-10 h-10 text-white/15 mx-auto mb-3" />
            <p className="text-white/35 text-sm">No albums match your search.</p>
          </div>
        ) : (
          <motion.div
            layout
            className="grid gap-2"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))' }}
          >
            <AnimatePresence mode="popLayout">
              {displayAlbums.map((album, idx) => (
                <AlbumTile
                  key={`${String(album.Album)}-${album.Artist}`}
                  album={album}
                  showRank={sortMode === 'rating_desc'}
                  onClick={() => setSelectedIdx(idx)}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Detail Modal */}
      <AlbumDetailModal
        album={selectedAlbum}
        allAlbums={albums}
        rank={selectedAlbum?._globalRank}
        index={selectedIdx ?? undefined}
        total={displayAlbums.length}
        onClose={() => setSelectedIdx(null)}
        onPrev={() => setSelectedIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
        onNext={() => setSelectedIdx((i) => (i !== null && i < displayAlbums.length - 1 ? i + 1 : i))}
        hasPrev={selectedIdx !== null && selectedIdx > 0}
        hasNext={selectedIdx !== null && selectedIdx < displayAlbums.length - 1}
      />
    </div>
  );
}
