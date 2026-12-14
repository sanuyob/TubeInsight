# TubeInsight

TubeInsight is a responsive YouTube research and audience-intelligence workspace. It supports YouTube video/channel/playlist search, video metadata, public captions, public comment sampling, AI summaries, video comparison and recurring audience themes.

## Stack

- React + TypeScript + Vite
- Tailwind CSS + Lucide icons
- Netlify Functions for server-side integrations
- YouTube Data API v3 for search, video details, playlists, channels and comments
- YouTube public caption tracks for transcript retrieval (best-effort; YouTube may block automated cloud requests)
- OpenAI Chat Completions API for summaries and analysis

## Run locally

```bash
npm install
npm run dev
```

For functions locally, install the Netlify CLI and run `netlify dev`. Create a local `.env` using `.env.example` values. Do not commit secrets.

## Required environment variables

Set these in Netlify Project configuration → Environment variables (Functions scope):

- `YOUTUBE_API_KEY`: YouTube Data API v3 key. Enables search, video metadata, channel/playlist lookup and official public comment retrieval.
- `OPENAI_API_KEY`: enables AI summaries, comparisons and theme/sentiment analysis.
- `OPENAI_MODEL` (optional): defaults to `gpt-4o-mini`.

The frontend never receives provider keys. The server functions read secrets through `Netlify.env.get()`.

## Deploy

Connect this repository to the Netlify project `tubeinsight-xbk8`, set the environment variables above, and deploy. Build command: `npm run build`. Publish directory: `dist`.

## Important limitations

- Video search and official comments require a configured YouTube Data API key and available quota.
- Captions are fetched from public YouTube caption tracks. Some videos have no captions, and YouTube may block requests from cloud IP addresses.
- Comment analysis covers the comments successfully retrieved, not necessarily every comment on a video. The UI should be interpreted as a sample.
- AI output is unavailable until an OpenAI key is configured.
- Respect YouTube's terms, creator privacy, API quota and applicable copyright rules. Do not use this tool to republish videos or transcripts.

## Project layout

```
src/
  App.tsx
  index.css
  lib/api.ts
netlify/
  functions/
    youtube.mts
    analyze.mts
netlify.toml
```
