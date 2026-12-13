import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Disc3,
  Plus,
  Sparkles,
  Sticker,
  Pencil,
  Eraser,
  Undo2,
  Trash2,
  MousePointer,
  X,
  Star,
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Check,
  Search,
  Play,
  Pause,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Music,
} from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import type {
  FrameStyle,
  PixelStickerKind,
  WallBackgroundConfig,
  WallSticker,
} from '../types/wallStudio';
import {
  MAX_HIGHLIGHTED_ALBUMS,
  type DashboardBackdrop,
  type DashboardStudioState,
} from '../lib/dashboardStudioStore';
import { DEFAULT_BACKGROUND, getAlbumKey } from '../lib/wallStudioStore';
import WallBackgroundLayer from './wall-studio/WallBackgrounds';
import { PixelStickerSprite } from './wall-studio/PixelStickerItem';
import ViewingPlatformButtons from './ViewingPlatformButtons';

const FRAME_OPTIONS: { id: FrameStyle; label: string }[] = [
  { id: 'vinyl-peek', label: 'Vinyl' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'matte', label: 'Matte' },
  { id: 'tape', label: 'Tape' },
  { id: 'pushpin', label: 'Pin' },
  { id: 'bare', label: 'Bare' },
];

const BACKDROP_OPTIONS: { id: DashboardBackdrop; label: string; swatch: string }[] = [
  { id: 'glass', label: 'Glass', swatch: 'rgba(255,255,255,0.08)' },
  { id: 'wood', label: 'Walnut', swatch: '#462b1a' },
  { id: 'cork', label: 'Cork', swatch: '#9c6f44' },
  { id: 'marble', label: 'Marble', swatch: '#252730' },
  { id: 'midnight', label: 'Midnight', swatch: 'linear-gradient(135deg, #1a1025, #1b263b)' },
  { id: 'sunset', label: 'Sunset', swatch: 'linear-gradient(135deg, #4a154b, #dd6b20)' },
];

const STICKER_KINDS: { kind: PixelStickerKind; label: string }[] = [
  { kind: 'star', label: 'Star' },
  { kind: 'heart', label: 'Heart' },
  { kind: 'note', label: 'Note' },
  { kind: 'sparkle', label: 'Sparkle' },
  { kind: 'cassette', label: 'Tape' },
  { kind: 'crown', label: 'Crown' },
  { kind: 'plant', label: 'Plant' },
  { kind: 'moon', label: 'Moon' },
];

const DRAW_COLORS = ['#ff4d79', '#ffd166', '#4ade80', '#38bdf8', '#c084fc', '#ffffff', '#111827'];
const PIXEL_CELL_PX = 8;

type StudioTool = 'select' | 'draw' | 'erase';

interface DashboardStudioShowcaseProps {
  albums: AlbumEntry[];
  studio: DashboardStudioState;
  accentPrimary: string;
  accentSecondary: string;
  onChangeStudio: (updater: (prev: DashboardStudioState) => DashboardStudioState) => void;
}

export default function DashboardStudioShowcase({
  albums,
  studio,
  accentPrimary,
  accentSecondary,
  onChangeStudio,
}: DashboardStudioShowcaseProps) {
  const navigate = useNavigate();
  const boardRef = useRef<HTMLDivElement>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [tool, setTool] = useState<StudioTool>('select');
  const [drawColor, setDrawColor] = useState('#ff4d79');
  const [brushSize, setBrushSize] = useState<1 | 2 | 3>(1);
  const [undoStack, setUndoStack] = useState<(string | undefined)[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [inspectedAlbum, setInspectedAlbum] = useState<AlbumEntry | null>(null);
  const [isSpinning, setIsSpinning] = useState(true);

  // Drawing refs
  const [drawGrid, setDrawGrid] = useState({ w: 100, h: 48 });
  const isDrawingRef = useRef(false);
  const lastPixelRef = useRef<{ x: number; y: number } | null>(null);
  const lastLoadedUrlRef = useRef<string | undefined>(undefined);

  // Sticker dragging refs
  const draggingStickerRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const albumMap = useMemo(() => {
    const map = new Map<string, AlbumEntry>();
    albums.forEach((a) => map.set(getAlbumKey(a), a));
    return map;
  }, [albums]);

  const highlightedAlbums = useMemo(
    () =>
      studio.highlightedAlbumKeys
        .map((k) => ({ key: k, album: albumMap.get(k) }))
        .filter((x): x is { key: string; album: AlbumEntry } => !!x.album),
    [studio.highlightedAlbumKeys, albumMap]
  );

  // #1 album for Spinning Now turntable widget
  const featuredAlbum = useMemo(() => {
    if (highlightedAlbums.length > 0) return highlightedAlbums[0].album;
    if (albums.length === 0) return null;
    return [...albums].sort((a, b) => b.Rating - a.Rating)[0];
  }, [highlightedAlbums, albums]);

  // Keep drawing canvas 1:1 square pixels matched to board size
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const updateSize = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const nextW = Math.max(40, Math.round(cw / PIXEL_CELL_PX));
      const nextH = Math.max(24, Math.round(ch / PIXEL_CELL_PX));
      setDrawGrid((prev) => (prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }));
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Hydrate pixel drawing canvas when drawingDataUrl or grid size changes
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!studio.drawingDataUrl) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      lastLoadedUrlRef.current = undefined;
      return;
    }

    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      lastLoadedUrlRef.current = studio.drawingDataUrl;
    };
    img.src = studio.drawingDataUrl;
  }, [studio.drawingDataUrl, drawGrid.w, drawGrid.h]);

  const commitDrawing = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    lastLoadedUrlRef.current = dataUrl;
    onChangeStudio((prev) => ({ ...prev, drawingDataUrl: dataUrl }));
  };

  const paintAtClient = (clientX: number, clientY: number, erase: boolean) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = Math.floor(((clientX - rect.left) / rect.width) * canvas.width);
    const py = Math.floor(((clientY - rect.top) / rect.height) * canvas.height);

    const drawDot = (gx: number, gy: number) => {
      const offset = Math.floor(brushSize / 2);
      if (erase) {
        ctx.clearRect(gx - offset, gy - offset, brushSize, brushSize);
      } else {
        ctx.fillStyle = drawColor;
        ctx.fillRect(gx - offset, gy - offset, brushSize, brushSize);
      }
    };

    const prev = lastPixelRef.current;
    if (prev) {
      const dx = Math.abs(px - prev.x);
      const dy = Math.abs(py - prev.y);
      const sx = prev.x < px ? 1 : -1;
      const sy = prev.y < py ? 1 : -1;
      let err = dx - dy;
      let cx = prev.x;
      let cy = prev.y;
      while (true) {
        drawDot(cx, cy);
        if (cx === px && cy === py) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; cx += sx; }
        if (e2 < dx) { err += dx; cy += sy; }
      }
    } else {
      drawDot(px, py);
    }
    lastPixelRef.current = { x: px, y: py };
  };

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!customizeMode || (tool !== 'draw' && tool !== 'erase')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setUndoStack((s) => [...s.slice(-14), studio.drawingDataUrl]);
    isDrawingRef.current = true;
    lastPixelRef.current = null;
    paintAtClient(e.clientX, e.clientY, tool === 'erase');
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    paintAtClient(e.clientX, e.clientY, tool === 'erase');
  };

  const handleDrawPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPixelRef.current = null;
    commitDrawing();
  };

  const handleUndoDrawing = () => {
    if (undoStack.length === 0) return;
    const prevUrl = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    onChangeStudio((prev) => ({ ...prev, drawingDataUrl: prevUrl }));
  };

  const handleClearDrawing = () => {
    setUndoStack((s) => [...s.slice(-14), studio.drawingDataUrl]);
    onChangeStudio((prev) => ({ ...prev, drawingDataUrl: undefined }));
  };

  // Sticker handlers
  const handleAddSticker = (kind: PixelStickerKind) => {
    const newSticker: WallSticker = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: 18 + Math.round(Math.random() * 64),
      y: 18 + Math.round(Math.random() * 60),
      rotation: Math.round((Math.random() - 0.5) * 16),
      scale: 1,
      zIndex: (studio.stickers.reduce((m, s) => Math.max(m, s.zIndex), 0) || 0) + 1,
    };
    onChangeStudio((prev) => ({ ...prev, stickers: [...prev.stickers, newSticker] }));
    setSelectedStickerId(newSticker.id);
    setTool('select');
  };

  const handleStickerPointerDown = (e: React.PointerEvent, sticker: WallSticker) => {
    if (!customizeMode || tool !== 'select') return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedStickerId(sticker.id);
    draggingStickerRef.current = {
      id: sticker.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: sticker.x,
      origY: sticker.y,
    };

    const onMove = (ev: PointerEvent) => {
      const drag = draggingStickerRef.current;
      const board = boardRef.current;
      if (!drag || !board) return;
      const rect = board.getBoundingClientRect();
      const dxPct = ((ev.clientX - drag.startX) / Math.max(rect.width, 1)) * 100;
      const dyPct = ((ev.clientY - drag.startY) / Math.max(rect.height, 1)) * 100;
      const nx = Math.max(4, Math.min(96, drag.origX + dxPct));
      const ny = Math.max(6, Math.min(94, drag.origY + dyPct));
      onChangeStudio((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => (s.id === drag.id ? { ...s, x: nx, y: ny } : s)),
      }));
    };

    const onUp = () => {
      draggingStickerRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const selectedSticker = studio.stickers.find((s) => s.id === selectedStickerId) ?? null;

  // Album highlight handlers
  const toggleHighlightAlbum = (album: AlbumEntry) => {
    const key = getAlbumKey(album);
    onChangeStudio((prev) => {
      const exists = prev.highlightedAlbumKeys.includes(key);
      if (exists) {
        return {
          ...prev,
          highlightedAlbumKeys: prev.highlightedAlbumKeys.filter((k) => k !== key),
        };
      }
      if (prev.highlightedAlbumKeys.length >= MAX_HIGHLIGHTED_ALBUMS) {
        return prev;
      }
      return {
        ...prev,
        highlightedAlbumKeys: [...prev.highlightedAlbumKeys, key],
      };
    });
  };

  const moveHighlight = (key: string, dir: -1 | 1) => {
    onChangeStudio((prev) => {
      const idx = prev.highlightedAlbumKeys.indexOf(key);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.highlightedAlbumKeys.length) return prev;
      const copy = [...prev.highlightedAlbumKeys];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...prev, highlightedAlbumKeys: copy };
    });
  };

  // Backdrop config for WallBackgroundLayer
  const wallBgConfig: WallBackgroundConfig | null = useMemo(() => {
    if (studio.backdrop === 'wood' || studio.backdrop === 'cork' || studio.backdrop === 'marble') {
      return {
        ...DEFAULT_BACKGROUND,
        preset: studio.backdrop,
        woodTone: 'walnut',
        marbleTone: 'nero',
        textureIntensity: 75,
        vignette: true,
        lighting: 'warm',
      };
    }
    return null;
  }, [studio.backdrop]);

  const filteredPickerAlbums = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const sorted = [...albums].sort((a, b) => b.Rating - a.Rating);
    if (!q) return sorted;
    return sorted.filter(
      (a) => String(a.Album).toLowerCase().includes(q) || a.Artist.toLowerCase().includes(q)
    );
  }, [albums, pickerQuery]);

  return (
    <section className="mb-12">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30 flex items-center gap-3">
            <span className="w-5 h-px bg-white/15" />
            Interactive Showcase
          </h2>
          <span className="text-[11px] text-white/40 hidden sm:inline">
            {highlightedAlbums.length}/{MAX_HIGHLIGHTED_ALBUMS} pinned · {studio.stickers.length} sticker{studio.stickers.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            disabled={albums.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-white/15 bg-white/[0.05] hover:bg-white/10 text-white/80 hover:text-white transition-all cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5 text-[color:var(--accent-primary)]" />
            Pin Albums
          </button>

          <button
            type="button"
            onClick={() => {
              setCustomizeMode((v) => !v);
              setSelectedStickerId(null);
              setTool('select');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
              customizeMode
                ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)]/20 text-white shadow-lg'
                : 'border-white/15 bg-white/[0.05] hover:bg-white/10 text-white/75 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {customizeMode ? 'Done Editing' : 'Customize Studio'}
          </button>
        </div>
      </div>

      {/* Customize Toolbar (B2, B3, B4) */}
      <AnimatePresence>
        {customizeMode && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="glass-panel rounded-2xl border border-white/15 p-4 mb-4 space-y-3.5"
          >
            {/* Row 1: Tool mode + Backdrop + Frames */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Interaction Tool */}
              <div className="flex items-center gap-1.5 bg-black/30 p-1 rounded-xl border border-white/10">
                {(
                  [
                    { id: 'select', label: 'Move Stickers', icon: <MousePointer className="w-3.5 h-3.5" /> },
                    { id: 'draw', label: 'Pixel Draw', icon: <Pencil className="w-3.5 h-3.5" /> },
                    { id: 'erase', label: 'Erase', icon: <Eraser className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTool(t.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      tool === t.id
                        ? 'bg-[color:var(--accent-primary)] text-white shadow'
                        : 'text-white/55 hover:text-white'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                ))}
              </div>

              {/* Frame style */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-white/40 font-bold mr-1">
                  Frame:
                </span>
                {FRAME_OPTIONS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onChangeStudio((prev) => ({ ...prev, frameStyle: f.id }))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                      studio.frameStyle === f.id
                        ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)]/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/55 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudio((prev) => ({ ...prev, pixelateAlbums: !prev.pixelateAlbums }))
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    studio.pixelateAlbums
                      ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)]/20 text-white'
                      : 'border-white/10 bg-white/[0.03] text-white/55 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Pixel
                </button>
              </div>
            </div>

            {/* Row 2: Backdrop + Stickers OR Draw controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
              {/* Backdrop */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-white/40 font-bold mr-1">
                  Backdrop:
                </span>
                {BACKDROP_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onChangeStudio((prev) => ({ ...prev, backdrop: b.id }))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                      studio.backdrop === b.id
                        ? 'border-[color:var(--accent-primary)] bg-white/10 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/55 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-white/25"
                      style={{ background: b.swatch }}
                    />
                    {b.label}
                  </button>
                ))}
              </div>

              {/* Draw tools when draw/erase active, otherwise sticker tray */}
              {tool === 'draw' || tool === 'erase' ? (
                <div className="flex flex-wrap items-center gap-2">
                  {tool === 'draw' && (
                    <div className="flex items-center gap-1">
                      {DRAW_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setDrawColor(c)}
                          className={`w-5 h-5 rounded-md border transition-transform cursor-pointer ${
                            drawColor === c ? 'scale-115 border-white' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: c }}
                          title={`Color ${c}`}
                        />
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1 bg-black/30 rounded-lg p-0.5 border border-white/10">
                    {([1, 2, 3] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setBrushSize(sz)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                          brushSize === sz ? 'bg-white/20 text-white' : 'text-white/45'
                        }`}
                      >
                        {sz}x
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleUndoDrawing}
                    disabled={undoStack.length === 0}
                    className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-white/70 hover:text-white disabled:opacity-30 cursor-pointer"
                    title="Undo stroke"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearDrawing}
                    disabled={!studio.drawingDataUrl}
                    className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-red-400 hover:bg-red-500/15 disabled:opacity-30 cursor-pointer"
                    title="Clear drawing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-white/40 font-bold mr-1 flex items-center gap-1">
                    <Sticker className="w-3 h-3" /> Add Sticker:
                  </span>
                  {STICKER_KINDS.map((st) => (
                    <button
                      key={st.kind}
                      type="button"
                      onClick={() => handleAddSticker(st.kind)}
                      className="p-1.5 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-white/15 hover:scale-110 transition-all cursor-pointer"
                      title={`Drop ${st.label} sticker`}
                    >
                      <PixelStickerSprite kind={st.kind} size={20} />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected sticker controls */}
            {selectedSticker && tool === 'select' && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.07] text-xs text-white/70">
                <span className="text-[10px] uppercase tracking-wider text-[color:var(--accent-primary)] font-bold">
                  Selected Sticker:
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudio((prev) => ({
                      ...prev,
                      stickers: prev.stickers.map((s) =>
                        s.id === selectedSticker.id ? { ...s, rotation: s.rotation - 15 } : s
                      ),
                    }))
                  }
                  className="px-2 py-1 rounded bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer inline-flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3 -scale-x-100" /> -15°
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudio((prev) => ({
                      ...prev,
                      stickers: prev.stickers.map((s) =>
                        s.id === selectedSticker.id ? { ...s, rotation: s.rotation + 15 } : s
                      ),
                    }))
                  }
                  className="px-2 py-1 rounded bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer inline-flex items-center gap-1"
                >
                  <RotateCw className="w-3 h-3" /> +15°
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudio((prev) => ({
                      ...prev,
                      stickers: prev.stickers.map((s) =>
                        s.id === selectedSticker.id
                          ? { ...s, scale: Math.max(0.6, Math.round((s.scale - 0.15) * 100) / 100) }
                          : s
                      ),
                    }))
                  }
                  className="p-1.5 rounded bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer"
                  title="Smaller"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudio((prev) => ({
                      ...prev,
                      stickers: prev.stickers.map((s) =>
                        s.id === selectedSticker.id
                          ? { ...s, scale: Math.min(2, Math.round((s.scale + 0.15) * 100) / 100) }
                          : s
                      ),
                    }))
                  }
                  className="p-1.5 rounded bg-white/5 border border-white/10 hover:bg-white/10 cursor-pointer"
                  title="Larger"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeStudio((prev) => ({
                      ...prev,
                      stickers: prev.stickers.filter((s) => s.id !== selectedSticker.id),
                    }));
                    setSelectedStickerId(null);
                  }}
                  className="ml-auto px-2.5 py-1 rounded bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25 cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Remove
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Interactive Showcase Board (B1, B2, B3, B4, B5) */}
      <div
        ref={boardRef}
        onClick={() => setSelectedStickerId(null)}
        className="relative rounded-3xl border border-white/15 overflow-hidden p-5 sm:p-7 min-h-[260px]"
        style={{
          background:
            studio.backdrop === 'midnight'
              ? 'linear-gradient(135deg, #1a1025 0%, #0d1b2a 50%, #1b263b 100%)'
              : studio.backdrop === 'sunset'
              ? 'linear-gradient(135deg, #4a154b 0%, #9b2c2c 50%, #dd6b20 100%)'
              : studio.backdrop === 'glass'
              ? 'rgba(255,255,255,0.03)'
              : undefined,
        }}
      >
        {wallBgConfig && <WallBackgroundLayer config={wallBgConfig} showWallTrim={false} />}

        {/* Pixel Drawing Canvas Overlay */}
        <canvas
          ref={drawCanvasRef}
          width={drawGrid.w}
          height={drawGrid.h}
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerUp}
          onPointerCancel={handleDrawPointerUp}
          className={`absolute inset-0 w-full h-full z-20 touch-none ${
            customizeMode && (tool === 'draw' || tool === 'erase')
              ? 'pointer-events-auto cursor-crosshair'
              : 'pointer-events-none'
          }`}
          style={{ imageRendering: 'pixelated' }}
        />

        {/* Sticker Layer */}
        <div className="absolute inset-0 z-30 pointer-events-none">
          {studio.stickers.map((stk) => {
            const isSelected = customizeMode && selectedStickerId === stk.id;
            return (
              <div
                key={stk.id}
                onPointerDown={(e) => handleStickerPointerDown(e, stk)}
                style={{
                  left: `${stk.x}%`,
                  top: `${stk.y}%`,
                  transform: `translate(-50%, -50%) rotate(${stk.rotation}deg) scale(${stk.scale})`,
                  zIndex: stk.zIndex,
                }}
                className={`absolute touch-none select-none ${
                  customizeMode && tool === 'select'
                    ? 'pointer-events-auto cursor-grab active:cursor-grabbing'
                    : 'pointer-events-none'
                } ${isSelected ? 'ring-2 ring-[color:var(--accent-primary)] rounded-lg p-1 bg-black/30' : ''}`}
              >
                <PixelStickerSprite kind={stk.kind} size={42} />
              </div>
            );
          })}
        </div>

        {/* Content Grid: Spinning Now Turntable (B5) + Highlighted Albums Shelf (B1/B2) */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* B5: Spinning Now Featured Vinyl Widget */}
          <div className="lg:col-span-4 flex flex-col items-center text-center bg-black/35 backdrop-blur-md rounded-2xl border border-white/10 p-5">
            <div className="flex items-center justify-between w-full mb-3">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[color:var(--accent-primary)]">
                Spinning Now
              </span>
              {featuredAlbum && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSpinning((s) => !s);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer"
                >
                  {isSpinning ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                  {isSpinning ? 'Pause' : 'Spin'}
                </button>
              )}
            </div>

            {featuredAlbum ? (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSpinning((s) => !s);
                  }}
                  className="relative w-32 h-32 my-1 cursor-pointer group"
                  title="Click to spin / pause"
                >
                  <motion.div
                    animate={isSpinning ? { rotate: 360 } : { rotate: 0 }}
                    transition={
                      isSpinning
                        ? { repeat: Infinity, ease: 'linear', duration: 6 }
                        : { duration: 0.4 }
                    }
                    className="w-full h-full rounded-full relative shadow-2xl border border-white/15 flex items-center justify-center"
                    style={{
                      background:
                        'radial-gradient(circle, #2a2a30 0%, #141418 55%, #0c0c0f 100%)',
                    }}
                  >
                    <div className="absolute inset-3 rounded-full border border-white/[0.06]" />
                    <div className="absolute inset-6 rounded-full border border-white/[0.06]" />
                    <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-white/20 shadow-lg">
                      {featuredAlbum.CoverArt && featuredAlbum.CoverArt !== 'Not Found' ? (
                        <img
                          src={featuredAlbum.CoverArt}
                          alt={String(featuredAlbum.Album)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${accentPrimary}, ${accentSecondary})`,
                          }}
                        >
                          <Disc3 className="w-5 h-5 text-white" />
                        </div>
                      )}
                    </div>
                    <div className="absolute w-2.5 h-2.5 rounded-full bg-[#111] border border-white/30" />
                  </motion.div>
                </button>

                <p className="text-sm font-bold text-white mt-2 line-clamp-1">
                  {String(featuredAlbum.Album)}
                </p>
                <p className="text-xs text-white/55 truncate max-w-full">
                  {featuredAlbum.Artist} · ★ {featuredAlbum.Rating.toFixed(1)}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectedAlbum(featuredAlbum);
                  }}
                  className="mt-3 text-[11px] font-semibold text-[color:var(--accent-primary)] hover:underline cursor-pointer"
                >
                  Inspect Record →
                </button>
              </>
            ) : (
              <div className="py-6 text-center">
                <Disc3 className="w-10 h-10 text-white/20 mx-auto mb-2" />
                <p className="text-xs text-white/50 mb-3">No albums in your crate yet.</p>
                <button
                  type="button"
                  onClick={() => navigate('/add')}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                  style={{ background: accentPrimary }}
                >
                  Add First Album
                </button>
              </div>
            )}
          </div>

          {/* B1 & B2: Highlighted Albums Shelf */}
          <div className="lg:col-span-8">
            {albums.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center">
                <Music className="w-8 h-8 text-white/25 mx-auto mb-2" />
                <p className="text-sm font-semibold text-white/80 mb-1">
                  Your Highlight Shelf is waiting
                </p>
                <p className="text-xs text-white/45 mb-4">
                  Log your first album to pin favorites, apply Wall Studio frames, and decorate with stickers.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/add')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ background: accentPrimary }}
                >
                  <Plus className="w-3.5 h-3.5" /> Add an Album
                </button>
              </div>
            ) : highlightedAlbums.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/25 p-8 text-center">
                <Sparkles className="w-8 h-8 text-[color:var(--accent-primary)]/60 mx-auto mb-2" />
                <p className="text-sm font-semibold text-white/80 mb-1">
                  Pin up to {MAX_HIGHLIGHTED_ALBUMS} favorite albums
                </p>
                <p className="text-xs text-white/45 mb-4">
                  Showcase your top picks with Polaroid, Vinyl-Peek, or Matte frames.
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                  style={{ background: accentPrimary }}
                >
                  <Plus className="w-3.5 h-3.5" /> Choose Albums
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {highlightedAlbums.map(({ key, album }, idx) => {
                  const hasCover = album.CoverArt && album.CoverArt !== 'Not Found';
                  const frame = studio.frameStyle;

                  return (
                    <motion.div
                      key={key}
                      layout
                      whileHover={customizeMode ? undefined : { y: -4, scale: 1.02 }}
                      className="relative group"
                    >
                      {/* Tape or Pushpin decoration */}
                      {frame === 'tape' && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-12 h-4 bg-amber-200/75 rotate-[-2deg] z-20 pointer-events-none shadow-sm" />
                      )}
                      {frame === 'pushpin' && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-red-200 z-20 pointer-events-none shadow-md" />
                      )}

                      {/* Vinyl-peek disc behind cover */}
                      {frame === 'vinyl-peek' && (
                        <div
                          className="hidden sm:block absolute top-2 -right-3 w-[82%] aspect-square rounded-full border border-white/15 pointer-events-none transition-transform duration-300 group-hover:translate-x-2"
                          style={{
                            background: 'radial-gradient(circle, #333 0%, #111 65%)',
                          }}
                        />
                      )}

                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!customizeMode) setInspectedAlbum(album);
                        }}
                        className={`relative z-10 overflow-hidden transition-all cursor-pointer ${
                          frame === 'polaroid'
                            ? 'bg-[#f4f1ea] p-2 pb-6 rounded-sm shadow-xl text-neutral-900'
                            : frame === 'matte'
                            ? 'bg-neutral-900 p-2 rounded-lg border-2 border-white/20 shadow-xl'
                            : 'rounded-xl border border-white/15 shadow-lg'
                        }`}
                      >
                        <div className="aspect-square w-full overflow-hidden rounded-sm relative bg-black/40">
                          {hasCover ? (
                            <img
                              src={album.CoverArt}
                              alt={String(album.Album)}
                              className="w-full h-full object-cover"
                              style={
                                studio.pixelateAlbums
                                  ? { imageRendering: 'pixelated', filter: 'contrast(1.08)' }
                                  : undefined
                              }
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-white/5">
                              <Music className="w-7 h-7 text-white/30" />
                            </div>
                          )}

                          {/* Rating badge */}
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-black/75 text-white border border-white/15">
                            {album.Rating.toFixed(1)}
                          </span>
                        </div>

                        {frame === 'polaroid' ? (
                          <div className="pt-1.5 px-0.5">
                            <p className="text-[11px] font-bold truncate text-neutral-900">
                              {String(album.Album)}
                            </p>
                            <p className="text-[10px] truncate text-neutral-500">{album.Artist}</p>
                          </div>
                        ) : (
                          <div className="mt-1.5 px-0.5">
                            <p className="text-xs font-bold text-white truncate">
                              {String(album.Album)}
                            </p>
                            <p className="text-[11px] text-white/50 truncate">{album.Artist}</p>
                          </div>
                        )}
                      </div>

                      {/* Reorder / Remove controls in Customize Mode */}
                      {customizeMode && (
                        <div className="mt-1.5 flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveHighlight(key, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded bg-black/60 border border-white/15 text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move left"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveHighlight(key, 1)}
                            disabled={idx === highlightedAlbums.length - 1}
                            className="p-1 rounded bg-black/60 border border-white/15 text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move right"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleHighlightAlbum(album)}
                            className="p-1 rounded bg-red-500/20 border border-red-500/30 text-red-300 hover:bg-red-500/35 cursor-pointer"
                            title="Unpin"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </motion.div>
                  );
                })}

                {/* Empty "+" slot if under MAX_HIGHLIGHTED_ALBUMS */}
                {highlightedAlbums.length < MAX_HIGHLIGHTED_ALBUMS && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPickerOpen(true);
                    }}
                    className="aspect-square rounded-2xl border-2 border-dashed border-white/15 hover:border-[color:var(--accent-primary)]/60 bg-black/20 hover:bg-black/35 flex flex-col items-center justify-center gap-1.5 text-white/40 hover:text-white transition-all cursor-pointer"
                  >
                    <Plus className="w-6 h-6" />
                    <span className="text-[11px] font-semibold">Pin Album</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pin Albums Picker Modal */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={() => setPickerOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="w-full max-w-lg max-h-[82vh] flex flex-col rounded-2xl border border-white/15 bg-[#131318] overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Pin Highlighted Albums</h3>
                  <p className="text-xs text-white/45">
                    Selected {studio.highlightedAlbumKeys.length} of {MAX_HIGHLIGHTED_ALBUMS}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="p-1.5 rounded-lg text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-2">
                <Search className="w-4 h-4 text-white/40" />
                <input
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search your albums..."
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-white/35 focus:outline-none"
                />
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {filteredPickerAlbums.map((album, i) => {
                  const key = getAlbumKey(album);
                  const pinned = studio.highlightedAlbumKeys.includes(key);
                  const atMax =
                    !pinned && studio.highlightedAlbumKeys.length >= MAX_HIGHLIGHTED_ALBUMS;
                  return (
                    <button
                      key={`${key}-${i}`}
                      type="button"
                      disabled={atMax}
                      onClick={() => toggleHighlightAlbum(album)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-40 ${
                        pinned
                          ? 'border-[color:var(--accent-primary)]/60 bg-[color:var(--accent-primary)]/15'
                          : 'border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/5 shrink-0">
                        {album.CoverArt && album.CoverArt !== 'Not Found' ? (
                          <img
                            src={album.CoverArt}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Disc3 className="w-5 h-5 m-2.5 text-white/30" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {String(album.Album)}
                        </p>
                        <p className="text-xs text-white/45 truncate">
                          {album.Artist} · ★ {album.Rating.toFixed(1)}
                        </p>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                          pinned
                            ? 'bg-[color:var(--accent-primary)] border-[color:var(--accent-primary)] text-white'
                            : 'border-white/20 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Album Inspect Modal */}
      <AnimatePresence>
        {inspectedAlbum && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            onClick={() => setInspectedAlbum(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#131318] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-4 mb-4">
                <div className="w-20 h-20 rounded-xl overflow-hidden border border-white/15 shrink-0 bg-white/5">
                  {inspectedAlbum.CoverArt && inspectedAlbum.CoverArt !== 'Not Found' ? (
                    <img
                      src={inspectedAlbum.CoverArt}
                      alt={String(inspectedAlbum.Album)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 className="w-8 h-8 m-6 text-white/30" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-lg font-bold text-white leading-tight">
                    {String(inspectedAlbum.Album)}
                  </h3>
                  <p className="text-sm font-semibold text-[color:var(--accent-primary)] mt-0.5">
                    {inspectedAlbum.Artist}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2 text-xs text-white/60">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-[color:var(--accent-primary)]" />
                      {inspectedAlbum.Rating.toFixed(1)}/10
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {inspectedAlbum['Release Year']}
                    </span>
                    {inspectedAlbum.Length && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {inspectedAlbum.Length}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedAlbum(null)}
                  className="p-1.5 rounded-lg text-white/40 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <ViewingPlatformButtons
                albumName={String(inspectedAlbum.Album)}
                artistName={inspectedAlbum.Artist}
                appleMusicLink={inspectedAlbum.AppleMusicLink}
              />

              <div className="mt-4 pt-4 border-t border-white/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectedAlbum;
                    setInspectedAlbum(null);
                    navigate('/add', { state: { editAlbum: target } });
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ background: accentPrimary }}
                >
                  Edit in Collection
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
