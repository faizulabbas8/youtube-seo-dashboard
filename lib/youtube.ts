// Thin wrappers around the YouTube Data API v3 and YouTube Analytics API v2,
// called with the signed-in user's own OAuth access token. Nothing here
// persists data anywhere - every call is made live, on demand, for the
// current request only. Ported from the "analyze" logic in the original
// Python CLI tool (youtube_seo_tool.py), same metrics and thresholds.

const SHORT_MAX_SECONDS = 180; // YouTube's current Shorts length ceiling

export class YouTubeApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function callApi<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new YouTubeApiError(
      `${res.status} calling ${url.split("?")[0]}: ${body.slice(0, 300)}`,
      res.status
    );
  }
  return res.json() as Promise<T>;
}

export interface ChannelStats {
  id: string;
  title: string;
  thumbnailUrl: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
  uploadsPlaylistId: string;
}

export async function getChannelStats(
  accessToken: string
): Promise<ChannelStats> {
  const data = await callApi<{
    items: Array<{
      id: string;
      snippet: { title: string; thumbnails: { default: { url: string } } };
      statistics: {
        subscriberCount: string;
        viewCount: string;
        videoCount: string;
      };
      contentDetails: { relatedPlaylists: { uploads: string } };
    }>;
  }>(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    accessToken
  );

  const item = data.items?.[0];
  if (!item) throw new Error("No YouTube channel found for this account.");

  return {
    id: item.id,
    title: item.snippet.title,
    thumbnailUrl: item.snippet.thumbnails.default.url,
    subscriberCount: Number(item.statistics.subscriberCount),
    viewCount: Number(item.statistics.viewCount),
    videoCount: Number(item.statistics.videoCount),
    uploadsPlaylistId: item.contentDetails.relatedPlaylists.uploads,
  };
}

async function queryAnalytics(
  accessToken: string,
  params: Record<string, string>
) {
  const qs = new URLSearchParams({ ids: "channel==MINE", ...params });
  return callApi<{
    columnHeaders: Array<{ name: string }>;
    rows?: Array<Array<string | number>>;
  }>(`https://youtubeanalytics.googleapis.com/v2/reports?${qs}`, accessToken);
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface MonetizationProgress {
  subscriberCount: number;
  subscriberGoal: number;
  watchHoursTrailing12Months: number;
  watchHoursGoal: number;
  shortsViewsTrailing90Days: number;
  shortsViewsGoal: number;
  eligibleViaWatchHours: boolean;
  eligibleViaShorts: boolean;
}

export async function getMonetizationProgress(
  accessToken: string,
  subscriberCount: number
): Promise<MonetizationProgress> {
  const today = new Date();
  const yearAgo = new Date(today);
  yearAgo.setDate(yearAgo.getDate() - 365);
  const ninetyDaysAgo = new Date(today);
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

  const [watchHoursResp, shortsResp] = await Promise.all([
    queryAnalytics(accessToken, {
      startDate: isoDate(yearAgo),
      endDate: isoDate(today),
      metrics: "estimatedMinutesWatched",
    }),
    queryAnalytics(accessToken, {
      startDate: isoDate(ninetyDaysAgo),
      endDate: isoDate(today),
      metrics: "views",
      dimensions: "creatorContentType",
    }),
  ]);

  const minutesWatched = Number(watchHoursResp.rows?.[0]?.[0] ?? 0);
  const watchHours = minutesWatched / 60;

  const shortsRow = shortsResp.rows?.find((r) => r[0] === "shorts");
  const shortsViews = Number(shortsRow?.[1] ?? 0);

  const watchHoursGoal = 4000;
  const subscriberGoal = 1000;
  const shortsViewsGoal = 10_000_000;

  return {
    subscriberCount,
    subscriberGoal,
    watchHoursTrailing12Months: watchHours,
    watchHoursGoal,
    shortsViewsTrailing90Days: shortsViews,
    shortsViewsGoal,
    eligibleViaWatchHours:
      subscriberCount >= subscriberGoal && watchHours >= watchHoursGoal,
    eligibleViaShorts:
      subscriberCount >= subscriberGoal && shortsViews >= shortsViewsGoal,
  };
}

export interface SleeperHitCandidate {
  videoId: string;
  title: string;
  views: number;
  averageViewPercentage: number;
  estimatedMinutesWatched: number;
  isShort: boolean;
  durationSeconds: number | null;
}

function parseIsoDurationSeconds(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const [, h, min, s] = m;
  return (Number(h) || 0) * 3600 + (Number(min) || 0) * 60 + (Number(s) || 0);
}

export async function getSleeperHitCandidates(
  accessToken: string,
  minViews = 200
): Promise<{ longform: SleeperHitCandidate[]; shorts: SleeperHitCandidate[] }> {
  const core = await queryAnalytics(accessToken, {
    startDate: "2005-01-01",
    endDate: isoDate(new Date()),
    metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage",
    dimensions: "video",
    sort: "-views",
    maxResults: "200",
  });

  const headers = core.columnHeaders.map((c) => c.name);
  const rows = core.rows ?? [];
  const videoIdIdx = headers.indexOf("video");
  const viewsIdx = headers.indexOf("views");
  const minutesIdx = headers.indexOf("estimatedMinutesWatched");
  const pctIdx = headers.indexOf("averageViewPercentage");

  const videoIds = rows.map((r) => String(r[videoIdIdx]));

  // Fetch durations/titles for all candidate videos, 50 at a time (API cap).
  const detailsById = new Map<string, { title: string; durationSeconds: number | null }>();
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    if (batch.length === 0) continue;
    const resp = await callApi<{
      items: Array<{
        id: string;
        snippet: { title: string };
        contentDetails: { duration: string };
      }>;
    }>(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${batch.join(",")}`,
      accessToken
    );
    for (const item of resp.items ?? []) {
      detailsById.set(item.id, {
        title: item.snippet.title,
        durationSeconds: parseIsoDurationSeconds(item.contentDetails.duration),
      });
    }
  }

  const candidates: SleeperHitCandidate[] = rows
    .map((r) => {
      const videoId = String(r[videoIdIdx]);
      const details = detailsById.get(videoId);
      const durationSeconds = details?.durationSeconds ?? null;
      return {
        videoId,
        title: details?.title ?? videoId,
        views: Number(r[viewsIdx]),
        estimatedMinutesWatched: Number(r[minutesIdx]),
        averageViewPercentage: Number(r[pctIdx]),
        isShort: durationSeconds !== null && durationSeconds <= SHORT_MAX_SECONDS,
        durationSeconds,
      };
    })
    .filter((c) => c.views >= minViews);

  const byRetentionDesc = (a: SleeperHitCandidate, b: SleeperHitCandidate) =>
    b.averageViewPercentage - a.averageViewPercentage;

  return {
    longform: candidates.filter((c) => !c.isShort).sort(byRetentionDesc),
    shorts: candidates.filter((c) => c.isShort).sort(byRetentionDesc),
  };
}
