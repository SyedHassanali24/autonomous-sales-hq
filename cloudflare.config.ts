import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';
import * as entrypoint from './src/worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  accountId: 'eb104cb2498331e8ace489bbf746dc15',
  worker: defineWorker({
    name: 'autonomous-sales-hq',
    entrypoint,
    compatibilityDate: '2026-12-15',
    triggers: [triggers.scheduled({ schedule: '*/15 * * * *' })],
    env: {
      DB: bindings.d1({
        id: 'dfbfb388-1e4a-454c-975f-9d66e3dc8428',
        name: 'autonomous-sales-hq',
      }),
      ASSETS: bindings.assets(),
    },
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
    observability: { enabled: true, logs: { enabled: true, headSamplingRate: 1, persist: true }, traces: { enabled: true, headSamplingRate: 0.1, persist: true } },
  }),
});