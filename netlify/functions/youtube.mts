import type { Context } from "@netlify/functions";

const API = "https://www.googleapis.com/youtube/v3";
const json = (data: unknown, status = 200) => Response.json(data, { status });
const key = () => Netlify.env.get("YOUTUBE_API_KEY");
async function yt(path: string, params: Record<string, string>) {
  const url = new URL(`${API}/${path}`);
  Object.entries({ ...params, key: key() || "" }).forEach(([k, v]) => url.searchParams.set(k, v));
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message || "YouTube Data API request failed.");
  return body;
}
function requireKey() {
  if (!key()) throw new Error("YOUTUBE_API_KEY is not configured. Add a YouTube Data API v3 key in Netlify environment variables to enable search, video statistics and official comment retrieval.");
}
function cleanText(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
async function search(q: string, type: string) {
  requireKey();
  const data = await yt("search", { part: "snippet", q, type, maxResults: "15", order: "relevance" });
  return { items: (data.items || []).map((item: any) => {
    const id = item.id?.videoId || item.id?.channelId || item.id?.playlistId;
    return { id, kind: item.id?.videoId ? "video" : item.id?.channelId ? "channel" : "playlist", title: item.snippet?.title || "Untitled", description: item.snippet?.description || "", thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || "", channelTitle: item.snippet?.channelTitle || "", publishedAt: item.snippet?.publishedAt || "" };
  }), nextPageToken: data.nextPageToken };
}
async function video(id: string) {
  if (!key()) {
    const embed = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`);
    if (!embed.ok) throw new Error("Video metadata could not be loaded. Add YOUTUBE_API_KEY in Netlify to access full YouTube video details.");
    const item = await embed.json();
    return { video: { id, title: item.title || "YouTube video", description: "", thumbnail: item.thumbnail_url || "", channelTitle: item.author_name || "", publishedAt: "", views: 0, likes: 0, comments: 0, duration: "" } };
  }
  const data = await yt("videos", { part: "snippet,statistics,contentDetails", id });
  const item = data.items?.[0];
  if (!item) throw new Error("YouTube video not found, unavailable or not accessible.");
  return { video: { id, title: item.snippet.title, description: item.snippet.description || "", thumbnail: item.snippet.thumbnails?.maxres?.url || item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || "", channelTitle: item.snippet.channelTitle || "", publishedAt: item.snippet.publishedAt || "", views: Number(item.statistics?.viewCount || 0), likes: Number(item.statistics?.likeCount || 0), comments: Number(item.statistics?.commentCount || 0), duration: item.contentDetails?.duration || "" } };
}
async function comments(id: string) {
  requireKey();
  const comments: Array<{ id: string; author: string; text: string; likes: number; publishedAt: string }> = [];
  let pageToken = "";
  for (let page = 0; page < 4; page++) {
    const params: Record<string, string> = { part: "snippet", videoId: id, maxResults: "100", order: "relevance", textFormat: "plainText" };
    if (pageToken) params.pageToken = pageToken;
    const data = await yt("commentThreads", params);
    for (const item of data.items || []) {
      const snippet = item.snippet?.topLevelComment?.snippet;
      if (!snippet) continue;
      comments.push({ id: item.id, author: snippet.authorDisplayName || "YouTube user", text: snippet.textDisplay || "", likes: Number(snippet.likeCount || 0), publishedAt: snippet.publishedAt || "" });
    }
    pageToken = data.nextPageToken || "";
    if (!pageToken) break;
  }
  return { comments, total: comments.length };
}
async function channel(id: string) {
  requireKey();
  const details = await yt("channels", { part: "snippet", id });
  const title = details.items?.[0]?.snippet?.title || "Channel";
  const data = await yt("search", { part: "snippet", channelId: id, type: "video", maxResults: "15", order: "date" });
  return { channelTitle: title, items: (data.items || []).map((item: any) => ({ id: item.id.videoId, kind: "video", title: item.snippet.title, description: item.snippet.description || "", thumbnail: item.snippet.thumbnails?.high?.url || "", channelTitle: title, publishedAt: item.snippet.publishedAt || "" })) };
}
async function playlist(id: string) {
  requireKey();
  const details = await yt("playlists", { part: "snippet", id });
  const title = details.items?.[0]?.snippet?.title || "Playlist";
  const data = await yt("playlistItems", { part: "snippet", playlistId: id, maxResults: "25" });
  return { title, items: (data.items || []).map((item: any) => ({ id: item.snippet?.resourceId?.videoId, kind: "video", title: item.snippet?.title || "Video", description: item.snippet?.description || "", thumbnail: item.snippet?.thumbnails?.high?.url || "", channelTitle: item.snippet?.videoOwnerChannelTitle || "", publishedAt: item.snippet?.publishedAt || "" })) };
}
async function transcript(id: string) {
  const watch = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; TubeInsight/1.0)", "Accept-Language": "en-US,en;q=0.9" } });
  if (!watch.ok) throw new Error("YouTube did not allow transcript metadata to be fetched from this server. Try again later or use a different video.");
  const html = await watch.text();
  const match = html.match(/"captionTracks":(\[.*?\]),"audioTracks"/s);
  if (!match) throw new Error("No public captions were found for this video, or YouTube blocked transcript access.");
  let tracks: any[];
  try { tracks = JSON.parse(match[1].replace(/\\u0026/g, "&")); } catch { throw new Error("Could not read YouTube caption metadata for this video."); }
  const track = tracks.find((item: any) => item.languageCode === "en") || tracks[0];
  if (!track?.baseUrl) throw new Error("This video does not expose a usable caption track.");
  const captionUrl = new URL(track.baseUrl);
  captionUrl.searchParams.set("fmt", "json3");
  const captions = await fetch(captionUrl.toString(), { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!captions.ok) throw new Error("YouTube captions could not be retrieved. The video may require access or the captions may be unavailable.");
  const data = await captions.json();
  const lines = (data.events || []).flatMap((event: any) => {
    const text = (event.segs || []).map((segment: any) => segment.utf8 || "").join("").trim();
    return text ? [{ start: Number(event.tStartMs || 0) / 1000, text: cleanText(text) }] : [];
  });
  if (!lines.length) throw new Error("The caption track was empty.");
  return { lines, language: track.languageCode || "unknown", source: "YouTube caption track" };
}

export default async (req: Request, _context: Context) => {
  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const id = url.searchParams.get("id") || "";
  const q = (url.searchParams.get("q") || "").trim();
  try {
    if (action === "search") {
      if (!q) return json({ error: "Enter a search query." }, 400);
      const type = ["video", "channel", "playlist"].includes(url.searchParams.get("type") || "") ? url.searchParams.get("type")! : "video";
      return json(await search(q, type));
    }
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id) && ["video", "comments", "transcript"].includes(action || "")) return json({ error: "A valid 11-character YouTube video ID is required." }, 400);
    if (action === "video") return json(await video(id));
    if (action === "comments") return json(await comments(id));
    if (action === "transcript") return json(await transcript(id));
    if (action === "channel") return json(await channel(id));
    if (action === "playlist") return json(await playlist(id));
    return json({ error: "Unknown YouTube action." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "YouTube request failed." }, 502);
  }
};