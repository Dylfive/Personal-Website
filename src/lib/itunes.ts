import {
  fetchDeezerAlbumTracks,
  fetchMusicBrainzTracklist,
} from './albumPreviewFallback';

export interface ItunesArtist {
  artistId: number;
  artistName: string;
  primaryGenreName?: string;
}

export interface ItunesAlbum {
  collectionId: number;
  collectionName: string;
  artistName: string;
  artworkUrl100: string;
  collectionViewUrl: string;
  trackCount: number;
  releaseDate: string;
  primaryGenreName?: string;
  collectionType?: string;
  wrapperType?: string;
}

/** Formats milliseconds into HH:MM:SS */
export function formatMsToHMS(ms: number): string {
  if (!ms || ms <= 0) return '00:00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    hours.toString().padStart(2, '0'),
    minutes.toString().padStart(2, '0'),
    seconds.toString().padStart(2, '0'),
  ].join(':');
}

/** Upgrades an iTunes 100x100 artwork URL to a higher resolution. */
export function upgradeArtworkUrl(url: string | undefined, size = 600): string {
  if (!url) return '';
  return url.replace('100x100bb', `${size}x${size}bb`);
}

/** Returns true if an iTunes collection looks like a Single or EP rather than a full album. */
export function isSingleOrEp(album: ItunesAlbum): boolean {
  const lower = album.collectionName.toLowerCase();
  return (
    album.trackCount <= 3 ||
    lower.endsWith(' - single') ||
    lower.endsWith(' - ep')
  );
}

/** Searches iTunes for matching music artists. */
export async function searchItunesArtists(
  query: string,
  signal?: AbortSignal
): Promise<ItunesArtist[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    trimmed
  )}&entity=musicArtist&limit=6`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Failed to search artists on iTunes');
  }

  const data = await res.json();
  return (data.results || []).filter(
    (r: ItunesArtist) => Boolean(r.artistId && r.artistName)
  );
}

/** Fetches all albums for a given iTunes artist ID, sorted newest-first. */
export async function fetchArtistAlbums(
  artistId: number,
  signal?: AbortSignal
): Promise<ItunesAlbum[]> {
  const url = `https://itunes.apple.com/lookup?id=${artistId}&entity=album&limit=200`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Failed to load artist discography from iTunes');
  }

  const data = await res.json();
  const albums: ItunesAlbum[] = (data.results || []).filter(
    (r: ItunesAlbum) =>
      r.wrapperType === 'collection' &&
      (!r.collectionType || r.collectionType === 'Album') &&
      Boolean(r.collectionId && r.collectionName)
  );

  // Deduplicate exact collectionIds and sort newest-first
  const seen = new Set<number>();
  const unique = albums.filter((a) => {
    if (seen.has(a.collectionId)) return false;
    seen.add(a.collectionId);
    return true;
  });

  unique.sort((a, b) => {
    const da = a.releaseDate ? Date.parse(a.releaseDate) : 0;
    const db = b.releaseDate ? Date.parse(b.releaseDate) : 0;
    return db - da;
  });

  return unique;
}

/** Searches iTunes for matching albums by album name. */
export async function searchItunesAlbums(
  query: string,
  signal?: AbortSignal
): Promise<ItunesAlbum[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    trimmed
  )}&entity=album&limit=40`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Failed to search albums on iTunes');
  }

  const data = await res.json();
  const albums: ItunesAlbum[] = (data.results || []).filter(
    (r: ItunesAlbum) =>
      r.wrapperType === 'collection' &&
      (!r.collectionType || r.collectionType === 'Album') &&
      Boolean(r.collectionId && r.collectionName)
  );

  const seen = new Set<number>();
  return albums.filter((a) => {
    if (seen.has(a.collectionId)) return false;
    seen.add(a.collectionId);
    return true;
  });
}

/** Searches iTunes for a single best-matching studio album. */
export async function searchItunesAlbum(
  albumName: string,
  artistName: string
): Promise<ItunesAlbum | null> {
  const query = encodeURIComponent(`${albumName} ${artistName}`);
  const res = await fetch(
    `https://itunes.apple.com/search?term=${query}&entity=album&limit=15`
  );
  if (!res.ok) return null;

  const data = await res.json();
  const results: ItunesAlbum[] = data.results || [];
  if (results.length === 0) return null;

  return results.find((r) => !isSingleOrEp(r)) || results[0];
}

/** Fetches the total runtime (HH:MM:SS) of an iTunes album by its collectionId. */
export async function fetchItunesAlbumLength(
  collectionId: number
): Promise<string | undefined> {
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${collectionId}&entity=song`
  );
  if (!res.ok) return undefined;

  const data = await res.json();
  if (!data.results || data.results.length <= 1) return undefined;

  const songs = data.results.filter((r: { wrapperType?: string }) => r.wrapperType === 'track');
  const totalMs = songs.reduce(
    (sum: number, song: { trackTimeMillis?: number }) => sum + (song.trackTimeMillis || 0),
    0
  );
  return totalMs > 0 ? formatMsToHMS(totalMs) : undefined;
}

export interface ItunesTrackPreview {
  trackName: string;
  previewUrl: string;
  trackNumber?: number;
  discNumber?: number;
  trackTimeMillis?: number;
  collectionId: number;
}

export type TrackSource = 'itunes' | 'deezer' | 'musicbrainz';

export interface TrackLookupResult {
  tracks: ItunesTrackPreview[];
  source: TrackSource | 'none';
}

const albumTracksCache = new Map<string, TrackLookupResult>();

function extractCollectionIdFromAppleMusicUrl(url?: string): number | null {
  if (!url) return null;
  const match = url.match(/\/(\d+)(?:\?|$)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordOverlapRatio(a: string, b: string): number {
  const wordsA = new Set(a.split(' ').filter(Boolean));
  const wordsB = new Set(b.split(' ').filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let shared = 0;
  wordsA.forEach((w) => {
    if (wordsB.has(w)) shared += 1;
  });
  return shared / Math.max(wordsA.size, wordsB.size);
}

const DERIVATIVE_KEYWORDS = [
  'karaoke',
  'tribute',
  'instrumental',
  'sped up',
  'slowed',
  '8-bit',
  'lullaby',
  'made famous by',
];

function scoreItunesAlbum(
  candidate: ItunesAlbum,
  albumName: string,
  artistName: string
): number {
  const targetAlbum = normalizeForMatch(albumName);
  const targetArtist = normalizeForMatch(artistName);
  const candAlbum = normalizeForMatch(candidate.collectionName || '');
  const candArtist = normalizeForMatch(candidate.artistName || '');

  let score = 0;

  // Artist match
  if (candArtist === targetArtist) {
    score += 100;
  } else if (
    targetArtist &&
    (candArtist.includes(targetArtist) || targetArtist.includes(candArtist))
  ) {
    score += 60;
  } else if (wordOverlapRatio(candArtist, targetArtist) >= 0.5) {
    score += 25;
  } else {
    score -= 100;
  }

  // Album title match
  if (candAlbum === targetAlbum) {
    score += 80;
  } else if (
    targetAlbum &&
    (candAlbum.startsWith(targetAlbum) || candAlbum.includes(targetAlbum))
  ) {
    score += 45;
  } else if (targetAlbum && targetAlbum.includes(candAlbum) && candAlbum.length > 2) {
    score += 25;
  } else {
    score += Math.round(wordOverlapRatio(candAlbum, targetAlbum) * 30);
  }

  // Penalize Singles/EPs unless target album is one
  const lowerTarget = albumName.toLowerCase();
  if (
    isSingleOrEp(candidate) &&
    !lowerTarget.includes(' ep') &&
    !lowerTarget.includes('single')
  ) {
    score -= 60;
  }

  // Penalize derivative/karaoke/sped-up releases unless target asks for them
  const lowerCand = (candidate.collectionName || '').toLowerCase();
  for (const kw of DERIVATIVE_KEYWORDS) {
    if (lowerCand.includes(kw) && !lowerTarget.includes(kw)) {
      score -= 120;
    }
  }

  // Prefer full studio albums over 1-3 track samplers
  if (candidate.trackCount >= 6) {
    score += Math.min(10, candidate.trackCount);
  }

  return score;
}

function isReasonableCollectionMatch(
  collection: ItunesAlbum | undefined,
  albumName: string,
  artistName: string
): boolean {
  if (!collection) return false;
  return scoreItunesAlbum(collection, albumName, artistName) >= 40;
}

interface RawLookupTrack {
  wrapperType?: string;
  kind?: string;
  trackName?: string;
  previewUrl?: string;
  trackNumber?: number;
  discNumber?: number;
  trackTimeMillis?: number;
}

async function lookupCollectionTracks(
  collectionId: number,
  signal?: AbortSignal
): Promise<{ collection?: ItunesAlbum; tracks: ItunesTrackPreview[] }> {
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${collectionId}&entity=song&limit=200`,
    { signal }
  );
  if (!res.ok) return { tracks: [] };

  const data = await res.json();
  const results: Array<ItunesAlbum & RawLookupTrack> = data.results || [];
  const collection = results.find((r) => r.wrapperType === 'collection');

  const rawTracks = results.filter(
    (r) => r.wrapperType === 'track' && (!r.kind || r.kind === 'song')
  );

  rawTracks.sort((a, b) => {
    const discDiff = (a.discNumber ?? 1) - (b.discNumber ?? 1);
    if (discDiff !== 0) return discDiff;
    return (a.trackNumber ?? 999) - (b.trackNumber ?? 999);
  });

  const tracks: ItunesTrackPreview[] = rawTracks.map((t, idx) => ({
    trackName: t.trackName || `Track ${t.trackNumber ?? idx + 1}`,
    previewUrl: t.previewUrl || '',
    trackNumber: t.trackNumber ?? idx + 1,
    discNumber: t.discNumber ?? 1,
    trackTimeMillis: t.trackTimeMillis,
    collectionId,
  }));

  return { collection, tracks };
}

async function fetchItunesOnlyTracks(
  albumName: string,
  artistName: string,
  appleMusicLink?: string,
  signal?: AbortSignal
): Promise<ItunesTrackPreview[]> {
  // 1. Try AppleMusicLink collectionId first, but validate that it matches the album/artist
  const linkedId = extractCollectionIdFromAppleMusicUrl(appleMusicLink);
  if (linkedId) {
    const { collection, tracks } = await lookupCollectionTracks(linkedId, signal);
    const hasPlayable = tracks.some((t) => Boolean(t.previewUrl));
    if (
      hasPlayable &&
      isReasonableCollectionMatch(collection, albumName, artistName)
    ) {
      return tracks;
    }
  }

  // 2. Search iTunes albums and rank candidates by artist + title accuracy
  const searchTerms = [
    `${albumName} ${artistName}`,
    normalizeForMatch(`${albumName} ${artistName}`),
  ];

  let candidates: ItunesAlbum[] = [];
  for (const term of searchTerms) {
    if (!term.trim()) continue;
    const searchRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=25`,
      { signal }
    );
    if (!searchRes.ok) continue;
    const searchData = await searchRes.json();
    const results: ItunesAlbum[] = (searchData.results || []).filter(
      (r: ItunesAlbum) =>
        r.wrapperType === 'collection' &&
        Boolean(r.collectionId && r.collectionName)
    );
    if (results.length > 0) {
      candidates = results;
      break;
    }
  }

  const validCandidates = candidates
    .map((cand) => ({
      cand,
      score: scoreItunesAlbum(cand, albumName, artistName),
    }))
    .filter((entry) => entry.score >= 40)
    .sort((a, b) => b.score - a.score);

  // 3. Try top scored valid candidates until we get playable tracks
  for (const { cand } of validCandidates.slice(0, 3)) {
    if (cand.collectionId === linkedId) continue;
    const { tracks } = await lookupCollectionTracks(cand.collectionId, signal);
    if (tracks.some((t) => Boolean(t.previewUrl))) {
      return tracks;
    }
  }

  return [];
}

/**
 * Fetches tracks from a specific database ('itunes' | 'deezer' | 'musicbrainz')
 * or automatically tries iTunes -> Deezer -> MusicBrainz when source is omitted.
 */
export async function fetchAlbumTracksWithSource(
  albumName: string,
  artistName: string,
  appleMusicLink?: string,
  preferredSource?: TrackSource,
  signal?: AbortSignal
): Promise<TrackLookupResult> {
  const modeKey = preferredSource ?? 'auto';
  const cacheKey = `${modeKey}::${albumName.trim().toLowerCase()}::${artistName.trim().toLowerCase()}`;
  const cached = albumTracksCache.get(cacheKey);
  if (cached) return cached;

  if (preferredSource === 'itunes') {
    const tracks = await fetchItunesOnlyTracks(albumName, artistName, appleMusicLink, signal);
    const result: TrackLookupResult = { tracks, source: tracks.length > 0 ? 'itunes' : 'none' };
    albumTracksCache.set(cacheKey, result);
    return result;
  }

  if (preferredSource === 'deezer') {
    const tracks = await fetchDeezerAlbumTracks(albumName, artistName, signal);
    const result: TrackLookupResult = { tracks, source: tracks.length > 0 ? 'deezer' : 'none' };
    albumTracksCache.set(cacheKey, result);
    return result;
  }

  if (preferredSource === 'musicbrainz') {
    const tracks = await fetchMusicBrainzTracklist(albumName, artistName, signal);
    const result: TrackLookupResult = {
      tracks,
      source: tracks.length > 0 ? 'musicbrainz' : 'none',
    };
    albumTracksCache.set(cacheKey, result);
    return result;
  }

  // Auto chain: iTunes -> Deezer -> MusicBrainz
  const itunesTracks = await fetchItunesOnlyTracks(
    albumName,
    artistName,
    appleMusicLink,
    signal
  );
  if (itunesTracks.length > 0) {
    const result: TrackLookupResult = { tracks: itunesTracks, source: 'itunes' };
    albumTracksCache.set(cacheKey, result);
    return result;
  }

  const deezerTracks = await fetchDeezerAlbumTracks(albumName, artistName, signal);
  if (deezerTracks.length > 0) {
    const result: TrackLookupResult = { tracks: deezerTracks, source: 'deezer' };
    albumTracksCache.set(cacheKey, result);
    return result;
  }

  const mbTracks = await fetchMusicBrainzTracklist(albumName, artistName, signal);
  const result: TrackLookupResult = {
    tracks: mbTracks,
    source: mbTracks.length > 0 ? 'musicbrainz' : 'none',
  };
  albumTracksCache.set(cacheKey, result);
  return result;
}

/**
 * Fetches all tracks (with 30-second preview URLs where available) for an album,
 * sorted by disc number then track number.
 */
export async function fetchAlbumTracks(
  albumName: string,
  artistName: string,
  appleMusicLink?: string,
  signal?: AbortSignal
): Promise<ItunesTrackPreview[]> {
  const { tracks } = await fetchAlbumTracksWithSource(
    albumName,
    artistName,
    appleMusicLink,
    undefined,
    signal
  );
  return tracks;
}

/**
 * Fetches the 30-second iTunes preview URL for the first playable track of an album.
 */
export async function fetchFirstTrackPreview(
  albumName: string,
  artistName: string,
  appleMusicLink?: string,
  signal?: AbortSignal
): Promise<ItunesTrackPreview | null> {
  const tracks = await fetchAlbumTracks(albumName, artistName, appleMusicLink, signal);
  return tracks.find((t) => Boolean(t.previewUrl)) ?? null;
}
