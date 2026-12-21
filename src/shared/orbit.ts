import { isAllowedAgentTask } from './taskPolicy';

export type OrbitTaskSnapshot = {
  id: string;
  agent_id: string;
  agent_name: string;
  agent_role: string;
  agent_enabled: number;
  agent_status: string;
  task_type: string;
  status: string;
  run_after: string;
  lease_until: string | null;
  claim_token: string | null;
  attempts: number;
  last_error_code: string | null;
  input_json?: string;
};

export type OrbitDependencySnapshot = {
  task_id: string;
  dependency_id: string;
  dependency_type: string;
  prerequisite_status: string;
};

function parseDependencies(inputJson: string | undefined): { ids: string[]; error: string | null } {
  if (inputJson === undefined) return { ids: [], error: null };
  let input: unknown;
  try { input = JSON.parse(inputJson); } catch { return { ids: [], error: 'INVALID_TASK_INPUT_JSON' }; }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ids: [], error: 'TASK_INPUT_MUST_BE_OBJECT' };
  }
  if (!Object.prototype.hasOwnProperty.call(input, 'depends_on')) return { ids: [], error: null };
  const value = (input as Record<string, unknown>).depends_on;
  if (!Array.isArray(value)) return { ids: [], error: 'DEPENDS_ON_MUST_BE_ARRAY' };
  if (value.length > 10) return { ids: value.filter((item): item is string => typeof item === 'string').slice(0, 10), error: 'TOO_MANY_DEPENDENCIES' };
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !item.trim() || item.trim() !== item || item.length > 128) {
      return { ids, error: 'INVALID_DEPENDENCY_ID' };
    }
    ids.push(item);
  }
  return { ids, error: null };
}

export function buildOrbitQueueAudit(
  tasks:OrbitTaskSnapshot[],
  globallyPaused:boolean,
  generatedAt:string,
  dependencySnapshots: OrbitDependencySnapshot[] = [],
) {
  const now=Date.parse(generatedAt);
  const items=tasks.map(task=>{
    const roleTaskAllowed=isAllowedAgentTask(task.agent_role,task.task_type);
    const leaseExpired=task.status==='running' && !!task.lease_until &&
      Number.isFinite(Date.parse(task.lease_until)) && Date.parse(task.lease_until)<=now;
    const runningClaimIncomplete=task.status==='running' && (!task.claim_token || !task.lease_until);
    const queuedWhilePaused=globallyPaused && ['queued','running'].includes(task.status);
    const queuedForDisabledAgent=['queued','running'].includes(task.status) &&
      (task.agent_enabled!==1 || ['paused','disabled'].includes(task.agent_status.toLowerCase()));
    const flags:string[]=[];
    const parsedDependencies = parseDependencies(task.input_json);
    const observedDependencies = dependencySnapshots.filter(item => item.task_id === task.id);
    const dependencyById = new Map(observedDependencies.map(item => [item.dependency_id, item]));
    const blockedDependencies = parsedDependencies.ids.slice(0, 10).map(dependencyId => {
      const observed = dependencyById.get(dependencyId);
      return {
        task_id: dependencyId,
        status: observed?.prerequisite_status || 'missing',
        self_reference: dependencyId === task.id,
      };
    }).filter(item => item.status !== 'succeeded');
    const invalidDependencyType = observedDependencies.some(item => item.dependency_type !== 'text');
    const dependencyValidationError = parsedDependencies.error || (invalidDependencyType ? 'INVALID_DEPENDENCY_ID' : null);
    if(dependencyValidationError) flags.push('DEPENDENCY_DECLARATION_INVALID');
    if(blockedDependencies.length) flags.push('DEPENDENCY_BLOCKED');
    if(blockedDependencies.some(item => item.self_reference)) flags.push('SELF_DEPENDENCY');
    if(!roleTaskAllowed) flags.push('ROLE_TASK_MISMATCH');
    if(leaseExpired) flags.push('LEASE_EXPIRED');
    if(runningClaimIncomplete) flags.push('RUNNING_CLAIM_INCOMPLETE');
    if(queuedWhilePaused) flags.push('GLOBAL_PAUSE_ACTIVE');
    if(queuedForDisabledAgent) flags.push('AGENT_NOT_ENABLED');
    if(task.status==='failed') flags.push('TASK_FAILED');
    return {
      task_id:task.id,
      agent_id:task.agent_id,
      agent_name:task.agent_name,
      agent_role:task.agent_role,
      task_type:task.task_type,
      status:task.status,
      run_after:task.run_after,
      lease_until:task.lease_until,
      attempts:task.attempts,
      last_error_code:task.last_error_code,
      attention_flags:flags,
      dependency_blockers:blockedDependencies,
      dependency_validation_error:dependencyValidationError,
      needs_owner_review:flags.length>0,
    };
  });
  return {
    agent:'ORBIT',
    mode:'read_only',
    generated_at:generatedAt,
    globally_paused:globallyPaused,
    total:items.length,
    queued:items.filter(item=>item.status==='queued').length,
    running:items.filter(item=>item.status==='running').length,
    failed:items.filter(item=>item.status==='failed').length,
    needs_owner_review:items.filter(item=>item.needs_owner_review).length,
    expired_leases:items.filter(item=>item.attention_flags.includes('LEASE_EXPIRED')).length,
    role_task_mismatches:items.filter(item=>item.attention_flags.includes('ROLE_TASK_MISMATCH')).length,
    dependency_blocked:items.filter(item=>item.attention_flags.includes('DEPENDENCY_BLOCKED')).length,
    invalid_dependency_declarations:items.filter(item=>item.attention_flags.includes('DEPENDENCY_DECLARATION_INVALID')).length,
    items,
    notes:[
      'This task reads scheduler state only; it does not claim, enqueue, retry, repair or cancel any task.',
      'Global pause and disabled-agent flags take precedence over every queued/running task.',
      'All attention flags are diagnostic and require a human owner review; no automatic remediation is performed.',
    ],
  };
}
