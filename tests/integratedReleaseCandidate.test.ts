import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const worker = read('../src/worker/index.ts');
const app = read('../src/client/App.tsx');
const preview = read('../cloudflare.config.ts');
const deployment = read('../.github/workflows/deploy.yml');
const ci = read('../.github/workflows/ci.yml');
const vitestConfig = read('../vitest.config.ts');
const previewWorkflow = read('../.github/workflows/preview-harbour-table.yml');
const demo = read('../src/client/HarbourTableDemo.tsx');

describe('integrated owner-reviewed release candidate', () => {
  it('uses the shared configurable Access JWT verifier and declares Preview environment bindings', () => {
    expect(worker).toContain("import { verifyCloudflareAccessJwt } from '../shared/accessJwt';");
    expect(worker).toContain('verifyCloudflareAccessJwt(token');
    expect(worker).toContain('APP_ENV?: string');
    expect(worker).toContain('ACCESS_ISSUER?: string');
    expect(worker).toContain('ACCESS_AUDIENCE?: string');
    expect(worker).toContain("const environment = c.env.APP_ENV || 'production'");
    expect(worker).toContain("environment, database: 'ready'");
  });

  it('does not mount the deferred Agent Office visual mock in the live workspace', () => {
    expect(app).not.toContain("import AgentOffice from './AgentOffice';");
    expect(app).not.toContain('<AgentOffice ');
    expect(app).toContain("{section==='AI Agents'&&<section className=\"agent-console\">");
  });

  it('keeps Demo Lab owner-only and Preview on a dedicated database without Cron', () => {
    expect(app).toContain("if(item.name==='Demo Lab'&&!canViewDemoLab(myRole)) return null;");
    expect(app).toContain("{section==='Demo Lab'&&canViewDemoLab(myRole)&&<HarbourTableDemo/>}");
    expect(preview).toContain('isPreview ? PREVIEW_DATABASE_ID : PRODUCTION_DATABASE_ID');
    expect(preview).toContain('triggers: isPreview ? [] : [triggers.scheduled');
    expect(demo).toContain('local');
    expect(demo).not.toMatch(/fetch\s*\(|XMLHttpRequest|sendBeacon/);
  });

  it('keeps contact permission grants owner-attested and server-enforced', () => {
    expect(app).toContain('owner_confirmed_explicit_permission');
    expect(worker).toContain('OWNER_PERMISSION_ATTESTATION_REQUIRED');
    expect(worker).toContain('owner_attested_explicit_permission:true');
    expect(worker).toContain('permissionWrites[0]?.meta?.changes');
  });

  it('keeps proposal tax review enforced and resets review when evidence inputs change', () => {
    expect(app).toContain('tax_evidence_reviewed:true');
    expect(app).toContain('setProposalTaxEvidenceReviewed({...proposalTaxEvidenceReviewed,[item.id]:false})');
    expect(worker).toContain('TAX_EVIDENCE_REVIEW_REQUIRED');
    expect(worker).toContain('validateProposalTaxReview(body)');
  });

  it('keeps customer acceptance and cleared-payment attestations separate and atomic', () => {
    expect(app).toContain('owner_confirmed_written_acceptance');
    expect(app).toContain('owner_confirmed_payment_cleared');
    expect(worker).toContain('OWNER_WRITTEN_ACCEPTANCE_ATTESTATION_REQUIRED');
    expect(worker).toContain('OWNER_CLEARED_PAYMENT_ATTESTATION_REQUIRED');
    expect(worker).toContain('paymentWrites[0]?.meta?.changes');
  });

  it('keeps production deployment manual, main-only and owner-attested', () => {
    expect(deployment).toContain('workflow_dispatch:');
    expect(deployment).not.toContain('\n  push:');
    expect(deployment).toContain("github.ref == 'refs/heads/main'");
    expect(deployment).toContain("github.actor == 'SyedHassanali24'");
    expect(deployment).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(deployment).toContain('inputs.owner_approved == true');
    expect(deployment).toContain('inputs.production_schema_verified == true');
  });

  it('ships proposal tax migration 0010 with a documented Preview ledger reconciliation and controlled application procedure', () => {
    const migration = read('../database/migrations/0010_proposal_tax_evidence.sql');
    const deploymentDocs = read('../docs/DEPLOYMENT.md');
    const previewRunbook = read('../docs/PREVIEW_MIGRATION_0010_OWNER_APPROVAL_RUNBOOK.md');
    expect(migration).toContain("ALTER TABLE proposals ADD COLUMN tax_evidence_ref TEXT NOT NULL DEFAULT ''");
    expect(deploymentDocs).toContain('do not run a blanket');
    expect(deploymentDocs).toContain('Preview D1');
    expect(deploymentDocs).toContain('exact merged migration file');
    expect(previewRunbook).toContain('0002_migration_tracking');
    expect(previewRunbook).toContain('literal `pending` placeholder');
    expect(previewRunbook).toContain('the owner has separately and explicitly approved **migration 0010**');
    expect(previewRunbook).toContain('0010_proposal_tax_evidence');
  });
  it('pins a reproducible dependency graph and audits all CI and release installs', () => {
    const packageJson = JSON.parse(read('../package.json')) as { devDependencies: { vitest: string } };
    const packageLock = JSON.parse(read('../package-lock.json')) as {
      lockfileVersion: number;
      packages: { '': { devDependencies: { vitest: string } }; 'node_modules/vitest': { version: string } };
    };

    expect(packageJson.devDependencies.vitest).toBe('^5.1.2');
    expect(packageLock.lockfileVersion).toBe(3);
    expect(packageLock.packages[''].devDependencies.vitest).toBe(packageJson.devDependencies.vitest);
    expect(packageLock.packages['node_modules/vitest'].version).toBe('5.1.2');
    expect(vitestConfig).toContain('maxWorkers: 4');

    for (const workflow of [ci, previewWorkflow, deployment]) {
      expect(workflow).toContain('npm ci --no-audit --no-fund');
      expect(workflow).toContain('npm audit --audit-level=high');
      expect(workflow).not.toContain('npm install --no-audit --no-fund');
    }

    expect(ci.indexOf('npm audit --audit-level=high')).toBeLessThan(ci.indexOf('npm run typecheck'));
    expect(deployment.indexOf('npm audit --audit-level=high'))
      .toBeLessThan(deployment.indexOf('npx cf deploy --prebuilt --dry-run'));
    expect(previewWorkflow.indexOf('npm audit --audit-level=high'))
      .toBeLessThan(previewWorkflow.indexOf('cf previews deploy --preview-name harbour-table-demo'));
  });


  it('keeps the Preview SCOUT 0011 runbook in dependency-safe DDL order with the exact ledger checksum', () => {
    const migration = read('../database/migrations/0011_scout_overpass_adapter.sql');
    const runbook = read('../docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md');

    const addColumns = runbook.indexOf('1. Add the two source registry columns');
    const createTables = runbook.indexOf('2. Create all three tables');
    const createIndexes = runbook.indexOf('3. After the three tables exist, create all four indexes');
    const verifySchema = runbook.indexOf('4. Perform read-only schema checks');
    const writeLedger = runbook.indexOf('5. Only after DDL is independently confirmed, insert the exact migration ledger row');

    expect([addColumns, createTables, createIndexes, verifySchema, writeLedger].every((index) => index >= 0)).toBe(true);
    expect(addColumns).toBeLessThan(createTables);
    expect(createTables).toBeLessThan(createIndexes);
    expect(createIndexes).toBeLessThan(verifySchema);
    expect(verifySchema).toBeLessThan(writeLedger);

    for (const table of ['scout_adapter_runs', 'scout_candidates', 'scout_source_daily_usage']) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
      expect(runbook).toContain(`\u0060${table}\u0060`);
    }
    for (const index of [
      'idx_source_registry_adapter',
      'idx_scout_adapter_runs_quota',
      'idx_scout_candidates_review',
      'idx_scout_candidates_business',
    ]) {
      expect(migration).toContain(`CREATE INDEX IF NOT EXISTS ${index}`);
      expect(runbook).toContain(`\u0060${index}\u0060`);
    }

    expect(runbook).toContain('aa4a0def8bf5429b94327e02a11f07ac54cb2b7e');
    expect(runbook).toContain('Do not copy that placeholder into Preview');
    expect(runbook).toContain('Never repeat an ALTER TABLE statement on an uncertain result.');
  });
  it('keeps the SCOUT migration ledger placeholder after every required table and index DDL statement', () => {
    const migration = read('../database/migrations/0011_scout_overpass_adapter.sql');
    const ledgerInsert = migration.indexOf('INSERT OR IGNORE INTO schema_migrations');
    expect(ledgerInsert).toBeGreaterThan(-1);

    for (const table of ['scout_adapter_runs', 'scout_candidates', 'scout_source_daily_usage']) {
      const position = migration.indexOf('CREATE TABLE IF NOT EXISTS ' + table);
      expect(position).toBeGreaterThan(-1);
      expect(position).toBeLessThan(ledgerInsert);
    }
    for (const index of ['idx_source_registry_adapter', 'idx_scout_adapter_runs_quota', 'idx_scout_candidates_review', 'idx_scout_candidates_business']) {
      const position = migration.indexOf('CREATE INDEX IF NOT EXISTS ' + index);
      expect(position).toBeGreaterThan(-1);
      expect(position).toBeLessThan(ledgerInsert);
    }

    const trimmed = migration.trimEnd();
    expect(trimmed.endsWith("VALUES ('0011_scout_overpass_adapter','pending');")).toBe(true);
  });

});
