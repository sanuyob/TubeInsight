import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity, ArrowDownToLine, ArrowLeftRight, ArrowRight, AudioLines, BarChart3,
  Bookmark, CheckCircle2, ChevronDown, Clock3, FileText, Film, Gauge,
  HelpCircle, Layers3, LoaderCircle, Menu, MessageCircle, Play, Plus,
  Search, Send, Settings2, Share2, Sparkles, ThumbsUp, Users, Video,
  X, Youtube, Zap,
} from "lucide-react";
import { api, formatDate, formatNumber, parseYouTubeId, parseYouTubePlaylistId, type Analysis, type CommentItem, type SearchItem, type TranscriptLine, type VideoInfo } from "./lib/api";

type View = "overview" | "research" | "transcripts" | "comments" | "compare" | "audience" | "settings";
const nav: Array<{ id: View; label: string; icon: typeof Activity; group: string }> = [
  { id: "overview", label: "Overview", icon: Gauge, group: "Workspace" },
  { id: "research", label: "YouTube search", icon: Search, group: "Workspace" },
  { id: "transcripts", label: "Transcripts", icon: FileText, group: "Research tools" },
  { id: "comments", label: "Comments", icon: MessageCircle, group: "Research tools" },
  { id: "compare", label: "Compare videos", icon: ArrowLeftRight, group: "Research tools" },
  { id: "audience", label: "Audience insights", icon: Users, group: "Insights" },
  { id: "settings", label: "Setup & settings", icon: Settings2, group: "Workspace" },
];

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-white/[0.03] text-slate-300 transition hover:border-lime-300/30 hover:bg-white/[0.07] hover:text-white">{children}</button>;
}
function EmptyState({ icon: Icon, title, detail, action }: { icon: typeof Film; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-white/[0.015] px-6 text-center">
    <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-lime-300/20 bg-lime-300/[0.07] text-lime-300"><Icon size={23}/></div>
    <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
    <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">{detail}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>;
}
function SectionHeading({ eyebrow, title, detail, action }: { eyebrow: string; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
    <div><p className="mb-2 text-[10px] font-bold uppercase tracking-[0.23em] text-lime-300">{eyebrow}</p><h1 className="font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">{detail}</p></div>
    {action}
  </div>;
}
function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map(row => row.map(value => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}
function shortTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds)); const m = Math.floor(total / 60); const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
export default function App() {
  const [view, setView] = useState<View>("overview");
  const [query, setQuery] = useState("");
  const [searchType, setSearchType] = useState("video");
  const [items, setItems] = useState<SearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [video, setVideo] = useState<VideoInfo | null>(null);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [transcriptLanguage, setTranscriptLanguage] = useState("");
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [transcriptError, setTranscriptError] = useState("");
  const [commentsError, setCommentsError] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [compareItems, setCompareItems] = useState<SearchItem[]>([]);
  const [compareResult, setCompareResult] = useState<Analysis | null>(null);
  const [history, setHistory] = useState<VideoInfo[]>([]);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem("tubeinsight-history") || "[]")); } catch { setHistory([]); }
  }, []);
  useEffect(() => { localStorage.setItem("tubeinsight-history", JSON.stringify(history.slice(0, 8))); }, [history]);

  const commentThemes = useMemo(() => {
    const map = new Map<string, number>();
    const rules: Array<[string, RegExp]> = [
      ["Tutorial requests", /how do i|how to|tutorial|step by step|teach me|guide/i],
      ["More examples", /example|show us|demonstrat|case study|sample/i],
      ["Questions", /why |what is|how does|can you explain|is it possible/i],
      ["Appreciation", /thank you|thanks|love this|helpful|great video|amazing/i],
      ["Disagreement", /wrong|disagree|not true|misleading|correction/i],
      ["Requests for part 2", /part 2|next video|continue|more videos|follow up/i],
    ];
    comments.forEach(comment => rules.forEach(([name, pattern]) => { if (pattern.test(comment.text)) map.set(name, (map.get(name) || 0) + 1); }));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [comments]);

  function changeView(next: View) { setView(next); setMobileMenu(false); setError(""); }
  async function runSearch(searchValue = query) {
    if (!searchValue.trim()) { setError("Enter a topic, channel name or video title to search YouTube."); return; }
    setSearching(true); setError(""); setItems([]); changeView("research");
    try {
      const result = await api.search(searchValue.trim(), searchType);
      setItems(result.items || []);
      if (!result.items?.length) setError("No results returned. Try a different search phrase.");
    } catch (err) { setError(err instanceof Error ? err.message : "YouTube search failed."); }
    finally { setSearching(false); }
  }
  async function openVideo(id: string, selected?: SearchItem) {
    setBusy("Loading video research"); setError(""); setTranscriptError(""); setCommentsError(""); setAnalysisError("");
    setTranscript([]); setComments([]); setAnalysis(null); setVideo(null); setView("overview");
    const fallback: VideoInfo | null = selected ? { id, title: selected.title, description: selected.description, thumbnail: selected.thumbnail, channelTitle: selected.channelTitle || "", publishedAt: selected.publishedAt || "", views: 0, likes: 0, comments: 0 } : null;
    if (fallback) setVideo(fallback);
    try {
      const [videoResult, transcriptResult, commentResult] = await Promise.allSettled([api.video(id), api.transcript(id), api.comments(id)]);
      let currentVideo = fallback;
      if (videoResult.status === "fulfilled") { currentVideo = videoResult.value.video; setVideo(currentVideo); }
      else if (!fallback) setError(videoResult.reason instanceof Error ? videoResult.reason.message : "Could not load video details.");
      if (transcriptResult.status === "fulfilled") { setTranscript(transcriptResult.value.lines || []); setTranscriptLanguage(transcriptResult.value.language || ""); }
      else setTranscriptError(transcriptResult.reason instanceof Error ? transcriptResult.reason.message : "Transcript unavailable.");
      if (commentResult.status === "fulfilled") setComments(commentResult.value.comments || []);
      else setCommentsError(commentResult.reason instanceof Error ? commentResult.reason.message : "Comments unavailable.");
      if (currentVideo) {
        setHistory(previous => [currentVideo!, ...previous.filter(item => item.id !== id)].slice(0, 8));
        if (transcriptResult.status === "fulfilled" || commentResult.status === "fulfilled") {
          try {
            setAnalysis(await api.analyze({ kind: "video", video: currentVideo, transcript: transcriptResult.status === "fulfilled" ? transcriptResult.value.lines : [], comments: commentResult.status === "fulfilled" ? commentResult.value.comments : [] }));
          } catch (err) { setAnalysisError(err instanceof Error ? err.message : "AI analysis is not configured."); }
        }
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to process this video."); }
    finally { setBusy(""); }
  }
  async function submitInput() {
    const id = parseYouTubeId(query);
    if (id) { await openVideo(id); return; }
    const playlistId = parseYouTubePlaylistId(query);
    if (playlistId) {
      setBusy("Loading playlist");
      setError("");
      try {
        const result = await api.playlist(playlistId);
        setItems(result.items || []);
        setQuery(result.title || query);
        setSearchType("video");
        setView("research");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load this playlist.");
      } finally {
        setBusy("");
      }
      return;
    }
    await runSearch();
  }
  async function openItem(item: SearchItem) {
    if (item.kind === "video") { await openVideo(item.id, item); return; }
    setBusy(item.kind === "channel" ? "Loading channel videos" : "Loading playlist");
    setError("");
    try {
      const result = item.kind === "channel" ? await api.channel(item.id) : await api.playlist(item.id);
      setItems(result.items || []); setQuery(item.title); setView("research");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load this collection."); }
    finally { setBusy(""); }
  }
  async function runCompare() {
    if (compareItems.length < 2) return;
    setBusy("Comparing videos"); setAnalysisError(""); setCompareResult(null);
    try {
      const enriched = await Promise.all(compareItems.map(async item => {
        const [videoResult, transcriptResult] = await Promise.allSettled([api.video(item.id), api.transcript(item.id)]);
        return { title: videoResult.status === "fulfilled" ? videoResult.value.video.title : item.title, channelTitle: videoResult.status === "fulfilled" ? videoResult.value.video.channelTitle : item.channelTitle, summary: item.description, transcript: transcriptResult.status === "fulfilled" ? transcriptResult.value.lines.map(line => line.text).join(" ").slice(0, 9000) : "" };
      }));
      setCompareResult(await api.analyze({ kind: "compare", comparison: enriched }));
    } catch (err) { setAnalysisError(err instanceof Error ? err.message : "Comparison failed."); }
    finally { setBusy(""); }
  }
  const activeTitle = nav.find(item => item.id === view)?.label || "Overview";

  const Sidebar = <aside className={`fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col border-r border-line bg-[#0c1017] transition-transform lg:static lg:translate-x-0 ${mobileMenu ? "translate-x-0" : "-translate-x-full"}`}>
    <div className="flex h-[76px] items-center justify-between border-b border-line px-5">
      <button onClick={() => changeView("overview")} className="flex items-center gap-3 text-left">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-lime-300 text-[#11160a] shadow-glow"><AudioLines size={22}/></div>
        <div><div className="font-display text-lg font-bold tracking-tight text-white">tube<span className="text-lime-300">insight</span></div><div className="text-[9px] font-bold uppercase tracking-[0.22em] text-slate-500">Audience intelligence</div></div>
      </button>
      <button onClick={() => setMobileMenu(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/5 lg:hidden"><X size={18}/></button>
    </div>
    <div className="px-3 py-5">
      {["Workspace", "Research tools", "Insights"].map(group => <div key={group} className="mb-5">
        <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600">{group}</p>
        <div className="space-y-1">{nav.filter(item => item.group === group).map(item => {
          const Icon = item.icon; const selected = view === item.id;
          return <button key={item.id} onClick={() => changeView(item.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition ${selected ? "bg-lime-300/[0.10] text-lime-200 ring-1 ring-inset ring-lime-300/15" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100"}`}>
            <Icon size={17} strokeWidth={selected ? 2.4 : 1.8}/>{item.label}{item.id === "compare" && compareItems.length > 0 && <span className="ml-auto rounded-full bg-lime-300/15 px-2 py-0.5 text-[10px] text-lime-200">{compareItems.length}</span>}
          </button>;
        })}</div>
      </div>)}
    </div>
    <div className="mt-auto p-3">
      <div className="rounded-2xl border border-lime-300/15 bg-gradient-to-br from-lime-300/[0.10] to-transparent p-4">
        <div className="mb-2 flex items-center gap-2 text-lime-200"><Sparkles size={15}/><span className="text-xs font-semibold">Research smarter</span></div>
        <p className="text-[11px] leading-5 text-slate-400">Bring videos and audience conversations into one clear research workspace.</p>
        <button onClick={() => changeView("settings")} className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-lime-200 hover:text-lime-100">Configure integrations <ArrowRight size={13}/></button>
      </div>
      <div className="mt-4 flex items-center gap-2 px-2 text-[10px] text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-lime-300"/>Private workspace · v1.0.0</div>
    </div>
  </aside>;

  return <div className="min-h-screen bg-ink text-slate-100">
    {mobileMenu && <button className="fixed inset-0 z-30 bg-black/65 lg:hidden" onClick={() => setMobileMenu(false)} aria-label="Close menu"/>}
    <div className="flex min-h-screen">
      {Sidebar}
      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-line bg-[#090b10]/90 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenu(true)} className="rounded-lg border border-line p-2 text-slate-300 lg:hidden"><Menu size={18}/></button>
            <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">Workspace / {activeTitle}</p><p className="mt-0.5 text-sm font-semibold text-white">{activeTitle}</p></div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowShare(!showShare)} className="hidden items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/5 sm:flex"><Share2 size={14}/> Share</button>
            <button onClick={() => changeView("settings")} className="flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-xs font-semibold text-slate-300 hover:bg-white/5"><Settings2 size={14}/><span className="hidden sm:inline">Settings</span></button>
            <div className="grid h-9 w-9 place-items-center rounded-xl border border-lime-300/20 bg-lime-300/10 text-xs font-bold text-lime-200">TI</div>
          </div>
        </header>
        {showShare && <div className="fixed right-4 top-[68px] z-30 w-[270px] rounded-2xl border border-line bg-panel p-4 shadow-2xl"><p className="text-sm font-semibold text-white">Share this workspace</p><p className="mt-1 text-xs leading-5 text-slate-400">Share a video link with your team. Team sharing and accounts are not enabled in this first release.</p><button onClick={() => { navigator.clipboard?.writeText(window.location.href); setShowShare(false); }} className="mt-3 w-full rounded-lg border border-line py-2 text-xs font-semibold text-slate-200">Copy page URL</button></div>}
        <div className="mx-auto max-w-[1480px] px-4 py-7 sm:px-7 sm:py-9">
          {busy && <div className="mb-5 flex items-center gap-3 rounded-xl border border-lime-300/20 bg-lime-300/[0.06] px-4 py-3 text-xs text-lime-100"><LoaderCircle className="animate-spin" size={16}/>{busy}…</div>}
          {error && <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200"><HelpCircle className="mt-0.5 shrink-0" size={17}/><div className="min-w-0 flex-1">{error}<button onClick={() => changeView("settings")} className="ml-2 font-semibold underline underline-offset-4">Setup guide</button></div><button onClick={() => setError("")} aria-label="Dismiss"><X size={15}/></button></div>}
          {view === "overview" && <>
            <section className="relative mb-7 overflow-hidden rounded-3xl border border-line bg-[#111722] p-6 sm:p-8">
              <div className="grid-glow pointer-events-none absolute inset-0 opacity-35"/>
              <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-lime-300/10 blur-[90px]"/>
              <div className="relative max-w-3xl">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-lime-300/20 bg-lime-300/[0.07] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-lime-200"><Sparkles size={13}/> Research starts here</div>
                <h1 className="max-w-2xl font-display text-3xl font-semibold leading-tight tracking-tight text-white sm:text-[42px]">Turn YouTube into <span className="text-lime-300">actionable insight.</span></h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">Search videos, understand what was said, examine audience feedback and uncover patterns worth acting on.</p>
                <div className="mt-7 flex max-w-2xl flex-col gap-2 rounded-2xl border border-white/10 bg-[#090d14]/80 p-2 sm:flex-row">
                  <div className="flex min-w-0 flex-1 items-center gap-3 px-3"><Youtube className="shrink-0 text-rose-400" size={19}/><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && submitInput()} placeholder="Paste a YouTube URL or search a topic..." className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-600"/></div>
                  <button onClick={submitInput} disabled={searching || !!busy} className="flex items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 py-3 text-xs font-bold text-[#111609] transition hover:bg-lime-200 disabled:opacity-50"><Search size={15}/> Analyse</button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-slate-500"><span className="inline-flex items-center gap-1"><CheckCircle2 size={12} className="text-lime-300"/> Video links</span><span>·</span><span>Topic search</span><span>·</span><span>Channels & playlists</span></div>
              </div>
            </section>
            {video && <section className="mb-7">
              <SectionHeading eyebrow="Current research" title="Video workspace" detail="Your most recently opened video and its available research data."/>
              <VideoPanel video={video} transcriptCount={transcript.length} commentCount={comments.length} onTranscript={() => changeView("transcripts")} onComments={() => changeView("comments")} onAudience={() => changeView("audience")}/>
            </section>}
            <div className="mb-5 flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-lime-300">Your workspace</p><h2 className="mt-2 font-display text-xl font-semibold text-white">Research activity</h2></div><span className="text-[11px] text-slate-500">Stored on this device</span></div>
            <div className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Metric icon={Video} label="Videos reviewed" value={String(history.length)} note="Recent local history"/>
              <Metric icon={FileText} label="Transcript lines" value={formatNumber(transcript.length)} note="Current video"/>
              <Metric icon={MessageCircle} label="Comments collected" value={formatNumber(comments.length)} note="Retrieved sample"/>
              <Metric icon={Activity} label="Audience themes" value={String(analysis?.themes?.length || commentThemes.length)} note="Current analysis"/>
            </div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
              <div className="glass rounded-2xl p-5">
                <div className="mb-4 flex items-center justify-between"><div><h3 className="font-display text-base font-semibold text-white">Recent research</h3><p className="mt-1 text-xs text-slate-500">Pick up where you left off</p></div><button onClick={() => changeView("research")} className="text-xs font-semibold text-lime-200 hover:text-lime-100">Find videos <ArrowRight className="ml-1 inline" size={13}/></button></div>
                {history.length ? <div className="space-y-2">{history.slice(0, 5).map(item => <button key={item.id} onClick={() => openVideo(item.id, { id: item.id, kind: "video", title: item.title, description: item.description, thumbnail: item.thumbnail, channelTitle: item.channelTitle, publishedAt: item.publishedAt })} className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/[0.04]"><img src={item.thumbnail} alt="" className="h-14 w-24 rounded-lg object-cover"/><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-200">{item.title}</p><p className="mt-1 truncate text-[11px] text-slate-500">{item.channelTitle}</p></div><ArrowRight size={15} className="shrink-0 text-slate-600"/></button>)}</div> : <div className="py-8 text-center text-xs text-slate-500">No videos analysed yet. Paste a YouTube URL above to begin.</div>}
              </div>
              <div className="glass rounded-2xl p-5">
                <div className="mb-4 flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-lg bg-lime-300/10 text-lime-200"><Zap size={16}/></div><h3 className="font-display text-base font-semibold text-white">A good place to start</h3></div>
                <div className="space-y-3">{[{title:"Find a niche",desc:"Search a topic and inspect videos gaining attention.",view:"research" as View,icon:Search},{title:"Understand the message",desc:"Open a video and work through its transcript.",view:"transcripts" as View,icon:FileText},{title:"Listen to the audience",desc:"Find repeated questions and feedback in comments.",view:"comments" as View,icon:MessageCircle}].map((item,index) => <button key={item.title} onClick={() => changeView(item.view)} className="flex w-full gap-3 rounded-xl border border-white/[0.05] p-3 text-left transition hover:border-lime-300/20 hover:bg-white/[0.03]"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-slate-300"><item.icon size={16}/></div><div className="min-w-0"><p className="text-xs font-semibold text-slate-200">{item.title}</p><p className="mt-1 text-[11px] leading-5 text-slate-500">{item.desc}</p></div><span className="ml-auto text-[10px] text-slate-600">0{index+1}</span></button>)}</div>
              </div>
            </div>
          </>}
          {view === "research" && <>
            <SectionHeading eyebrow="Discovery engine" title="Explore YouTube" detail="Search public videos, channels and playlists. Open a result to start a research workspace."/>
            <div className="glass mb-6 rounded-2xl p-3 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-line bg-[#090d14] px-3"><Search size={17} className="shrink-0 text-slate-500"/><input value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === "Enter" && runSearch()} placeholder="Search creators, subjects, tutorials..." className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-slate-600"/></div>
                <select value={searchType} onChange={e => setSearchType(e.target.value)} className="rounded-xl border border-line bg-[#090d14] px-3 py-3 text-xs text-slate-300 outline-none"><option value="video">Videos</option><option value="channel">Channels</option><option value="playlist">Playlists</option></select>
                <button onClick={() => runSearch()} disabled={searching} className="flex items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 py-3 text-xs font-bold text-[#111609] disabled:opacity-50">{searching ? <LoaderCircle size={15} className="animate-spin"/> : <Search size={15}/>} Search YouTube</button>
              </div>
            </div>
            {items.length > 0 ? <div className="mb-4 flex items-center justify-between"><p className="text-sm font-semibold text-slate-300">{items.length} results</p><p className="text-[10px] text-slate-500">Select a result to inspect it</p></div> : null}
            {searching ? <LoadingPanel label="Searching YouTube"/> : items.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(item => <ResultCard key={item.kind+item.id} item={item} onOpen={() => openItem(item)} onCompare={() => { setCompareItems(prev => prev.some(x => x.id === item.id) ? prev : [...prev, item].slice(0,4)); }}/>)}</div> : <EmptyState icon={Search} title="Your next research discovery starts here" detail="Search for a subject, creator or playlist. You can also paste a direct video URL in the overview." action={<button onClick={() => changeView("overview")} className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5">Back to overview</button>}/>}
          </>}
          {view === "transcripts" && <>
            <SectionHeading eyebrow="Video intelligence" title="Transcript explorer" detail="Read available captions with timestamps, search the transcript and export the text." action={video && transcript.length > 0 ? <button onClick={() => downloadCsv("tubeinsight-transcript.csv", [["Timestamp","Text"], ...transcript.map(line => [shortTime(line.start), line.text])])} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5"><ArrowDownToLine size={14}/> Export CSV</button> : undefined}/>
            {!video ? <EmptyState icon={FileText} title="No video selected" detail="Open a YouTube video first. TubeInsight will attempt to retrieve its available public captions." action={<button onClick={() => changeView("overview")} className="rounded-xl bg-lime-300 px-4 py-2 text-xs font-bold text-[#111609]">Find a video</button>}/> : <>
              <div className="glass mb-4 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"><img src={video.thumbnail} alt="" className="h-20 w-36 rounded-xl object-cover"/><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold text-white">{video.title}</p><p className="mt-1 text-xs text-slate-500">{video.channelTitle} · {transcriptLanguage ? `Caption language: ${transcriptLanguage}` : "Caption language not detected"}</p></div><a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" className="text-xs font-semibold text-lime-200">Open on YouTube ↗</a></div>
              {transcriptError && <Notice text={transcriptError}/>}
              {transcript.length ? <TranscriptPanel lines={transcript}/> : !transcriptError ? <LoadingPanel label="Fetching transcript"/> : null}
            </>}
          </>}
          {view === "comments" && <>
            <SectionHeading eyebrow="Audience voice" title="Comment explorer" detail="Inspect public comments, sort by engagement and download the retrieved sample." action={comments.length > 0 ? <button onClick={() => downloadCsv("tubeinsight-comments.csv", [["Author","Comment","Likes","Published"], ...comments.map(item => [item.author,item.text,String(item.likes),item.publishedAt])])} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5"><ArrowDownToLine size={14}/> Export CSV</button> : undefined}/>
            {!video ? <EmptyState icon={MessageCircle} title="No video selected" detail="Analyse a YouTube video to fetch its public comment sample and discover what viewers are saying." action={<button onClick={() => changeView("overview")} className="rounded-xl bg-lime-300 px-4 py-2 text-xs font-bold text-[#111609]">Find a video</button>}/> : <>
              <div className="glass mb-4 flex items-center gap-3 rounded-2xl p-4"><MessageCircle className="text-lime-200" size={20}/><div className="flex-1"><p className="text-sm font-semibold text-white">{video.title}</p><p className="mt-1 text-[11px] text-slate-500">{comments.length} comments retrieved in this sample</p></div></div>
              {commentsError && <Notice text={commentsError}/>}
              {comments.length ? <div className="grid gap-5 xl:grid-cols-[1fr_300px]"><div className="space-y-3">{comments.map(comment => <CommentCard key={comment.id} item={comment}/>)}</div><div className="glass h-fit rounded-2xl p-4"><h3 className="font-display text-sm font-semibold text-white">Quick comment patterns</h3><p className="mt-1 text-[11px] text-slate-500">Simple keyword scan of retrieved comments.</p>{commentThemes.length ? <div className="mt-4 space-y-3">{commentThemes.map(([name,count]) => <div key={name}><div className="mb-1 flex justify-between text-[11px]"><span className="text-slate-300">{name}</span><span className="text-slate-500">{count}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full bg-lime-300" style={{width:`${Math.min(100,count/comments.length*100)}%`}}/></div></div>)}</div> : <p className="mt-4 text-xs text-slate-500">No repeated keyword patterns detected yet.</p>}</div></div> : !commentsError ? <LoadingPanel label="Fetching public comments"/> : null}
            </>}
          </>}
          {view === "compare" && <>
            <SectionHeading eyebrow="Competitive research" title="Compare videos" detail="Add up to four YouTube videos from search results, then compare their content and positioning."/>
            <div className="glass mb-5 rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between"><h3 className="font-display text-base font-semibold text-white">Comparison list</h3><span className="text-xs text-slate-500">{compareItems.length}/4 selected</span></div>
              {compareItems.length ? <div className="grid gap-3 sm:grid-cols-2">{compareItems.map(item => <div key={item.id} className="flex items-center gap-3 rounded-xl border border-line bg-black/10 p-3"><img src={item.thumbnail} alt="" className="h-14 w-24 rounded-lg object-cover"/><div className="min-w-0 flex-1"><p className="line-clamp-2 text-xs font-semibold text-slate-200">{item.title}</p><p className="mt-1 truncate text-[10px] text-slate-500">{item.channelTitle}</p></div><IconButton label="Remove from comparison" onClick={() => setCompareItems(prev => prev.filter(x => x.id !== item.id))}><X size={15}/></IconButton></div>)}</div> : <p className="rounded-xl border border-dashed border-line py-8 text-center text-xs text-slate-500">No videos selected. Search YouTube and tap “Add to compare” on results.</p>}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><button onClick={() => changeView("research")} className="flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/5"><Plus size={14}/> Add videos from search</button><button onClick={runCompare} disabled={compareItems.length < 2 || !!busy} className="flex items-center gap-2 rounded-xl bg-lime-300 px-4 py-2.5 text-xs font-bold text-[#111609] disabled:cursor-not-allowed disabled:opacity-40"><Sparkles size={14}/> Compare with AI</button></div>
            </div>
            {analysisError && <Notice text={analysisError}/>}
            {compareResult && <AnalysisPanel analysis={compareResult}/>}
          </>}
          {view === "audience" && <>
            <SectionHeading eyebrow="Audience intelligence" title="Feedback & recurring themes" detail="Understand what viewers praise, question, request and repeatedly bring up in the comments."/>
            {!video ? <EmptyState icon={Users} title="Audience insights need a video" detail="Select a YouTube video to retrieve public comments and analyse recurring themes." action={<button onClick={() => changeView("overview")} className="rounded-xl bg-lime-300 px-4 py-2 text-xs font-bold text-[#111609]">Choose a video</button>}/> : <>
              <div className="glass mb-5 flex items-center gap-3 rounded-2xl p-4"><img src={video.thumbnail} alt="" className="h-16 w-28 rounded-xl object-cover"/><div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-semibold text-white">{video.title}</p><p className="mt-1 text-[11px] text-slate-500">{comments.length} retrieved comments · {analysis ? "AI analysis available" : "AI analysis not available"}</p></div></div>
              {analysisError && <Notice text={analysisError}/>}
              {analysis ? <AnalysisPanel analysis={analysis}/> : comments.length ? <div className="glass rounded-2xl p-5"><h3 className="font-display font-semibold text-white">Basic feedback patterns</h3><p className="mt-1 text-xs text-slate-500">Rule-based keyword matches—not AI sentiment or a representative audience survey.</p><div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{commentThemes.map(([name,count]) => <div key={name} className="rounded-xl border border-line p-4"><p className="text-xs text-slate-400">{name}</p><p className="mt-2 font-display text-2xl font-semibold text-white">{count}</p><p className="mt-1 text-[10px] text-slate-500">Matching comments</p></div>)}</div></div> : <LoadingPanel label="Loading audience feedback"/>}
            </>}
          </>}
          {view === "settings" && <>
            <SectionHeading eyebrow="Integrations & platform" title="Setup & settings" detail="TubeInsight uses open-source YouTube integrations and Netlify AI Gateway. No borrowed API keys are used."/>
            <div className="grid gap-4 lg:grid-cols-2">
              <IntegrationCard icon={Youtube} title="YouTube.js" tag="No API key" description="Open-source JavaScript client for YouTube search, public video metadata, channels, playlists and public comment threads." steps={["Search, channel and playlist requests run from Netlify Functions.","No Google API key is required by this integration.","YouTube's internal endpoints are unofficial and can change or block cloud-hosted requests.","The app displays an error when YouTube does not return real data."]} link="https://github.com/LuanRT/YouTube.js"/>
              <IntegrationCard icon={Sparkles} title="Netlify AI Gateway" tag="No separate OpenAI key" description="Uses Netlify's runtime-injected provider credentials through the official OpenAI SDK. AI usage consumes your team's Netlify credits." steps={["AI Gateway activates after the first successful production deploy.","AI Features must remain enabled for your Netlify team.","The analysis endpoint is rate-limited to reduce unexpected credit usage.","OPENAI_MODEL is optional; the default model is gpt-6-luna."]} link="https://docs.netlify.com/build/ai-gateway/"/>
              <div className="glass rounded-2xl p-5 lg:col-span-2"><div className="flex items-start gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-300/10 text-sky-200"><FileText size={19}/></div><div><h3 className="font-display font-semibold text-white">Transcript and access limits</h3><p className="mt-1 max-w-3xl text-xs leading-6 text-slate-400">Transcripts use public caption tracks and require no Google key. Some videos have no captions, and YouTube may block requests from cloud-hosting IP addresses. The same restrictions can affect YouTube.js search and comment retrieval. No sample or fabricated content is substituted.</p></div></div></div>
              <div className="glass rounded-2xl p-5 lg:col-span-2"><h3 className="font-display font-semibold text-white">Project deployment</h3><p className="mt-2 text-xs leading-6 text-slate-400">GitHub repository: <a className="text-lime-200 underline underline-offset-4" href="https://github.com/sanuyob/TubeInsight" target="_blank" rel="noreferrer">sanuyob/TubeInsight</a></p><p className="text-xs leading-6 text-slate-400">Netlify project: <a className="text-lime-200 underline underline-offset-4" href="https://app.netlify.com/projects/tubeinsight-xbk8" target="_blank" rel="noreferrer">tubeinsight-xbk8</a></p><p className="mt-2 text-[11px] text-slate-500">Repository: main branch · Build: npm run build · Publish directory: dist. Pushes to main deploy automatically when the Netlify Git connection is active.</p></div>
            </div>
          </>}
          <footer className="mt-10 flex flex-col gap-2 border-t border-line pt-5 text-[10px] text-slate-600 sm:flex-row sm:items-center sm:justify-between"><span>TubeInsight · YouTube research, made clear.</span><span>Data availability depends on YouTube access, API quota and configured AI credentials.</span></footer>
        </div>
      </main>
    </div>
  </div>;
}

function Metric({ icon: Icon, label, value, note }: { icon: typeof Activity; label: string; value: string; note: string }) {
  return <div className="glass rounded-2xl p-4"><div className="flex items-center justify-between"><span className="text-[11px] text-slate-400">{label}</span><Icon size={16} className="text-lime-200"/></div><p className="mt-3 font-display text-2xl font-semibold text-white">{value}</p><p className="mt-1 text-[10px] text-slate-600">{note}</p></div>;
}
function VideoPanel({ video, transcriptCount, commentCount, onTranscript, onComments, onAudience }: { video: VideoInfo; transcriptCount: number; commentCount: number; onTranscript: () => void; onComments: () => void; onAudience: () => void }) {
  return <div className="glass grid overflow-hidden rounded-2xl md:grid-cols-[260px_1fr]"><img src={video.thumbnail} alt="" className="h-48 w-full object-cover md:h-full"/><div className="p-5"><p className="line-clamp-2 font-display text-lg font-semibold text-white">{video.title}</p><p className="mt-1 text-xs text-slate-500">{video.channelTitle} · {formatDate(video.publishedAt)}</p><div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400"><span>{formatNumber(video.views)} views</span><span>{formatNumber(video.likes)} likes</span><span>{formatNumber(video.comments)} comments</span></div><div className="mt-5 flex flex-wrap gap-2"><button onClick={onTranscript} className="rounded-lg border border-line px-3 py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/5">{transcriptCount} transcript lines</button><button onClick={onComments} className="rounded-lg border border-line px-3 py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/5">{commentCount} comments</button><button onClick={onAudience} className="rounded-lg bg-lime-300 px-3 py-2 text-[11px] font-bold text-[#111609]">Audience insights</button></div></div></div>;
}
function ResultCard({ item, onOpen, onCompare }: { item: SearchItem; onOpen: () => void; onCompare: () => void }) {
  return <div className="glass overflow-hidden rounded-2xl transition hover:-translate-y-0.5 hover:border-lime-300/20"><button onClick={onOpen} className="block w-full text-left"><div className="relative aspect-video bg-[#0b0e14]">{item.thumbnail ? <img src={item.thumbnail} alt="" className="h-full w-full object-cover"/> : <div className="grid h-full place-items-center text-slate-600"><Youtube size={30}/></div>}<span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white">{item.kind}</span></div><div className="p-4"><p className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-white">{item.title}</p><p className="mt-2 truncate text-[11px] text-slate-500">{item.channelTitle || "YouTube"} {item.publishedAt ? `· ${formatDate(item.publishedAt)}` : ""}</p><p className="mt-2 line-clamp-2 text-[11px] leading-5 text-slate-500">{item.description}</p></div></button><div className="flex items-center justify-between border-t border-line px-4 py-3"><button onClick={onOpen} className="flex items-center gap-1.5 text-[11px] font-semibold text-lime-200">Open research <ArrowRight size={13}/></button><button onClick={onCompare} className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 hover:text-white"><Plus size={13}/> Add to compare</button></div></div>;
}
function CommentCard({ item }: { item: CommentItem }) {
  return <div className="glass rounded-xl p-4"><div className="flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-full bg-sky-300/10 text-[10px] font-bold text-sky-200">{item.author.slice(0,1).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-200">{item.author}</p><p className="text-[10px] text-slate-600">{formatDate(item.publishedAt)}</p></div><span className="flex items-center gap-1 text-[10px] text-slate-500"><ThumbsUp size={12}/>{formatNumber(item.likes)}</span></div><p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-slate-300">{item.text}</p></div>;
}
function TranscriptPanel({ lines }: { lines: TranscriptLine[] }) {
  const [filter, setFilter] = useState("");
  const filtered = lines.filter(line => line.text.toLowerCase().includes(filter.toLowerCase()));
  return <div className="glass overflow-hidden rounded-2xl"><div className="border-b border-line p-3"><div className="flex items-center gap-2 rounded-xl border border-line bg-[#090d14] px-3"><Search size={14} className="text-slate-500"/><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Find words in transcript..." className="w-full bg-transparent py-2.5 text-xs outline-none placeholder:text-slate-600"/></div><p className="mt-2 px-1 text-[10px] text-slate-500">Showing {filtered.length} of {lines.length} caption segments</p></div><div className="max-h-[650px] divide-y divide-line/70 overflow-y-auto">{filtered.map((line,index) => <div key={index} className="flex gap-4 px-4 py-3 transition hover:bg-white/[0.02]"><span className="w-12 shrink-0 pt-0.5 font-mono text-[10px] text-lime-200">{shortTime(line.start)}</span><p className="text-xs leading-6 text-slate-300">{line.text}</p></div>)}</div></div>;
}
function Notice({ text }: { text: string }) {
  return <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4 text-xs leading-5 text-amber-100"><HelpCircle size={15} className="mt-0.5 shrink-0"/>{text}</div>;
}
function LoadingPanel({ label }: { label: string }) {
  return <div className="flex min-h-[190px] items-center justify-center gap-3 rounded-2xl border border-line bg-white/[0.02] text-xs text-slate-400"><LoaderCircle size={17} className="animate-spin text-lime-300"/>{label}…</div>;
}
function AnalysisPanel({ analysis }: { analysis: Analysis }) {
  return <div className="space-y-4 fade-in"><div className="glass rounded-2xl p-5"><div className="mb-3 flex items-center gap-2 text-lime-200"><Sparkles size={16}/><h3 className="font-display font-semibold text-white">AI research summary</h3></div><p className="whitespace-pre-wrap text-sm leading-7 text-slate-300">{analysis.summary}</p>{analysis.keyPoints?.length > 0 && <div className="mt-5 border-t border-line pt-4"><h4 className="mb-3 text-xs font-semibold text-slate-200">Key takeaways</h4><ul className="space-y-2">{analysis.keyPoints.map((point,index) => <li key={index} className="flex gap-2 text-xs leading-5 text-slate-400"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-lime-300"/>{point}</li>)}</ul></div>}</div>
    <div className="grid gap-4 lg:grid-cols-2"><div className="glass rounded-2xl p-5"><h3 className="font-display text-sm font-semibold text-white">Recurring themes</h3><p className="mt-1 text-[10px] text-slate-500">Themes identified in the supplied source sample.</p>{analysis.themes?.length ? <div className="mt-4 space-y-3">{analysis.themes.map((theme,index) => <div key={theme.name+index} className="rounded-xl border border-line p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold text-slate-200">{theme.name}</p><span className="rounded-full bg-lime-300/10 px-2 py-1 text-[9px] text-lime-200">{theme.count} mentions</span></div>{theme.examples?.[0] && <p className="mt-2 line-clamp-2 text-[10px] leading-5 text-slate-500">“{theme.examples[0]}”</p>}</div>)}</div> : <p className="mt-4 text-xs text-slate-500">No distinct recurring themes were returned.</p>}</div>
      <div className="glass rounded-2xl p-5"><h3 className="font-display text-sm font-semibold text-white">Comment sentiment estimate</h3><p className="mt-1 text-[10px] text-slate-500">AI estimate, not a verified audience poll.</p><div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/5"><div className="bg-lime-300" style={{width:`${analysis.sentiment?.positive || 0}%`}}/><div className="bg-sky-300" style={{width:`${analysis.sentiment?.neutral || 0}%`}}/><div className="bg-rose-400" style={{width:`${analysis.sentiment?.negative || 0}%`}}/></div><div className="mt-4 grid grid-cols-3 gap-2">{[{label:"Positive",value:analysis.sentiment?.positive||0,color:"text-lime-200"},{label:"Neutral",value:analysis.sentiment?.neutral||0,color:"text-sky-200"},{label:"Negative",value:analysis.sentiment?.negative||0,color:"text-rose-200"}].map(item => <div key={item.label}><p className={`font-display text-xl font-semibold ${item.color}`}>{item.value}%</p><p className="mt-1 text-[10px] text-slate-500">{item.label}</p></div>)}</div><div className="mt-6 border-t border-line pt-4"><h4 className="text-xs font-semibold text-slate-200">Questions worth answering</h4>{analysis.audienceQuestions?.length ? <ul className="mt-3 space-y-2">{analysis.audienceQuestions.map((question,index) => <li key={index} className="flex gap-2 text-xs leading-5 text-slate-400"><MessageCircle size={13} className="mt-0.5 shrink-0 text-sky-200"/>{question}</li>)}</ul> : <p className="mt-2 text-xs text-slate-500">No audience questions extracted.</p>}</div></div></div>
  </div>;
}
function IntegrationCard({ icon: Icon, title, tag, description, steps, link }: { icon: typeof Youtube; title: string; tag: string; description: string; steps: string[]; link: string }) {
  return <div className="glass rounded-2xl p-5"><div className="flex items-start gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime-300/10 text-lime-200"><Icon size={20}/></div><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-display font-semibold text-white">{title}</h3><span className="rounded-full border border-line px-2 py-1 text-[9px] text-slate-500">{tag}</span></div><p className="mt-2 text-xs leading-6 text-slate-400">{description}</p></div></div><ol className="mt-5 space-y-3">{steps.map((step,index) => <li key={index} className="flex gap-3 text-xs leading-5 text-slate-400"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/[0.05] text-[10px] font-bold text-lime-200">{index+1}</span>{step}</li>)}</ol><a href={link} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-lime-200 hover:text-lime-100">Open provider console <ArrowRight size={13}/></a></div>;
}
