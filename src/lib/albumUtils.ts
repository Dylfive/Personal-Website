import type { AlbumEntry } from '../types/album';

/** Parse `"HH:MM:SS"` or `"MM:SS"` album length strings into total seconds. */
export function parseLengthToSeconds(length?: string): number {
  if (!length) return 0;
  const parts = length.split(':').map(Number);
  if (parts.length === 3) {
    const asHMS = parts[0] * 3600 + parts[1] * 60 + parts[2];
    const asMS = parts[0] * 60 + parts[1];
    return parts[0] > 3 ? asMS : asHMS;
  }
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

/** Format a duration in seconds into `"Xh Ym"` or `"Ym"`. */
export function formatSeconds(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** Generate a deterministic dark gradient background from a string seed. */
export function generateGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h1 = Math.abs(hash % 360);
  const h2 = (h1 + 120) % 360;
  return `linear-gradient(135deg, hsl(${h1},70%,30%), hsl(${h2},80%,20%))`;
}

/** Extract dominant hue (0-360) from a cover image via hidden canvas. */
export async function extractDominantHue(src: string): Promise<number> {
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

/** Compute top genres ranked by average rating (requiring >= 2 albums). */
export function computeTopGenres(albums: AlbumEntry[], topN = 7) {
  const map: Record<string, { total: number; count: number }> = {};
  albums.forEach((a) => {
    const primary = a.Genre.split(',')[0].trim();
    if (!map[primary]) map[primary] = { total: 0, count: 0 };
    map[primary].total += a.Rating;
    map[primary].count += 1;
  });
  return Object.entries(map)
    .map(([genre, { total, count }]) => ({
      genre,
      avg: Math.round((total / count) * 10) / 10,
      count,
    }))
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.avg - a.avg)
    .slice(0, topN);
}

/** Compute collection-wide summary stats (oldest, newest, shortest, longest, ratings, top artist). */
export function computeStats(albums: AlbumEntry[]) {
  const sorted = [...albums].sort((a, b) => a['Release Year'] - b['Release Year']);
  const oldest = sorted[0];
  const newest = sorted[sorted.length - 1];

  const withLength = albums.filter((a) => parseLengthToSeconds(a.Length) > 0);
  const byLength = [...withLength].sort(
    (a, b) => parseLengthToSeconds(a.Length) - parseLengthToSeconds(b.Length)
  );
  const shortest = byLength[0];
  const longest = byLength[byLength.length - 1];

  const highestRated = [...albums].sort((a, b) => b.Rating - a.Rating)[0];
  const lowestRated = [...albums].sort((a, b) => a.Rating - b.Rating)[0];

  const avgRating =
    Math.round((albums.reduce((s, a) => s + a.Rating, 0) / (albums.length || 1)) * 10) / 10;

  const artistCounts: Record<string, number> = {};
  albums.forEach((a) => {
    artistCounts[a.Artist] = (artistCounts[a.Artist] || 0) + 1;
  });
  const topArtist = Object.entries(artistCounts).sort((a, b) => b[1] - a[1])[0];

  return { oldest, newest, shortest, longest, highestRated, lowestRated, avgRating, topArtist };
}

/** Compute 0.0–10.0 rating distribution buckets in 0.1 increments. */
export function computeRatingDistribution(albums: AlbumEntry[]) {
  const buckets: Record<string, number> = {};
  for (let i = 0; i <= 100; i++) {
    const val = (i / 10).toFixed(1);
    buckets[val] = 0;
  }
  albums.forEach((a) => {
    const rounded = Math.max(0, Math.min(10, Math.round(a.Rating * 10) / 10));
    const val = rounded.toFixed(1);
    if (buckets[val] !== undefined) buckets[val] += 1;
  });

  return Object.entries(buckets)
    .map(([ratingStr, count]) => ({
      rating: parseFloat(ratingStr),
      ratingStr,
      count,
      isInteger: ratingStr.endsWith('.0'),
    }))
    .sort((a, b) => a.rating - b.rating);
}
