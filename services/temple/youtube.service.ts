const YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3";
const CHANNEL_CACHE_KEY = "youtube_channel_id_cache";
const CHANNEL_ID_PATTERN = /^UC[\w-]{22}$/;

interface YouTubeChannelListResponse {
  items?: Array<{ id?: string }>;
  error?: { message?: string };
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
  error?: { message?: string };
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

function decodeHtmlEntities(text: string): string {
  if (typeof document === "undefined") return text;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

async function youtubeGet<T>(
  endpoint: string,
  params: Record<string, string>,
): Promise<T> {
  const query = new URLSearchParams(params);
  const response = await fetch(`${YOUTUBE_API_BASE}/${endpoint}?${query}`);
  const data = (await response.json()) as T & {
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(data.error?.message || "YouTube API request failed.");
  }

  return data;
}

function readChannelCache(): Record<string, string> {
  try {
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

function writeChannelCache(cache: Record<string, string>): void {
  try {
    localStorage.setItem(CHANNEL_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export async function resolveChannelId(
  value: string,
  apiKey: string,
): Promise<string> {
  const input = value.trim();

  if (CHANNEL_ID_PATTERN.test(input)) {
    return input;
  }

  const handle = (input.startsWith("@") ? input : `@${input}`).toLowerCase();
  const cache = readChannelCache();

  if (cache[handle]) {
    return cache[handle];
  }

  const data = await youtubeGet<YouTubeChannelListResponse>("channels", {
    part: "id",
    forHandle: handle,
    key: apiKey,
  });

  const channelId = data.items?.[0]?.id;
  if (!channelId) {
    throw new Error("YouTube channel not found.");
  }

  cache[handle] = channelId;
  writeChannelCache(cache);

  return channelId;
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
    embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&controls=1`,
  };
}

export async function fetchCompletedStreams(
  channelId: string,
  apiKey: string,
  maxResults = 5,
): Promise<{
  streams: DetectedLiveStream[];
  rawResponse: YouTubeSearchResponse;
}> {
  const rawResponse = await youtubeGet<YouTubeSearchResponse>("search", {
    part: "snippet",
    channelId,
    type: "video",
    eventType: "completed",
    order: "date",
    maxResults: String(maxResults),
    key: apiKey,
  });

  const streams = (rawResponse.items || [])
    .map(mapSearchItemToStream)
    .filter((s): s is DetectedLiveStream => s !== null);

  return { streams, rawResponse };
}

export async function detectLiveStream(
  channelInput: string,
  apiKey: string,
): Promise<{
  channelId: string;
  stream: DetectedLiveStream | null;
  rawResponse: YouTubeSearchResponse;
}> {
  if (!apiKey.trim()) {
    throw new Error(
      "Missing YouTube API key. Set NEXT_PUBLIC_YOUTUBE_API_KEY in your environment.",
    );
  }

  if (!channelInput.trim()) {
    throw new Error("Please enter a YouTube channel ID or handle.");
  }

  const channelId = await resolveChannelId(channelInput, apiKey);

  const rawResponse = await youtubeGet<YouTubeSearchResponse>("search", {
    part: "snippet",
    channelId,
    type: "video",
    eventType: "live",
    maxResults: "1",
    key: apiKey,
  });

  const item = rawResponse.items?.[0];
  const stream = item ? mapSearchItemToStream(item) : null;

  return {
    channelId,
    stream,
    rawResponse,
  };
}
