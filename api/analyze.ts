import handler from "../netlify/functions/analyze.mts";
import type { Context } from "@netlify/functions";

// Vercel's Web Handler API keeps the original analysis handler shared between
// deployments. The Netlify context is unused by that handler.
export default {
  async fetch(request: Request): Promise<Response> {
    return handler(request, {} as Context);
  },
};
