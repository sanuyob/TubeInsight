# TubeInsight

TubeInsight is a responsive YouTube research and audience-intelligence workspace for video search, public transcripts, public comments, comparisons and audience themes.

## Stack

- React 18, TypeScript, Vite and Tailwind CSS
- Cloudflare Workers with static assets for the published application and API routes
- [YouTube.js](https://github.com/LuanRT/YouTube.js) for YouTube search, video metadata, channel/playlist browsing and public comments
- Public YouTube caption tracks for transcript extraction
- Cloudflare Workers AI for summaries, comparisons and audience-theme analysis
- Netlify Functions remain in the repository as a secondary deployment adapter

## Run locally

```bash
npm install
npm run dev
```

To run the Cloudflare Worker locally after installing Wrangler, use `npx wrangler dev`. The Worker uses a Cloudflare AI binding; local development can use Wrangler's remote bindings when configured.

## Cloudflare deployment (recommended)

The repository includes `wrangler.jsonc`, a Cloudflare Worker adapter at `worker/index.ts`, and a GitHub Actions workflow at `.github/workflows/deploy-cloudflare.yml`.

One-time setup:

1. Create a Cloudflare account and open Workers & Pages.
2. Create an API token with permission to edit Workers Scripts for the account.
3. In this GitHub repository, open Settings → Secrets and variables → Actions.
4. Add these two repository secrets:
   - `CLOUDFLARE_API_TOKEN` — the token created in Cloudflare.
   - `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID shown on the account dashboard.
5. Merge the Cloudflare deployment changes into `main`. Every push to `main` then builds and deploys TubeInsight through the official Cloudflare Wrangler GitHub Action. The workflow can also be started manually from the GitHub Actions tab.

The Worker is named `tubeinsight` and uses the default `workers.dev` hostname. Cloudflare returns the deployed URL in the deployment output. Static assets are served from `dist`; `/api/youtube` and `/api/analyze` are handled by the Worker.

### AI setup and cost

The Worker uses the Cloudflare Workers AI binding; no OpenAI API key is required. The selected Llama 3.3 70B model supports JSON mode. Workers AI currently includes a free allocation of 10,000 Neurons per day; model usage above that allowance requires a paid Workers plan and is billed by Cloudflare. Check the live usage dashboard before relying on the AI feature at scale.

### Free Workers usage

Cloudflare's free Workers plan currently includes 100,000 Worker requests per day and a 10 ms CPU limit per invocation. Static asset requests are free. Heavy YouTube requests and AI inference are separate from static page hosting, and AI inference is metered in Neurons.

## Netlify deployment (alternate)

Netlify project: `tubeinsight-xbk8`

- Build command: `npm run build`
- Publish directory: `dist`
- Functions directory: `netlify/functions`
- Production branch: `main`

The first successful production deployment is required to activate Netlify AI Gateway. AI requests consume Netlify credits.

## Provider and reliability limitations

- YouTube.js is an open-source client for YouTube's internal API, not an official YouTube API. YouTube can change these endpoints, require additional verification, or block requests from data-centre IP addresses.
- Transcript extraction only returns public caption tracks actually available for a video. Some videos have no captions. YouTube may block automated requests from cloud functions.
- Comments are public threads retrieved from YouTube. The application retrieves a limited sample and does not claim it represents every viewer.
- Workers AI usage is subject to Cloudflare's published quotas, availability, and model lifecycle. If inference fails or the free daily allowance is exhausted, AI analysis will return an error rather than fabricated output.
- The present lightweight request guard is isolate-local; it is not a globally coordinated rate limiter. Add Cloudflare rate limiting rules before exposing the service to high-volume public traffic.
- No video or transcript is republished by TubeInsight. Respect YouTube's Terms of Service, applicable copyright, creator privacy and platform access controls.

## Project layout

```
src/
  App.tsx
  index.css
  lib/api.ts
worker/
  index.ts
netlify/
  functions/
    youtube.mts
    analyze.mts
.github/workflows/
  build.yml
  deploy-cloudflare.yml
wrangler.jsonc
netlify.toml
```
