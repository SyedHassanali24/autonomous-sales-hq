import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';
import * as entrypoint from './src/worker/index.ts' with { type: 'cf-worker' };

const PRODUCTION_DATABASE_ID = 'dfbfb388-1e4a-454c-975f-9d66e3dc8428';
const PREVIEW_DATABASE_ID = '5498bec6-1d49-4ce7-89c5-f61761670ad2';
const PRODUCTION_ACCESS_AUDIENCE = 'e7e82e4f69057f19cc55567fd41e313a62b482e57564242ccde508e837554344';

export default defineConfig(({ isPreview }) => ({
  accountId: 'eb104cb2498331e8ace489bbf746dc15',
  worker: defineWorker({
    name: 'autonomous-sales-hq',
    entrypoint,
    compatibilityDate: '2026-12-15',
    // Cron Triggers always target production. Do not attach a scheduled trigger
    // to Preview; Preview QA must never execute background jobs automatically.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: '*/15 * * * *' })],
    env: {
      DB: bindings.d1({
        id: isPreview ? PREVIEW_DATABASE_ID : PRODUCTION_DATABASE_ID,
        name: isPreview ? 'autonomous-sales-hq-preview' : 'autonomous-sales-hq',
      }),
      ASSETS: bindings.assets(),
      APP_ENV: bindings.text(isPreview ? 'preview' : 'production'),
      ACCESS_AUDIENCE: bindings.text(PRODUCTION_ACCESS_AUDIENCE),
    },
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
    observability: { enabled: true, logs: { enabled: true, headSamplingRate: 1, persist: true }, traces: { enabled: true, headSamplingRate: 0.1, persist: true } },
  }),
}));
