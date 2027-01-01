export type TaskSummaryInput = { task_type:string; status:string; output_json:string|null };
function safeCount(value:unknown):number { const number=typeof value==='number'?value:Number(value); return Number.isFinite(number)&&number>0?Math.min(999999,Math.floor(number)):0; }
/** Bounded task-type summary. Arbitrary customer text and error messages are never returned. */
export function summarizeAgentTask(task:TaskSummaryInput):string {
 if(task.status==='running') return 'Executing internal task…';
 if(task.status==='queued') return 'Waiting in the scheduler queue';
 if(task.status==='cancelled') return 'Cancelled by workspace safety control';
 if(task.status==='failed') return 'Task failed · owner review required';
 if(!task.output_json) return task.status==='succeeded'?'Internal task completed':'No task result saved';
 let value:Record<string,unknown>;
 try { const parsed:unknown=JSON.parse(task.output_json); if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) return 'Task result could not be summarized'; value=parsed as Record<string,unknown>; } catch { return 'Task result could not be summarized'; }
 const n=(key:string)=>safeCount(value[key]);
 switch(task.task_type) {
 case 'orbit_queue_audit': return n('needs_owner_review')+' owner review · '+n('expired_leases')+' expired leases · '+n('role_task_mismatches')+' role mismatches';
 case 'echo_draft_digest': return n('total')+' internal drafts · permission-gated · not sent';
 case 'lens_evidence_digest': return n('owner_reviewed')+' owner-reviewed · '+n('rejected')+' rejected · '+n('unverified')+' unverified';
 case 'scout_source_readiness_digest': return n('approved_automation_ready')+' automation-ready · '+n('approved_manual_only')+' manual-only · '+n('under_review')+' under review';
 case 'studio_readiness_digest': return n('owner_review_candidates')+' owner review · '+n('needs_scope_clarification')+' clarification · '+n('blocked_no_active_package')+' no package';
 case 'signal_review_digest': return n('consistent')+' consistent · '+n('needs_manual_review')+' manual review · '+n('incomplete_evidence')+' incomplete';
 case 'pulse_digest': return n('overdue')+' overdue · '+n('due_today')+' due today · '+n('upcoming')+' upcoming';
 case 'relay_handover_digest': return n('total')+' open inbound handovers · human review required';
 case 'closer_digest': return n('total')+' saved discovery summaries · no proposals created';
 case 'beacon_snapshot': { const b=value.businesses&&typeof value.businesses==='object'?(value.businesses as Record<string,unknown>).total:0; const a=value.agents&&typeof value.agents==='object'?(value.agents as Record<string,unknown>).enabled:0; return safeCount(b)+' businesses · '+safeCount(a)+' enabled agents · read-only'; }
 default: return 'Internal task result saved';
 }
}