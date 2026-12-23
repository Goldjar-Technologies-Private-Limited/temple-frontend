const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
const CHANNEL_CACHE_KEY = "youtube_channel_id_cache";
const CACHE_VERSION = "v1";
const CACHE_PREFIX = `yt_cache_${CACHE_VERSION}:`;
const METRICS_STORAGE_KEY = "youtube_api_metrics_v1";
const MAX_RECENT_EVENTS = 50;
const CHANNEL_ID_PATTERN = /^UC[\w-]{22}$/;

/**
 * Configurable TTL constants (in milliseconds) per cache category.
 */
export const YOUTUBE_CACHE_TTL_MS = {
  channelId: 30 * 24 * 60 * 60 * 1000, // 30 days
  uploadsPlaylistId: 30 * 24 * 60 * 60 * 1000, // 30 days
  liveStatus: 60 * 1000, // 60 seconds
  completedStreams: 15 * 60 * 1000, // 15 minutes
  videoMetadata: 30 * 60 * 1000, // 30 minutes
} as const;

const MAX_PLAYLIST_SCAN_PAGES = 3;
const PLAYLIST_PAGE_SIZE = 25;

/**
 * Google YouTube Data API v3 quota model:
 * - `search.list` costs 1 quota point per call in the separate "Search Queries"
 *   bucket (default allowance: 100 calls/day — NOT 100 units per call).
 * - Other read endpoints (`channels.list`, `videos.list`, `playlistItems.list`)
 *   cost 1 unit in the general quota bucket.
 */
export const YOUTUBE_QUOTA_COSTS: Record<string, number> = {
  channels: 1,
  search: 1,
  videos: 1,
  playlistItems: 1,
};

export type YouTubeRequestCategory =
  | "channelId"
  | "uploadsPlaylistId"
  | "liveStatus"
  | "completedStreams"
  | "videoMetadata";

export type YouTubeRequestInitiator = "lifecycle" | "user";

export interface YouTubeRequestEvent {
  endpoint: string;
  timestamp: string;
  category: YouTubeRequestCategory;
  ok: boolean;
  httpStatus: number | null;
  durationMs: number;
  estimatedQuotaCost: number;
  initiator: YouTubeRequestInitiator;
  errorReason?: string;
}

export interface YouTubeApiMetrics {
  totalRequests: number;
  searchListCalls: number;
  otherCalls: number;
  successfulRequests: number;
  failedRequests: number;
  cacheHits: number;
  cacheMisses: number;
  deduplicatedRequests: number;
  searchBucketUsage: number;
  generalBucketUnits: number;
  estimatedQuotaByBucket: {
    searchQueries: number;
    general: number;
  };
  recentEvents: YouTubeRequestEvent[];
}

export interface YouTubeRequestOptions {
  initiator?: YouTubeRequestInitiator;
  bypassCache?: boolean;
}

export class YouTubeApiError extends Error {
  readonly status: number | null;
  readonly reason: string | undefined;
  readonly isQuotaExceeded: boolean;

  constructor(message: string, status: number | null = null, reason?: string) {
    super(message);
    this.name = "YouTubeApiError";
    this.status = status;
    this.reason = reason;
    this.isQuotaExceeded = reason === "quotaExceeded";
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  version: string;
}

interface YouTubeChannelListResponse {
  items?: Array<{
    id?: string;
    contentDetails?: {
      relatedPlaylists?: {
        uploads?: string;
      };
    };
  }>;
  error?: {
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

interface YouTubePlaylistItemsResponse {
  nextPageToken?: string;
  items?: Array<{
    contentDetails?: {
      videoId?: string;
    };
  }>;
  error?: {
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

interface YouTubeVideoItem {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: YouTubeThumbnail;
      medium?: YouTubeThumbnail;
      default?: YouTubeThumbnail;
    };
  };
  liveStreamingDetails?: {
    actualStartTime?: string;
    actualEndTime?: string;
  };
}

export interface YouTubeVideosListResponse {
  items?: YouTubeVideoItem[];
  error?: {
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

interface YouTubeThumbnail {
  url?: string;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: YouTubeThumbnail;
      medium?: YouTubeThumbnail;
      default?: YouTubeThumbnail;
    };
  };
}

export interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  error?: {
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

export interface DetectedLiveStream {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  thumbnailUrl: string;
  watchUrl: string;
  embedUrl: string;
}

// =========================================================
// In-memory cache & in-flight request deduplication maps
// =========================================================

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function createEmptyMetrics(): YouTubeApiMetrics {
  return {
    totalRequests: 0,
    searchListCalls: 0,
    otherCalls: 0,
    successfulRequests: 0,
    failedRequests: 0,
    cacheHits: 0,
    cacheMisses: 0,
    deduplicatedRequests: 0,
    searchBucketUsage: 0,
    generalBucketUnits: 0,
    estimatedQuotaByBucket: {
      searchQueries: 0,
      general: 0,
    },
    recentEvents: [],
  };
}

function readMetrics(): YouTubeApiMetrics {
  try {
    if (typeof localStorage === "undefined") return createEmptyMetrics();
    const raw = localStorage.getItem(METRICS_STORAGE_KEY);
    if (!raw) return createEmptyMetrics();
    const parsed = JSON.parse(raw) as Partial<YouTubeApiMetrics>;
    const base = createEmptyMetrics();
    const searchBucketUsage =
      typeof parsed.searchBucketUsage === "number"
        ? parsed.searchBucketUsage
        : base.searchBucketUsage;
    const generalBucketUnits =
      typeof parsed.generalBucketUnits === "number"
        ? parsed.generalBucketUnits
        : base.generalBucketUnits;
    return {
      ...base,
      ...parsed,
      searchBucketUsage,
      generalBucketUnits,
      estimatedQuotaByBucket: {
        searchQueries: searchBucketUsage,
        general: generalBucketUnits,
      },
      recentEvents: Array.isArray(parsed.recentEvents)
        ? parsed.recentEvents.slice(0, MAX_RECENT_EVENTS)
        : [],
    };
  } catch {
    return createEmptyMetrics();
  }
}

function writeMetrics(metrics: YouTubeApiMetrics): void {
  metrics.estimatedQuotaByBucket = {
    searchQueries: metrics.searchBucketUsage,
    general: metrics.generalBucketUnits,
  };
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(METRICS_STORAGE_KEY, JSON.stringify(metrics));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function syncDevGlobalMetrics(metrics: YouTubeApiMetrics): void {
  if (process.env.NODE_ENV === "development" && typeof window !== "undefined") {
    (
      window as unknown as { __YOUTUBE_API_METRICS__?: YouTubeApiMetrics }
    ).__YOUTUBE_API_METRICS__ = metrics;
  }
}

function updateMetrics(mutator: (m: YouTubeApiMetrics) => void): void {
  const metrics = readMetrics();
  mutator(metrics);
  writeMetrics(metrics);
  syncDevGlobalMetrics(metrics);
}

export function getYouTubeApiMetrics(): YouTubeApiMetrics {
  return readMetrics();
}

export function resetYouTubeApiMetrics(): void {
  const empty = createEmptyMetrics();
  writeMetrics(empty);
  syncDevGlobalMetrics(empty);
}

// =========================================================
// Versioned browser cache (memory + localStorage)
// =========================================================

function buildCacheKey(category: YouTubeRequestCategory, key: string): string {
  return `${CACHE_PREFIX}${category}:${key}`;
}

function isValidCacheEntry<T>(
  entry: unknown,
  now: number,
): entry is CacheEntry<T> {
  if (!entry || typeof entry !== "object") return false;
  const candidate = entry as Partial<CacheEntry<T>>;
  if (candidate.version !== CACHE_VERSION) return false;
  if (
    typeof candidate.expiresAt !== "number" ||
    !Number.isFinite(candidate.expiresAt) ||
    candidate.expiresAt <= now
  ) {
    return false;
  }
  if (
    !("value" in candidate) ||
    candidate.value === undefined ||
    candidate.value === null
  ) {
    return false;
  }
  return true;
}

function readCache<T>(cacheKey: string): T | null {
  const now = Date.now();
  const memEntry = memoryCache.get(cacheKey);
  if (memEntry) {
    if (isValidCacheEntry<T>(memEntry, now)) {
      return memEntry.value;
    }
    memoryCache.delete(cacheKey);
  }

  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCacheEntry<T>(parsed, now)) {
      localStorage.removeItem(cacheKey);
      return null;
    }
    memoryCache.set(cacheKey, parsed);
    return parsed.value;
  } catch {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(cacheKey);
      }
    } catch {
      // Ignore removal errors
    }
    return null;
  }
}

function writeCache<T>(cacheKey: string, value: T, ttlMs: number): void {
  const entry: CacheEntry<T> = {
    value,
    expiresAt: Date.now() + ttlMs,
    version: CACHE_VERSION,
  };
  memoryCache.set(cacheKey, entry);
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(cacheKey, JSON.stringify(entry));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

// =========================================================
// Centralized YouTube Data API v3 request layer
// =========================================================

interface RequestConfig {
  endpoint: string;
  params: Record<string, string>;
  category: YouTubeRequestCategory;
  cacheKey: string;
  ttlMs: number;
  initiator: YouTubeRequestInitiator;
  bypassCache?: boolean;
}

async function executeYouTubeRequest<T>(config: RequestConfig): Promise<T> {
  const {
    endpoint,
    params,
    category,
    cacheKey,
    ttlMs,
    initiator,
    bypassCache = false,
  } = config;

  if (!bypassCache) {
    const cached = readCache<T>(cacheKey);
    if (cached !== null) {
      updateMetrics((m) => {
        m.cacheHits += 1;
      });
      return cached;
    }
  }

  const existingPromise = inFlightRequests.get(cacheKey);
  if (existingPromise) {
    updateMetrics((m) => {
      m.deduplicatedRequests += 1;
    });
    return existingPromise as Promise<T>;
  }

  updateMetrics((m) => {
    m.cacheMisses += 1;
  });

  const quotaCost = YOUTUBE_QUOTA_COSTS[endpoint] ?? 1;
  const startedAt =
    typeof performance !== "undefined" ? performance.now() : Date.now();

  // Count outgoing request exactly once when initiated
  updateMetrics((m) => {
    m.totalRequests += 1;
    if (endpoint === "search") {
      m.searchListCalls += 1;
      m.searchBucketUsage += quotaCost;
    } else {
      m.otherCalls += 1;
      m.generalBucketUnits += quotaCost;
    }
  });

  const requestPromise = (async () => {
    const query = new URLSearchParams(params);
    let httpStatus: number | null = null;
    let errorReason: string | undefined;

    try {
      const response = await fetch(`${YOUTUBE_API_BASE}/${endpoint}?${query}`);
      httpStatus = response.status;

      const data = (await response.json()) as T & {
        error?: {
          message?: string;
          errors?: Array<{ reason?: string }>;
        };
      };

      if (!response.ok) {
        errorReason = data.error?.errors?.[0]?.reason;
        throw new YouTubeApiError(
          errorReason === "quotaExceeded"
            ? "YouTube API daily quota exceeded. Please try again later."
            : data.error?.message || "YouTube API request failed.",
          httpStatus,
          errorReason,
        );
      }

      const durationMs = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          startedAt,
      );

      updateMetrics((m) => {
        m.successfulRequests += 1;
        m.recentEvents = [
          {
            endpoint,
            timestamp: new Date().toISOString(),
            category,
            ok: true,
            httpStatus,
            durationMs,
            estimatedQuotaCost: quotaCost,
            initiator,
          },
          ...m.recentEvents,
        ].slice(0, MAX_RECENT_EVENTS);
      });

      writeCache(cacheKey, data, ttlMs);
      return data;
    } catch (err: unknown) {
      const durationMs = Math.round(
        (typeof performance !== "undefined" ? performance.now() : Date.now()) -
          startedAt,
      );
      const ytErr =
        err instanceof YouTubeApiError
          ? err
          : new YouTubeApiError(
              err instanceof Error ? err.message : "Network request failed.",
              httpStatus,
            );

      updateMetrics((m) => {
        m.failedRequests += 1;
        m.recentEvents = [
          {
            endpoint,
            timestamp: new Date().toISOString(),
            category,
            ok: false,
            httpStatus: ytErr.status,
            durationMs,
            estimatedQuotaCost: quotaCost,
            initiator,
            errorReason: ytErr.reason,
          },
          ...m.recentEvents,
        ].slice(0, MAX_RECENT_EVENTS);
      });

      throw ytErr;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
}

// =========================================================
// Helpers & legacy channel ID cache compatibility
// =========================================================

function decodeHtmlEntities(text: string): string {
  if (typeof document === "undefined") return text;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

function readLegacyChannelCache(): Record<string, string> {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(CHANNEL_CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeLegacyChannelCache(cache: Record<string, string>): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(CHANNEL_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function mapSearchItemToStream(
  item: YouTubeSearchItem,
): DetectedLiveStream | null {
  const videoId = item.id?.videoId;
  const snippet = item.snippet;
  if (!videoId || !snippet) return null;

  const thumbnailUrl =
    snippet.thumbnails?.high?.url ||
    snippet.thumbnails?.medium?.url ||
    snippet.thumbnails?.default?.url ||
    "";

  return {
    videoId,
    title: decodeHtmlEntities(snippet.title || "Live Stream"),
    channelTitle: snippet.channelTitle || "",
    publishedAt: snippet.publishedAt || "",
    thumbnailUrl,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&playsinline=1&controls=1`,
  };
}

// =========================================================
// Public API
// =========================================================

export async function resolveChannelId(
  value: string,
  apiKey: string,
  options?: YouTubeRequestOptions,
): Promise<string> {
  const input = value.trim();

  if (CHANNEL_ID_PATTERN.test(input)) {
    return input;
  }

  const handle = (input.startsWith("@") ? input : `@${input}`).toLowerCase();
  const versionedKey = buildCacheKey("channelId", handle);

  if (!options?.bypassCache) {
    const cachedResponse = readCache<YouTubeChannelListResponse>(versionedKey);
    const cachedId = cachedResponse?.items?.[0]?.id;
    if (cachedId && CHANNEL_ID_PATTERN.test(cachedId)) {
      updateMetrics((m) => {
        m.cacheHits += 1;
      });
      return cachedId;
    }

    // Migrate valid legacy entry into the versioned TTL cache
    const legacyCache = readLegacyChannelCache();
    const legacyId = legacyCache[handle];
    if (typeof legacyId === "string" && CHANNEL_ID_PATTERN.test(legacyId)) {
      writeCache<YouTubeChannelListResponse>(
        versionedKey,
        { items: [{ id: legacyId }] },
        YOUTUBE_CACHE_TTL_MS.channelId,
      );
      delete legacyCache[handle];
      writeLegacyChannelCache(legacyCache);
      updateMetrics((m) => {
        m.cacheHits += 1;
      });
      return legacyId;
    }
  }

  const data = await executeYouTubeRequest<YouTubeChannelListResponse>({
    endpoint: "channels",
    params: {
      part: "id",
      forHandle: handle,
      key: apiKey,
    },
    category: "channelId",
    cacheKey: versionedKey,
    ttlMs: YOUTUBE_CACHE_TTL_MS.channelId,
    initiator: options?.initiator ?? "lifecycle",
    bypassCache: options?.bypassCache,
  });

  const channelId = data.items?.[0]?.id;
  if (!channelId || !CHANNEL_ID_PATTERN.test(channelId)) {
    throw new YouTubeApiError("YouTube channel not found.", 404, "notFound");
  }

  return channelId;
}

function mapVideoItemToCompletedStream(
  item: YouTubeVideoItem,
): DetectedLiveStream | null {
  const videoId = item.id;
  const snippet = item.snippet;
  const actualEndTime = item.liveStreamingDetails?.actualEndTime;
  if (!videoId || !snippet || !actualEndTime) return null;

  const thumbnailUrl =
    snippet.thumbnails?.high?.url ||
    snippet.thumbnails?.medium?.url ||
    snippet.thumbnails?.default?.url ||
    "";

  return {
    videoId,
    title: decodeHtmlEntities(snippet.title || "Live Stream"),
    channelTitle: snippet.channelTitle || "",
    publishedAt: actualEndTime || snippet.publishedAt || "",
    thumbnailUrl,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=0&playsinline=1&controls=1`,
  };
}

async function resolveUploadsPlaylistId(
  channelId: string,
  apiKey: string,
  options?: YouTubeRequestOptions,
): Promise<string> {
  const data = await executeYouTubeRequest<YouTubeChannelListResponse>({
    endpoint: "channels",
    params: {
      part: "contentDetails",
      id: channelId,
      key: apiKey,
    },
    category: "uploadsPlaylistId",
    cacheKey: buildCacheKey("uploadsPlaylistId", channelId),
    ttlMs: YOUTUBE_CACHE_TTL_MS.uploadsPlaylistId,
    initiator: options?.initiator ?? "lifecycle",
    bypassCache: options?.bypassCache,
  });

  const uploadsId = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) {
    throw new YouTubeApiError(
      "Could not resolve channel uploads playlist.",
      404,
      "notFound",
    );
  }

  return uploadsId;
}

export async function fetchCompletedStreams(
  channelId: string,
  apiKey: string,
  maxResults = 5,
  options?: YouTubeRequestOptions,
): Promise<{
  streams: DetectedLiveStream[];
  rawResponse: YouTubeVideosListResponse | YouTubeSearchResponse;
}> {
  const completedCacheKey = buildCacheKey(
    "completedStreams",
    `${channelId}:${maxResults}`,
  );

  if (!options?.bypassCache) {
    const cached = readCache<{
      streams: DetectedLiveStream[];
      rawResponse: YouTubeVideosListResponse | YouTubeSearchResponse;
    }>(completedCacheKey);
    if (cached !== null) {
      updateMetrics((m) => {
        m.cacheHits += 1;
      });
      return cached;
    }
  }

  const uploadsPlaylistId = await resolveUploadsPlaylistId(
    channelId,
    apiKey,
    options,
  );

  const collected: DetectedLiveStream[] = [];
  const allVideoItems: YouTubeVideoItem[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < MAX_PLAYLIST_SCAN_PAGES; page += 1) {
    const playlistParams: Record<string, string> = {
      part: "contentDetails",
      playlistId: uploadsPlaylistId,
      maxResults: String(PLAYLIST_PAGE_SIZE),
      key: apiKey,
    };
    if (pageToken) {
      playlistParams.pageToken = pageToken;
    }

    const playlistRes =
      await executeYouTubeRequest<YouTubePlaylistItemsResponse>({
        endpoint: "playlistItems",
        params: playlistParams,
        category: "completedStreams",
        cacheKey: buildCacheKey(
          "completedStreams",
          `pl:${uploadsPlaylistId}:${pageToken || "first"}`,
        ),
        ttlMs: YOUTUBE_CACHE_TTL_MS.completedStreams,
        initiator: options?.initiator ?? "lifecycle",
        bypassCache: options?.bypassCache,
      });

    const videoIds = (playlistRes.items || [])
      .map((item) => item.contentDetails?.videoId)
      .filter((id): id is string => Boolean(id));

    if (videoIds.length > 0) {
      const videosRes = await executeYouTubeRequest<YouTubeVideosListResponse>({
        endpoint: "videos",
        params: {
          part: "snippet,liveStreamingDetails",
          id: videoIds.join(","),
          key: apiKey,
        },
        category: "videoMetadata",
        cacheKey: buildCacheKey("videoMetadata", videoIds.join(",")),
        ttlMs: YOUTUBE_CACHE_TTL_MS.videoMetadata,
        initiator: options?.initiator ?? "lifecycle",
        bypassCache: options?.bypassCache,
      });

      const items = videosRes.items || [];
      allVideoItems.push(...items);

      for (const item of items) {
        const mapped = mapVideoItemToCompletedStream(item);
        if (mapped) {
          collected.push(mapped);
        }
      }
    }

    if (collected.length >= maxResults || !playlistRes.nextPageToken) {
      break;
    }
    pageToken = playlistRes.nextPageToken;
  }

  let streams = collected
    .sort((a, b) => {
      const timeA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const timeB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return timeB - timeA;
    })
    .slice(0, maxResults);

  // Fallback to search.list when completed broadcasts are older than the
  // bounded uploads playlist scan window (3 x 25 = 75 videos).
  let finalRawResponse: YouTubeVideosListResponse | YouTubeSearchResponse = {
    items: allVideoItems,
  };

  if (streams.length === 0) {
    const searchRes = await executeYouTubeRequest<YouTubeSearchResponse>({
      endpoint: "search",
      params: {
        part: "snippet",
        channelId,
        type: "video",
        eventType: "completed",
        order: "date",
        maxResults: String(maxResults),
        key: apiKey,
      },
      category: "completedStreams",
      cacheKey: buildCacheKey(
        "completedStreams",
        `search:${channelId}:${maxResults}`,
      ),
      ttlMs: YOUTUBE_CACHE_TTL_MS.completedStreams,
      initiator: options?.initiator ?? "lifecycle",
      bypassCache: options?.bypassCache,
    });

    streams = (searchRes.items || [])
      .map(mapSearchItemToStream)
      .filter((s): s is DetectedLiveStream => s !== null);
    finalRawResponse = searchRes;
  }

  const result = {
    streams,
    rawResponse: finalRawResponse,
  };

  writeCache(completedCacheKey, result, YOUTUBE_CACHE_TTL_MS.completedStreams);
  return result;
}

export async function detectLiveStream(
  channelInput: string,
  apiKey: string,
  options?: YouTubeRequestOptions,
): Promise<{
  channelId: string;
  stream: DetectedLiveStream | null;
  rawResponse: YouTubeSearchResponse;
}> {
  if (!apiKey.trim()) {
    throw new YouTubeApiError(
      "Missing YouTube API key. Set NEXT_PUBLIC_YOUTUBE_API_KEY in your environment.",
    );
  }

  if (!channelInput.trim()) {
    throw new YouTubeApiError("Please enter a YouTube channel ID or handle.");
  }

  const channelId = await resolveChannelId(channelInput, apiKey, options);

  const rawResponse = await executeYouTubeRequest<YouTubeSearchResponse>({
    endpoint: "search",
    params: {
      part: "snippet",
      channelId,
      type: "video",
      eventType: "live",
      maxResults: "1",
      key: apiKey,
    },
    category: "liveStatus",
    cacheKey: buildCacheKey("liveStatus", channelId),
    ttlMs: YOUTUBE_CACHE_TTL_MS.liveStatus,
    initiator: options?.initiator ?? "lifecycle",
    bypassCache: options?.bypassCache,
  });

  const item = rawResponse.items?.[0];
  const stream = item ? mapSearchItemToStream(item) : null;

  return {
    channelId,
    stream,
    rawResponse,
  };
}
