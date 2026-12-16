# TubeInsight

TubeInsight is a responsive YouTube research and audience-intelligence workspace for video search, public transcripts, public comments, comparisons and audience themes.

## Stack

- React 18, TypeScript, Vite and Tailwind CSS
- Vercel for static hosting and serverless API functions
- [YouTube.js](https://github.com/LuanRT/YouTube.js) for YouTube search, video metadata, channel/playlist browsing and public comments
- Public YouTube caption tracks for transcript extraction
- Vercel AI Gateway for summaries, comparisons and audience-theme analysis
- Shared API handlers retained under `netlify/functions` and exposed as Vercel routes from `api/`

## Run locally

```bash
npm install
npm run dev
```

## Deploy on Vercel

The repository includes `vercel.json`, `api/youtube.ts` and `api/analyze.ts`.

1. Sign in to Vercel using the GitHub account that owns this repository.
2. Choose **Add New → Project** and import `sanuyob/TubeInsight`.
3. Keep the Vite framework preset, build command `npm run build`, and output directory `dist` (these are already set in `vercel.json`).
4. Deploy. Vercel builds the frontend and creates the `/api/youtube` and `/api/analyze` serverless functions.
5. After the first deploy, pushes and merges to `main` publish automatically.

No Cloudflare account, API token, or VPS is required for this Vercel deployment path.

### AI setup and cost

The analysis function uses Vercel AI Gateway. On Vercel, the function uses the automatically-provided `VERCEL_OIDC_TOKEN` for authentication, so no OpenAI API key or manually copied AI Gateway key is required. It defaults to `openai/gpt-4o-mini`; `OPENAI_MODEL` can override the model.

Vercel AI Gateway currently offers $5 of monthly free usage credits per team account. Requests consume credits at the selected model's rates; check the AI Gateway dashboard and usage limits before sharing the app widely. The Vercel Hobby hosting plan is free for personal, non-commercial use and has usage limits. Do not assume the free plan is suitable for commercial launch or unrestricted traffic.

### Function limits

Vercel Functions are configured with a 60-second maximum duration. The Hobby plan's function duration and other quotas are limited; heavy comment/transcript calls may time out. Upgrade or optimize only if actual usage requires it.

## Netlify (legacy alternative)

The original Netlify project was `tubeinsight-xbk8`. The source handlers remain under `netlify/functions` and are shared with the Vercel API adapters; the Vercel deployment instructions above are now the recommended path.

## Provider and reliability limitations

- YouTube.js is an open-source client for YouTube's internal API, not an official YouTube API. YouTube can change these endpoints, require additional verification, or block requests from data-centre IP addresses.
- Transcript extraction only returns public caption tracks actually available for a video. Some videos have no captions. YouTube may block automated requests from cloud functions.
- Comments are public threads retrieved from YouTube. The application retrieves a limited sample and does not claim it represents every viewer.
- AI summaries and audience insights require an available Vercel AI Gateway allowance and a supported model. If the gateway is unavailable or credits are exhausted, the app returns an error rather than fabricated output.
- The legacy Netlify rate-limit settings do not automatically apply on Vercel. Add Vercel Firewall/rate-limiting protections before exposing the service to high-volume public traffic.
- No video or transcript is republished by TubeInsight. Respect YouTube's Terms of Service, applicable copyright, creator privacy and platform access controls.

## Project layout

```
src/
  App.tsx
  index.css
  lib/api.ts
api/
  youtube.ts
  analyze.ts
netlify/
  functions/
    youtube.mts
    analyze.mts
.github/workflows/
  build.yml
vercel.json
```
