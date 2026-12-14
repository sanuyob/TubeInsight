# TubeInsight

TubeInsight is a responsive YouTube research and audience-intelligence workspace for video search, public transcripts, public comments, comparisons and audience themes.

## Stack

- React 18, TypeScript, Vite and Tailwind CSS
- Netlify Functions for server-side integrations
- [YouTube.js](https://github.com/LuanRT/YouTube.js) for YouTube search, video metadata, channel/playlist browsing and public comments
- Public YouTube caption tracks for transcript extraction
- [Netlify AI Gateway](https://docs.netlify.com/build/ai-gateway/) through the official OpenAI JavaScript SDK

## Run locally

```bash
npm install
npm run dev
```

For Netlify Functions locally, install the Netlify CLI and run `netlify dev`. The AI Gateway does not provide runtime credentials until the project has had its first successful production deployment.

## Credentials

No third-party or shared API keys are committed.

- YouTube.js uses YouTube's internal endpoints and does not require a YouTube Data API key.
- Public caption extraction does not require a Google API key.
- Netlify AI Gateway can inject provider credentials at function runtime on supported credit-based plans; no separate OpenAI key is needed when AI Features are enabled for the team.
- `OPENAI_MODEL` is optional and defaults to `gpt-6-luna`.

## Netlify deployment

Netlify project: `tubeinsight-xbk8`

- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`
- Production branch: `main`

The first successful production deployment is required to activate Netlify AI Gateway. AI requests consume Netlify credits. The analysis endpoint is rate-limited to reduce abuse of the public endpoint.

## Provider and reliability limitations

- YouTube.js is an open-source client for YouTube's internal API, not an official YouTube API. YouTube can change these endpoints, require additional verification, or block requests from data-centre IP addresses.
- Transcript extraction only returns public caption tracks actually available for a video. Some videos have no captions. YouTube may block automated requests from cloud functions.
- Comments are public threads retrieved from YouTube. The application retrieves a limited sample and does not claim it represents every viewer.
- AI summaries and audience insights require a working Netlify AI Gateway runtime and available credits. If the gateway is unavailable, the app shows the provider error instead of generating pretend output.
- No video or transcript is republished by TubeInsight. Respect YouTube's Terms of Service, applicable copyright, creator privacy and platform access controls.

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
.github/workflows/
  build.yml
netlify.toml
```
