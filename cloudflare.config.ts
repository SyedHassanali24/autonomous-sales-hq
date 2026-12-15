import { bindings, defineConfig, defineWorker } from 'cf/config';
import * as entrypoint from './src/worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: defineWorker({
    name: 'autonomous-sales-hq',
    entrypoint,
    compatibilityDate: '2026-12-15',
    env: {
      DB: bindings.d1({ name: 'autonomous-sales-hq' }),
      ASSETS: bindings.assets(),
    },
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
    observability: {
      enabled: true,
      logs: { enabled: true, headSamplingRate: 1, persist: true },
      traces: { enabled: true, headSamplingRate: 0.1, persist: true },
    },
  }),
});