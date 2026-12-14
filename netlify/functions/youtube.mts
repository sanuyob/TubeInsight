import type { Context, Config } from "@netlify/functions";
import { Innertube } from "youtubei.js";

const json = (data: unknown, status = 200) => Response.json(data, { status });

let clientPromise: ReturnType<typeof Innertube.create> | undefined;
function getClient() {
  clientPromise ??= Innertube.create({
    generate_session_locally: true,
    lang: "en",
    location: "US",
  });
  return clientPromise;
}

function text(value: any): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value?.text === "string") return value.text;
  if (typeof value?.simpleText === "string") return value.simpleText;
  if (typeof value?.toString === "function" && value.toString !== Object.prototype.toString) {
    return value.toString();
  }
  return "";
}

function thumbnail(value: any): string {
  const candidates = Array.isArray(value) ? value : value ? [value] : [];
  const sorted = [...candidates].sort((a, b) => (Number(b?.width || 0) * Number(b?.height || 0)) - (Number(a?.width || 0) * Number(a?.height || 0)));
  return sorted.find((item) => typeof item?.url === "string")?.url || "";
}

function nodeId(node: any, kind: "video" | "channel" | "playlist"): string {
  const payload = node?.endpoint?.payload || node?.navigation_endpoint?.payload || node?.navigationEndpoint?.payload || {};
  if (kind === "video") return String(node?.id || node?.video_id || node?.content_id || payload.videoId || "");
  if (kind === "channel") return String(node?.id || node?.channel_id || node?.author?.id || payload.browseId || "");
  return String(node?.id || node?.playlist_id || payload.browseId || "");
}

function mapNode(node: any, kind: "video" | "channel" | "playlist") {
  const author = text(node?.author?.name || node?.author || node?.channel?.name || node?.owner?.name);
  const title = text(node?.title || node?.name || node?.metadata?.title) || (kind === "channel" ? author : "Untitled");
  const thumbs = node?.thumbnails || node?.thumbnail || node?.author?.thumbnails || node?.avatar;
  return {
    id: nodeId(node, kind),
    kind,
    title,
    description: text(node?.description || node?.short_description),
    thumbnail: thumbnail(thumbs),
    channelTitle: kind === "channel" ? title : author,
    publishedAt: text(node?.published || node?.published_time || node?.published_date),
  };
}

function cleanText(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}

async function search(query: string, kind: string) {
  const client = await getClient();
  const type = ["video", "channel", "playlist"].includes(kind) ? kind : "video";
  const result = await client.search(query, { type: type as any });
  const items = (result.results || [])
    .map((node: any) => mapNode(node, type as "video" | "channel" | "playlist"))
    .filter((item: any) => item.id && item.title)
    .slice(0, 20);
  return { items };
}

async function video(id: string) {
  try {
    const client = await getClient();
    const info = await client.getBasicInfo(id);
    const basic = info.basic_info || {};
    return {
      video: {
        id,
        title: text(basic.title) || "YouTube video",
        description: text(basic.short_description),
        thumbnail: thumbnail(basic.thumbnail),
        channelTitle: text(basic.author || basic.channel?.name),
        publishedAt: text(basic.publish_date || basic.upload_date),
        views: Number.isFinite(Number(basic.view_count)) ? Number(basic.view_count) : null,
        likes: Number.isFinite(Number(basic.like_count)) ? Number(basic.like_count) : null,
        comments: Number.isFinite(Number(basic.comment_count)) ? Number(basic.comment_count) : null,
        duration: basic.duration ? String(basic.duration) : "",
      },
    };
  } catch (error) {
    // oEmbed is a no-key fallback for public title, creator and thumbnail only.
    const embed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`);
    if (!embed.ok) throw error;
    const item = await embed.json();
    return {
      video: {
        id,
        title: item.title || "YouTube video",
        description: "",
        thumbnail: item.thumbnail_url || "",
        channelTitle: item.author_name || "",
        publishedAt: "",
        views: null,
        likes: null,
        comments: null,
        duration: "",
      },
    };
  }
}

async function comments(id: string) {
  const client = await getClient();
  let page = await client.getComments(id, "TOP_COMMENTS");
  const rows: Array<{ id: string; author: string; text: string; likes: number; publishedAt: string }> = [];
  for (let batch = 0; batch < 3; batch++) {
    for (const thread of page.contents || []) {
      const item = thread.comment;
      if (!item) continue;
      rows.push({
        id: item.comment_id || `${id}-comment-${rows.length}`,
        author: text(item.author?.name) || "YouTube user",
        text: cleanText(text(item.content)),
        likes: Number.parseInt(String(item.like_count || "0").replace(/[^0-9]/g, ""), 10) || 0,
        publishedAt: "",
      });
    }
    if (!page.has_continuation || rows.length >= 150) break;
    page = await page.getContinuation();
  }
  return { comments: rows, total: rows.length };
}

async function channel(id: string) {
  const client = await getClient();
  const profile = await client.getChannel(id);
  const feed = await profile.getVideos();
  const title = text(profile.metadata?.title || profile.header?.title || profile.header?.author?.name) || "Channel";
  const items = (feed.videos || [])
    .map((node: any) => mapNode(node, "video"))
    .filter((item: any) => item.id && item.title)
    .slice(0, 20);
  return { channelTitle: title, items };
}

async function playlist(id: string) {
  const client = await getClient();
  const result = await client.getPlaylist(id);
  const items = (result.videos || [])
    .map((node: any) => mapNode(node, "video"))
    .filter((item: any) => item.id && item.title)
    .slice(0, 25);
  return { title: text(result.info?.title) || "Playlist", items };
}

async function transcript(id: string) {
  const watch = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en`, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; TubeInsight/1.0)",
      "Accept-Language": "en-US,en;q=0.9",
    },
  });
  if (!watch.ok) throw new Error("YouTube blocked transcript metadata from this server. This can happen on cloud-hosting IPs.");
  const html = await watch.text();
  const match = html.match(/"captionTracks":(\[.*?\]),"audioTracks"/s);
  if (!match) throw new Error("No public caption track was found, or YouTube blocked transcript access.");
  let tracks: any[];
  try {
    tracks = JSON.parse(match[1].replace(/\\u0026/g, "&"));
  } catch {
    throw new Error("Could not read YouTube caption metadata for this video.");
  }
  const track = tracks.find((item: any) => item.languageCode === "en") || tracks[0];
  if (!track?.baseUrl) throw new Error("This video does not expose a usable caption track.");
  const captionUrl = new URL(track.baseUrl);
  captionUrl.searchParams.set("fmt", "json3");
  const captions = await fetch(captionUrl.toString(), { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!captions.ok) throw new Error("YouTube captions could not be retrieved. The video may require access or captions may be unavailable.");
  const data = await captions.json();
  const lines = (data.events || []).flatMap((event: any) => {
    const value = (event.segs || []).map((segment: any) => segment.utf8 || "").join("").trim();
    return value ? [{ start: Number(event.tStartMs || 0) / 1000, text: cleanText(value) }] : [];
  });
  if (!lines.length) throw new Error("The caption track was empty.");
  return { lines, language: track.languageCode || "unknown", source: "YouTube caption track" };
}

export default async (req: Request, _context: Context) => {
  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const id = url.searchParams.get("id") || "";
  const query = (url.searchParams.get("q") || "").trim();
  try {
    if (action === "search") {
      if (!query) return json({ error: "Enter a search query." }, 400);
      return json(await search(query, url.searchParams.get("type") || "video"));
    }
    if (action === "video" || action === "comments" || action === "transcript") {
      if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return json({ error: "A valid 11-character YouTube video ID is required." }, 400);
      if (action === "video") return json(await video(id));
      if (action === "comments") return json(await comments(id));
      return json(await transcript(id));
    }
    if (action === "channel" || action === "playlist") {
      if (!id || id.length > 120) return json({ error: "A valid channel or playlist ID is required." }, 400);
      if (action === "channel") return json(await channel(id));
      return json(await playlist(id));
    }
    return json({ error: "Unknown YouTube action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "YouTube request failed.";
    return json({ error: message }, 502);
  }
};

export const config: Config = {
  rateLimit: { action: "rate_limit", aggregateBy: "ip", windowSize: 60, windowLimit: 30 },
};
