import { describe, expect, it } from 'vitest';
import { buildOrbitQueueAudit, type OrbitTaskSnapshot } from '../src/shared/orbit';

const task=(overrides:Partial<OrbitTaskSnapshot> = {}):OrbitTaskSnapshot=>({
  id:'task-1',
  agent_id:'agent-beacon',
  agent_name:'BEACON',
  agent_role:'analytics',
  agent_enabled:1,
  agent_status:'dry_run',
  task_type:'beacon_snapshot',
  status:'queued',
  run_after:'2026-12-16T10:00:00.000Z',
  lease_until:null,
  claim_token:null,
  attempts:0,
  last_error_code:null,
  input_json:'{}',
  ...overrides,
});

describe('ORBIT read-only queue audit',()=>{
  it('flags queued tasks while global pause is active without attempting a repair',()=>{
    const report=buildOrbitQueueAudit([task() ],true,'2026-12-16T10:00:00.000Z');
    expect(report).toMatchObject({agent:'ORBIT',mode:'read_only',globally_paused:true,total:1,queued:1,needs_owner_review:1});
    expect(report.items[0].attention_flags).toContain('GLOBAL_PAUSE_ACTIVE');
    expect(report.notes.join(' ')).toContain('does not claim, enqueue, retry, repair or cancel');
  });

  it('flags expired running leases and incomplete running claims',()=>{
    const report=buildOrbitQueueAudit([
      task({id:'expired',status:'running',claim_token:'claim-1',lease_until:'2026-12-16T09:00:00.000Z'}),
      task({id:'incomplete',status:'running',claim_token:null,lease_until:null}),
    ],false,'2026-12-16T10:00:00.000Z');
    expect(report.expired_leases).toBe(1);
    expect(report.items[0].attention_flags).toContain('LEASE_EXPIRED');
    expect(report.items[1].attention_flags).toContain('RUNNING_CLAIM_INCOMPLETE');
  });

  it('flags invalid role/task combinations, disabled agents and failed tasks',()=>{
    const report=buildOrbitQueueAudit([
      task({id:'mismatch',agent_role:'manager',task_type:'beacon_snapshot'}),
      task({id:'disabled',agent_enabled:0,status:'queued'}),
      task({id:'failed',status:'failed',last_error_code:'TEST_FAILURE'}),
    ],false,'2026-12-16T10:00:00.000Z');
    expect(report.role_task_mismatches).toBeGreaterThan(0);
    expect(report.items[0].attention_flags).toContain('ROLE_TASK_MISMATCH');
    expect(report.items[1].attention_flags).toContain('AGENT_NOT_ENABLED');
    expect(report.items[2].attention_flags).toContain('TASK_FAILED');
  });

  it('shows missing, pending, failed and self-referential prerequisites to the owner',()=> {
    const report=buildOrbitQueueAudit([
      task({id:'waiting',input_json:JSON.stringify({depends_on:['not-created','still-running','failed-parent']})}),
      task({id:'self',input_json:JSON.stringify({depends_on:['self']})}),
    ],false,'2026-12-16T10:00:00.000Z',[
      {task_id:'waiting',dependency_id:'not-created',dependency_type:'text',prerequisite_status:'missing'},
      {task_id:'waiting',dependency_id:'still-running',dependency_type:'text',prerequisite_status:'running'},
      {task_id:'waiting',dependency_id:'failed-parent',dependency_type:'text',prerequisite_status:'failed'},
      {task_id:'self',dependency_id:'self',dependency_type:'text',prerequisite_status:'queued'},
    ]);
    expect(report.dependency_blocked).toBe(2);
    expect(report.items[0].attention_flags).toContain('DEPENDENCY_BLOCKED');
    expect(report.items[0].dependency_blockers).toEqual([
      {task_id:'not-created',status:'missing',self_reference:false},
      {task_id:'still-running',status:'running',self_reference:false},
      {task_id:'failed-parent',status:'failed',self_reference:false},
    ]);
    expect(report.items[1].attention_flags).toContain('SELF_DEPENDENCY');
  });

  it('flags malformed dependency JSON, non-array declarations and excessive dependency lists',()=> {
    const report=buildOrbitQueueAudit([
      task({id:'bad-json',input_json:'{' }),
      task({id:'non-array',input_json:JSON.stringify({depends_on:'parent'})}),
      task({id:'too-many',input_json:JSON.stringify({depends_on:Array.from({length:11},(_,i)=>'parent-'+i)})}),
      task({id:'bad-entry',input_json:JSON.stringify({depends_on:['good',3]})}),
    ],false,'2026-12-16T10:00:00.000Z');
    expect(report.invalid_dependency_declarations).toBe(4);
    for (const item of report.items) expect(item.attention_flags).toContain('DEPENDENCY_DECLARATION_INVALID');
  });

  it('reports a healthy queued task without false-positive attention flags',()=>{
    const report=buildOrbitQueueAudit([task() ],false,'2026-12-16T10:00:00.000Z');
    expect(report.needs_owner_review).toBe(0);
    expect(report.items[0].attention_flags).toEqual([]);
  });
});
