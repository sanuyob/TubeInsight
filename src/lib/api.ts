export type SearchItem = {
  id: string; kind: "video" | "channel" | "playlist"; title: string;
  description: string; thumbnail: string; channelTitle?: string; publishedAt?: string;
};
export type VideoInfo = {
  id: string; title: string; description: string; thumbnail: string; channelTitle: string;
  publishedAt: string; views: number | null; likes: number | null; comments: number | null; duration?: string;
};
export type TranscriptLine = { start: number; text: string };
export type CommentItem = { id: string; author: string; text: string; likes: number; publishedAt: string };
export type Theme = { name: string; count: number; examples?: string[] };
export type Analysis = { summary: string; keyPoints: string[]; themes: Theme[]; sentiment: { positive: number; neutral: number; negative: number }; audienceQuestions: string[] };

type ApiResponse<T> = T & { error?: string; hint?: string };
async function request<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
  const response = await fetch(path, init);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload as ApiResponse<T>;
}
export const api = {
  search: (q: string, type: string) => request<{ items: SearchItem[]; nextPageToken?: string }>(`/api/youtube?action=search&q=${encodeURIComponent(q)}&type=${type}`),
  video: (id: string) => request<{ video: VideoInfo }>(`/api/youtube?action=video&id=${encodeURIComponent(id)}`),
  transcript: (id: string) => request<{ lines: TranscriptLine[]; language?: string; source: string }>(`/api/youtube?action=transcript&id=${encodeURIComponent(id)}`),
  comments: (id: string) => request<{ comments: CommentItem[]; total: number }>(`/api/youtube?action=comments&id=${encodeURIComponent(id)}`),
  channel: (id: string) => request<{ items: SearchItem[]; channelTitle: string }>(`/api/youtube?action=channel&id=${encodeURIComponent(id)}`),
  playlist: (id: string) => request<{ items: SearchItem[]; title: string }>(`/api/youtube?action=playlist&id=${encodeURIComponent(id)}`),
  analyze: (payload: unknown) => request<Analysis>("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
};
export function parseYouTubeId(value: string): string | null {
  const raw = value.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (url.hostname.endsWith("youtu.be")) return url.pathname.split("/").filter(Boolean)[0] || null;
    if (url.searchParams.get("v")) return url.searchParams.get("v");
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex(part => ["shorts", "embed", "live"].includes(part));
    if (marker >= 0) return parts[marker + 1] || null;
  } catch { return null; }
  return null;
}
export function parseYouTubePlaylistId(value: string): string | null {
  const raw = value.trim();
  if (/^(PL|UU|LL|FL|RD|OLAK5uy_)[a-zA-Z0-9_-]+$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    if (!(url.hostname === "youtube.com" || url.hostname.endsWith(".youtube.com") || url.hostname === "youtu.be")) return null;
    return url.searchParams.get("list");
  } catch {
    return null;
  }
}
export function formatNumber(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return Intl.NumberFormat("en", { notation: value >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);
}
export function formatDate(value: string): string {
  if (!value) return "Date unavailable";
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}