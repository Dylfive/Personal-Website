import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Music } from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import type { ShadowDepth, WallStudioState } from '../types/wallStudio';
import { WALL_STAGE_WIDTH, WALL_STAGE_HEIGHT } from '../types/wallStudio';
import { getAlbumKey } from '../lib/wallStudioStore';
import WallBackgroundLayer from './wall-studio/WallBackgrounds';
import { PixelStickerSprite } from './wall-studio/PixelStickerItem';
import { getPixelTheme, pixelShadow } from './wall-studio/pixelTheme';

interface StudioWallPreviewProps {
  studio: WallStudioState;
  albums: AlbumEntry[];
  onSelectAlbum: (album: AlbumEntry) => void;
}

function ratingBadgeColor(r: number): string {
  if (r >= 9) return '#ff4d79';
  if (r >= 7.5) return '#06b6d4';
  if (r >= 6) return '#3b82f6';
  if (r >= 4) return '#f59e0b';
  return '#ef4444';
}

function getPreviewShadow(depth: ShadowDepth, borderColor: string): string {
  if (depth === 'none') return 'none';
  if (depth === 'soft') return `3px 3px 0px ${borderColor}`;
  return '6px 6px 0px rgba(0,0,0,0.65)';
}

/**
 * Read-only public preview of a user's Wall Studio layout (C2) for UserWallPage.
 * Uses the exact canonical 1200x720 stage dimensions as WallCanvas so albums,
 * stickers, and drawings never warp across devices, and supports horizontal
 * fullscreen viewing on mobile.
 */
export default function StudioWallPreview({
  studio,
  albums,
  onSelectAlbum,
}: StudioWallPreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [vpSize, setVpSize] = useState({ w: WALL_STAGE_WIDTH, h: WALL_STAGE_HEIGHT });
  const [horizontalOpen, setHorizontalOpen] = useState(false);
  const [winSize, setWinSize] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : WALL_STAGE_WIDTH,
    h: typeof window !== 'undefined' ? window.innerHeight : WALL_STAGE_HEIGHT,
  }));

  const albumMap = useMemo(() => {
    const map = new Map<string, AlbumEntry>();
    albums.forEach((a) => map.set(getAlbumKey(a), a));
    return map;
  }, [albums]);

  const theme = getPixelTheme(
    studio.customization.binTheme,
    studio.customization.binDarkMode
  );
  const frame = studio.customization.globalFrame;
  const rotated90 = horizontalOpen && winSize.h > winSize.w;
  const fitScale = Math.max(
    0.15,
    Math.min(vpSize.w / WALL_STAGE_WIDTH, vpSize.h / WALL_STAGE_HEIGHT)
  );

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const update = () => {
      const w = vp.clientWidth;
      const h = vp.clientHeight;
      if (w > 0 && h > 0) {
        setVpSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [horizontalOpen, rotated90]);

  useEffect(() => {
    const updateWin = () => setWinSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', updateWin);
    window.addEventListener('orientationchange', updateWin);
    return () => {
      window.removeEventListener('resize', updateWin);
      window.removeEventListener('orientationchange', updateWin);
    };
  }, []);

  useEffect(() => {
    if (!horizontalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHorizontalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onEsc);
    };
  }, [horizontalOpen]);

  const toggleHorizontalView = () => {
    setHorizontalOpen((prev) => {
      const next = !prev;
      if (next && typeof screen !== 'undefined') {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
        };
        orientation?.lock?.('landscape')?.catch(() => {});
      }
      return next;
    });
  };

  const previewViewport = (
    <div
      ref={viewportRef}
      className={`relative overflow-hidden select-none bg-[#0b0b10] flex items-center justify-center ${
        horizontalOpen ? 'w-full h-full' : 'w-full rounded-3xl'
      }`}
      style={{
        ...(horizontalOpen
          ? {}
          : {
              aspectRatio: `${WALL_STAGE_WIDTH} / ${WALL_STAGE_HEIGHT}`,
              maxHeight: '76vh',
            }),
        border: `4px solid ${theme.shellBorder}`,
        boxShadow: horizontalOpen ? 'none' : pixelShadow(theme.shellBorder, 6),
      }}
    >
      {/* Canonical 1200x720 stage */}
      <div
        className="relative flex-shrink-0"
        style={{
          width: `${WALL_STAGE_WIDTH}px`,
          height: `${WALL_STAGE_HEIGHT}px`,
          transform: `scale(${fitScale})`,
          transformOrigin: 'center center',
          imageRendering: 'pixelated',
        }}
      >
        <WallBackgroundLayer
          config={studio.background}
          showWallTrim={studio.customization.showWallTrim}
        />

        {/* Pixel drawing overlay */}
        {studio.wallDrawingDataUrl && (
          <img
            src={studio.wallDrawingDataUrl}
            alt=""
            aria-hidden
            className="absolute inset-0 w-full h-full object-fill pointer-events-none z-10"
            style={{ imageRendering: 'pixelated' }}
          />
        )}

        {/* Stickers */}
        <div className="absolute inset-0 pointer-events-none z-20">
          {studio.stickers.map((stk) => (
            <div
              key={stk.id}
              style={{
                left: `${stk.x}%`,
                top: `${stk.y}%`,
                transform: `translate(-50%, -50%) rotate(${stk.rotation}deg) scale(${stk.scale})`,
                zIndex: stk.zIndex,
              }}
              className="absolute"
            >
              <PixelStickerSprite kind={stk.kind} size={44} />
            </div>
          ))}
        </div>

        {/* Placed Albums */}
        <div className="absolute inset-0 z-30">
          {studio.items.map((item) => {
            const album = albumMap.get(item.albumKey);
            if (!album) return null;
            const itemFrame = item.frameStyle ?? frame;
            const hasCover = album.CoverArt && album.CoverArt !== 'Not Found';

            return (
              <button
                key={item.albumKey}
                type="button"
                onClick={() => onSelectAlbum(album)}
                style={{
                  left: `${item.x}%`,
                  top: `${item.y}%`,
                  transform: `translate(-50%, -50%) rotate(${item.rotation}deg) scale(${item.scale})`,
                  zIndex: item.zIndex,
                  width: '112px',
                }}
                className="absolute group cursor-pointer transition-transform hover:scale-105 focus:outline-none"
                title={`${String(album.Album)} — ${album.Artist} (${album.Rating.toFixed(1)}/10)`}
              >
                {itemFrame === 'pushpin' && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                    <div className="w-3.5 h-3.5 bg-[#ff4d79] border-2 border-black shadow-[2px_2px_0px_#000]" />
                  </div>
                )}
                {itemFrame === 'tape' && (
                  <div
                    className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-10 h-3.5 z-20 pointer-events-none -rotate-2 border-2 border-black/40"
                    style={{ background: '#f6e3a1' }}
                  />
                )}
                {itemFrame === 'vinyl-peek' && (
                  <div
                    className="absolute top-1/2 -right-5 -translate-y-1/2 w-24 h-24 rounded-full pointer-events-none transition-transform duration-200 group-hover:translate-x-2 border-2 border-black"
                    style={{
                      background:
                        'radial-gradient(circle, #ff4d79 0%, #ff4d79 18%, #18181b 19%, #09090b 45%, #27272a 46%, #09090b 100%)',
                    }}
                  >
                    <div className="absolute inset-0 m-auto w-2 h-2 rounded-full bg-white" />
                  </div>
                )}

                <div
                  className={`relative ${
                    itemFrame === 'matte'
                      ? 'p-1.5 bg-[#121215]'
                      : itemFrame === 'polaroid'
                      ? 'p-1.5 pb-5 bg-[#fef9ef]'
                      : ''
                  }`}
                  style={{
                    border: `3px solid ${theme.shellBorder}`,
                    boxShadow: getPreviewShadow(studio.customization.shadowDepth, theme.shellBorder),
                  }}
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-zinc-900">
                    {hasCover ? (
                      <img
                        src={album.CoverArt}
                        alt={String(album.Album)}
                        className="w-full h-full object-cover"
                        style={
                          studio.customization.pixelateAlbums
                            ? { imageRendering: 'pixelated' }
                            : undefined
                        }
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-zinc-800">
                        <Music className="w-6 h-6 text-white/25" />
                      </div>
                    )}

                    {studio.customization.showRatings && (
                      <div
                        className="absolute top-1 right-1 px-1 py-0.5 text-[8px] text-white leading-none border-2 border-black"
                        style={{
                          backgroundColor: ratingBadgeColor(album.Rating),
                          fontFamily: '"Press Start 2P", monospace',
                        }}
                      >
                        {album.Rating.toFixed(1)}
                      </div>
                    )}
                  </div>

                  {itemFrame === 'polaroid' && (
                    <div className="mt-1 px-0.5 text-center">
                      <p
                        className="text-sm font-bold text-zinc-900 truncate leading-none"
                        style={{ fontFamily: '"VT323", monospace' }}
                      >
                        {String(album.Album)}
                      </p>
                      <p
                        className="text-xs text-zinc-600 truncate leading-none"
                        style={{ fontFamily: '"VT323", monospace' }}
                      >
                        {album.Artist}
                      </p>
                    </div>
                  )}
                </div>

                {studio.customization.showTitles && itemFrame !== 'polaroid' && (
                  <div
                    className="mt-1.5 px-1.5 py-0.5 text-center"
                    style={{
                      backgroundColor: theme.badgeBg,
                      border: `2px solid ${theme.shellBorder}`,
                      boxShadow: pixelShadow(theme.shellBorder, 2),
                    }}
                  >
                    <p
                      className="text-xs truncate leading-none"
                      style={{ fontFamily: '"VT323", monospace', color: theme.textMain }}
                    >
                      {String(album.Album)}
                    </p>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal / Fullscreen View Toggle */}
      <button
        type="button"
        onClick={toggleHorizontalView}
        className="absolute top-3 right-3 z-40 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs cursor-pointer"
        style={{
          fontFamily: '"VT323", monospace',
          backgroundColor: horizontalOpen ? theme.accent : theme.shellBg,
          color: horizontalOpen ? theme.accentText : theme.textMain,
          border: `3px solid ${theme.shellBorder}`,
          boxShadow: pixelShadow(theme.shellBorder, 3),
        }}
        title={horizontalOpen ? 'Exit Horizontal View' : 'Open Wall Horizontally / Fullscreen'}
      >
        {horizontalOpen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        <span>{horizontalOpen ? 'EXIT' : 'HORIZONTAL'}</span>
      </button>
    </div>
  );

  if (horizontalOpen) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#07070b] flex items-center justify-center overflow-hidden">
        <div
          style={
            rotated90
              ? {
                  width: `${winSize.h}px`,
                  height: `${winSize.w}px`,
                  transform: 'rotate(90deg)',
                  transformOrigin: 'center center',
                  flexShrink: 0,
                }
              : {
                  width: '100%',
                  height: '100%',
                }
          }
        >
          {previewViewport}
        </div>
      </div>
    );
  }

  return previewViewport;
}
