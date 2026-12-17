import { createApiHandler } from "../src/api.js";
import { createTursoRepositoryFromEnv } from "../src/prompts/turso.js";
import { createDuplicateCheckerFromEnv } from "../src/prompts/duplicates.js";
import { createTaggerFromEnv } from "../src/prompts/tagger.js";
import { createJevSearcherFromEnv, createSmartSearch } from "../src/prompts/search.js";
import { createRateLimiterFromEnv } from "../src/prompts/rate-limit.js";

const repository = createTursoRepositoryFromEnv();
const handler = createApiHandler({
  repository,
  duplicateChecker: createDuplicateCheckerFromEnv(repository),
  tagger: createTaggerFromEnv(),
  smartSearch: createSmartSearch({
    repository,
    searcher: createJevSearcherFromEnv(),
  }),
  adminKey: process.env.ADMIN_KEY,
  cronSecret: process.env.CRON_SECRET,
  rateLimiter: createRateLimiterFromEnv(),
});

export default {
  fetch(request: Request): Promise<Response> {
    return handler(request);
  },
};
