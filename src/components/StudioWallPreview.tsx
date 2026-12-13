import { useMemo } from 'react';
import { Music } from 'lucide-react';
import type { AlbumEntry } from '../types/album';
import type { WallStudioState } from '../types/wallStudio';
import { getAlbumKey } from '../lib/wallStudioStore';
import WallBackgroundLayer from './wall-studio/WallBackgrounds';
import { PixelStickerSprite } from './wall-studio/PixelStickerItem';

interface StudioWallPreviewProps {
  studio: WallStudioState;
  albums: AlbumEntry[];
  onSelectAlbum: (album: AlbumEntry) => void;
}

/**
 * Read-only public preview of a user's Wall Studio layout (C2) for UserWallPage.
 */
export default function StudioWallPreview({
  studio,
  albums,
  onSelectAlbum,
}: StudioWallPreviewProps) {
  const albumMap = useMemo(() => {
    const map = new Map<string, AlbumEntry>();
    albums.forEach((a) => map.set(getAlbumKey(a), a));
    return map;
  }, [albums]);

  const frame = studio.customization.globalFrame;

  return (
    <div className="relative w-full h-[520px] sm:h-[640px] rounded-3xl border border-white/15 overflow-hidden shadow-2xl select-none">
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
            <PixelStickerSprite kind={stk.kind} size={40} />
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
              }}
              className="absolute w-20 sm:w-28 group cursor-pointer transition-transform hover:scale-105 focus:outline-none"
              title={`${String(album.Album)} — ${album.Artist} (${album.Rating.toFixed(1)}/10)`}
            >
              {itemFrame === 'tape' && (
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3 bg-amber-200/75 rotate-[-2deg] z-20 pointer-events-none" />
              )}
              {itemFrame === 'pushpin' && (
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-red-500 border border-red-200 z-20 pointer-events-none shadow" />
              )}
              <div
                className={`overflow-hidden ${
                  itemFrame === 'polaroid'
                    ? 'bg-[#f4f1ea] p-1.5 pb-4 rounded-sm shadow-xl'
                    : itemFrame === 'matte'
                    ? 'bg-neutral-900 p-1.5 rounded-md border border-white/25 shadow-xl'
                    : 'rounded-lg border border-white/20 shadow-xl'
                }`}
              >
                <div className="aspect-square w-full overflow-hidden bg-black/40">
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
                    <div className="w-full h-full flex items-center justify-center bg-white/5">
                      <Music className="w-5 h-5 text-white/30" />
                    </div>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
