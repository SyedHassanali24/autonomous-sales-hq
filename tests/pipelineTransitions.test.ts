import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateInitialPipelineStage, validateManualPipelineTransition } from '../src/shared/pipeline';

const stages=new Set(['new','researched','qualified','approval','contacted','interested','proposal','won','lost','suppressed']);
const worker=readFileSync(new URL('../src/worker/index.ts',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/client/App.tsx',import.meta.url),'utf8');

describe('evidence-backed pipeline stage transitions',()=>{
  it('starts new business records in New and refuses client-supplied lifecycle stages',()=>{
    expect(validateInitialPipelineStage(undefined)).toBe(true);
    expect(validateInitialPipelineStage(null)).toBe(true);
    expect(validateInitialPipelineStage('new')).toBe(true);
    for(const stage of ['researched','qualified','approval','contacted','interested','proposal','won','lost','suppressed']) {
      expect(validateInitialPipelineStage(stage)).toBe(false);
    }
  });

  it('allows ordinary manual progress and a no-op on the same stage',()=>{
    expect(validateManualPipelineTransition('new','researched',stages)).toBeNull();
    expect(validateManualPipelineTransition('interested','interested',stages)).toBeNull();
    expect(validateManualPipelineTransition('qualified','lost',stages)).toBeNull();
  });

  it('does not allow users to label a lead Proposal before written customer acceptance',()=>{
    expect(validateManualPipelineTransition('interested','proposal',stages)).toBe('CUSTOMER_ACCEPTANCE_REQUIRED');
  });

  it('does not allow users to label a lead Won before verified cleared payment',()=>{
    expect(validateManualPipelineTransition('proposal','won',stages)).toBe('PIPELINE_STAGE_LOCKED');
    expect(validateManualPipelineTransition('interested','won',stages)).toBe('PAYMENT_VERIFICATION_REQUIRED');
  });

  it('locks accepted-proposal and won stages against manual demotion',()=>{
    expect(validateManualPipelineTransition('proposal','interested',stages)).toBe('PIPELINE_STAGE_LOCKED');
    expect(validateManualPipelineTransition('won','lost',stages)).toBe('PIPELINE_STAGE_LOCKED');
    expect(validateManualPipelineTransition('won','won',stages)).toBeNull();
    expect(validateManualPipelineTransition('proposal','proposal',stages)).toBeNull();
  });

  it('rejects unknown and non-string stage values',()=>{
    expect(validateManualPipelineTransition('new','unknown',stages)).toBe('INVALID_PIPELINE_STAGE');
    expect(validateManualPipelineTransition('new',42,stages)).toBe('INVALID_PIPELINE_STAGE');
  });

  it('keeps special stages tied to their evidence-backed server workflows and disables manual UI options',()=>{
    const acceptanceStart=worker.indexOf("api.post('/crm/businesses/:id/deals'");
    const paymentStart=worker.indexOf("api.post('/crm/deals/:id/verify-payment'");
    const acceptance=worker.slice(acceptanceStart,paymentStart);
    const paymentEnd=worker.indexOf("api.get('/services/:id/packages'",paymentStart);
    const payment=worker.slice(paymentStart,paymentEnd);
    expect(acceptance).toContain("UPDATE businesses SET pipeline_stage='proposal'");
    expect(acceptance).toContain('CUSTOMER_ACCEPTANCE_REF');
    expect(payment).toContain("UPDATE businesses SET pipeline_stage='won'");
    expect(payment).toContain('owner_confirmed_payment_cleared');
    expect(app).toContain("disabled={['proposal','won'].includes(s)&&s!==b.pipeline_stage}");
    expect(app).toContain("['proposal','won'].includes(b.pipeline_stage)");
    const createStart=worker.indexOf("api.post('/crm/businesses'");
    const createEnd=worker.indexOf("api.get('/crm/messages/:messageId/echo-draft'",createStart);
    const create=worker.slice(createStart,createEnd);
    expect(create).toContain('validateInitialPipelineStage(body.pipeline_stage)');
    expect(create).toContain("const stage = 'new'");
    expect(create).toContain('INITIAL_PIPELINE_STAGE_MUST_BE_NEW');
  });
  it('rechecks terminal business stages inside the written-acceptance insert',()=>{
    const start=worker.indexOf("api.post('/crm/businesses/:id/deals'");
    const end=worker.indexOf("api.post('/crm/deals/:id/verify-payment'",start);
    const acceptance=worker.slice(start,end);
    expect(acceptance).toContain("b.pipeline_stage NOT IN ('won','lost','suppressed')");
    expect(acceptance).toContain("p.status='approved'");
    expect(acceptance).toContain("p.valid_until >= date('now','+5 hours')");
    expect(acceptance).toContain("NOT EXISTS (SELECT 1 FROM deals d WHERE d.proposal_id=p.id AND d.status IN ('pending_payment','won'))");
    expect(acceptance).toContain("UPDATE businesses SET pipeline_stage='proposal',updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0");
  });

  it('keeps payment verification conditional and guards every follow-up write',()=>{
    const start=worker.indexOf("api.post('/crm/deals/:id/verify-payment'");
    const end=worker.indexOf("api.get('/services/:id/packages'",start);
    const payment=worker.slice(start,end);
    expect(payment).toContain("WHERE id=? AND status='pending_payment' AND verification_status='unverified'");
    expect(payment).toContain("UPDATE businesses SET pipeline_stage='won',updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0");
    expect(payment).toContain("'sale_payment_verified',? WHERE changes()>0");
    expect(payment).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0");
    expect(payment).toContain(".bind(crypto.randomUUID(),actor.id,'sale_payment_verified','deal',dealId");
    expect(payment).toContain("if ((paymentWrites[0]?.meta?.changes ?? 0) === 0)");
  });

});
