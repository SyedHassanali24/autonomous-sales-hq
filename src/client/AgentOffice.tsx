import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  getAgentOfficeStatus,
  isAgentOfficeSnapshotFresh,
  buildOfficeTravelPath,
  type AgentOfficeAgent,
  type AgentOfficeTask,
} from './agentOfficeModel';

type Props = {
  agents: AgentOfficeAgent[];
  tasks: AgentOfficeTask[];
  globallyPaused: boolean;
  lastUpdated: string;
};

const ROLE_ACCENTS: Record<string, string> = {
  ORBIT: '#9b8cff',
  SCOUT: '#55c9a5',
  LENS: '#6da9ff',
  SIGNAL: '#e7bd64',
  ECHO: '#e88eb1',
  RELAY: '#55c9c0',
  CLOSER: '#f19a6d',
  PULSE: '#a7c96f',
  STUDIO: '#c28bea',
  BEACON: '#83a9d6',
};

const FALLBACK_ACCENTS = [
  '#9b8cff', '#55c9a5', '#6da9ff', '#e7bd64', '#e88eb1',
  '#55c9c0', '#f19a6d', '#a7c96f', '#c28bea', '#83a9d6',
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : (parts[0]?.slice(0, 2) || 'AI').toUpperCase();
}

function agentAccent(name: string, index: number): string {
  return ROLE_ACCENTS[name.toUpperCase()] ?? FALLBACK_ACCENTS[index % FALLBACK_ACCENTS.length];
}

function formatUpdatedAt(value: string): string {
  if (!value) return 'Waiting for first sync';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Sync time unavailable';
  return date.toLocaleTimeString('en-PK', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function AgentOffice({ agents, tasks, globallyPaused, lastUpdated }: Props) {
  const [syncNow, setSyncNow] = useState(() => Date.now());
  const floorRef=useRef<HTMLDivElement>(null);
  const hubRef=useRef<HTMLDivElement>(null);
  const stationRefs=useRef(new Map<string,HTMLElement>());
  const [floorSize,setFloorSize]=useState({width:0,height:0});
  const [travelPaths,setTravelPaths]=useState<{id:string;name:string;accent:string;path:string;phase:'outbound'|'return'}[]>([]);

  useEffect(() => {
    const interval = window.setInterval(() => setSyncNow(Date.now()), 5000);
    return () => window.clearInterval(interval);
  }, []);

  const syncFresh = isAgentOfficeSnapshotFresh(lastUpdated, syncNow);
  const orderedAgents = [...agents].sort((a, b) => a.name.localeCompare(b.name));
  const leftAgents = orderedAgents.slice(0, Math.ceil(orderedAgents.length / 2));
  const rightAgents = orderedAgents.slice(Math.ceil(orderedAgents.length / 2));

  const states = orderedAgents.map((agent) => getAgentOfficeStatus(agent, tasks, globallyPaused, syncFresh, syncNow));
  const agentIdentity=orderedAgents.map(agent=>agent.id).join('|');

  useEffect(()=>{
    const floor=floorRef.current, hub=hubRef.current;
    if(!floor||!hub) return;
    let frame=0;
    const measure=()=>{
      const floorRect=floor.getBoundingClientRect(), hubRect=hub.getBoundingClientRect();
      const next=orderedAgents.flatMap((agent,index)=>{
        const station=stationRefs.current.get(agent.id);
        const state=getAgentOfficeStatus(agent,tasks,globallyPaused,syncFresh,syncNow);
        if(!station||!state.moving) return [];
        const rect=station.getBoundingClientRect();
        const path=buildOfficeTravelPath({x:rect.left-floorRect.left,y:rect.top-floorRect.top,width:rect.width,height:rect.height},{x:hubRect.left-floorRect.left,y:hubRect.top-floorRect.top,width:hubRect.width,height:hubRect.height});
        return [{id:agent.id,name:agent.name,accent:agentAccent(agent.name,index),path,phase:state.kind==='returning'?'return' as const:'outbound' as const}];
      });
      setFloorSize({width:floorRect.width,height:floorRect.height});
      setTravelPaths(next);
    };
    const scheduleMeasure=()=>{if(frame) cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
    measure();
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(scheduleMeasure):null;
    observer?.observe(floor); observer?.observe(hub); stationRefs.current.forEach(node=>observer?.observe(node));
    window.addEventListener('resize',scheduleMeasure);
    return ()=>{if(frame) cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener('resize',scheduleMeasure);};
  },[agentIdentity,tasks,globallyPaused,agents,syncFresh,syncNow]);
  const working = states.filter((state) => state.kind === 'working').length;
  const returning = states.filter((state) => state.kind === 'returning').length;
  const queued = states.filter((state) => state.kind === 'queued').length;
  const paused = states.filter((state) => state.kind === 'paused').length;
  const heartbeats = states.filter((state) => state.kind === 'heartbeat').length;
  const blocked = states.filter((state) => state.kind === 'blocked').length;
  const stale = states.filter((state) => state.kind === 'stale').length;

  function renderAgent(agent: AgentOfficeAgent, index: number, side: 'left' | 'right') {
    const state = getAgentOfficeStatus(agent, tasks, globallyPaused, syncFresh, syncNow);
    const accent = agentAccent(agent.name, index);
    const style = { '--office-accent': accent } as CSSProperties;

    return (
      <article
        className={`office-station office-station--${state.kind} office-station--${side}`}
        style={style}
        key={agent.id}
        ref={(node)=>{if(node) stationRefs.current.set(agent.id,node);else stationRefs.current.delete(agent.id);}}
        role="listitem"
        aria-label={`${agent.name}, ${state.label.toLowerCase()}`}
      >
        <div className="office-station-main">
          <div className="office-avatar" aria-hidden="true">
            <span>{initials(agent.name)}</span>
            <i />
          </div>
          <div className="office-agent-copy">
            <strong>{agent.name}</strong>
            <span>{agent.role.replaceAll('_', ' ')}</span>
          </div>
          <span className={`office-state office-state--${state.kind}`}>{state.label}</span>
        </div>
        <div className={`office-motion-track ${state.moving ? 'is-moving' : ''}`} aria-hidden="true"><span /></div>
        <div className="office-station-foot">
          <span>
            {state.kind === 'working'
              ? 'Moving to shared work table'
              : state.kind === 'returning'
                ? 'Task completed · returning to desk'
                : state.kind === 'heartbeat'
                  ? 'Dry-run heartbeat only'
                  : state.kind === 'queued'
                ? 'Waiting in task queue'
                : state.kind === 'paused'
                  ? state.reason === 'global_pause' ? 'Global safety pause' : 'Role is disabled'
                  : state.kind === 'blocked'
                    ? 'Role/task mismatch · stationary'
                    : state.kind === 'stale'
                      ? 'Snapshot expired · marker frozen'
                      : 'At assigned desk'}
          </span>
          {state.task && <small>{state.task.task_type.replaceAll('_', ' ')}</small>}
        </div>
      </article>
    );
  }

  return (
    <article className="panel agent-office-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">SHARED FLOOR · LIVE STATUS</div>
          <h2>Agent Office</h2>
          <p className="panel-subtitle">
            One shared room for every role, with task activity read directly from the scheduler.
          </p>
        </div>
        <div className="office-live-meta">
          <span className={`office-live-pill ${syncFresh ? '' : 'is-stale'}`} aria-live="polite" aria-atomic="true"><i /> {syncFresh ? 'LIVE · 5 SEC' : 'SYNC STALE'}</span>
          <small>Last sync {formatUpdatedAt(lastUpdated)}</small>
        </div>
      </div>

      <div className="office-floor" ref={floorRef} role="group" aria-label="Shared agent office floor">
        <svg className="office-route-layer" width={floorSize.width} height={floorSize.height} viewBox={`0 0 ${floorSize.width} ${floorSize.height}`} aria-hidden="true">
          {syncFresh && !globallyPaused && travelPaths.map(route=><g key={route.id+'-'+route.phase}>
            <path d={route.path} fill="none" stroke={route.accent} strokeWidth="2" strokeDasharray="5 7" strokeOpacity="0.42" />
            <g className="office-route-traveller">
              <circle r="13" fill={route.accent} fillOpacity="0.20" stroke={route.accent} strokeWidth="1.5" />
              <text textAnchor="middle" dominantBaseline="central" fill={route.accent} fontSize="8" fontWeight="800">{initials(route.name)}</text>
              <animateMotion
                path={route.path}
                dur={route.phase==='return'?'1.8s':'2.8s'}
                repeatCount="1"
                fill="freeze"
                rotate="auto"
                keyPoints={route.phase==='return'?'1;0':undefined}
                keyTimes={route.phase==='return'?'0;1':undefined}
                calcMode="linear"
              />
            </g>
          </g>)}
        </svg>
        <div className="office-desk-column" role="list" aria-label="Left office desks">
          {leftAgents.map((agent, index) => renderAgent(agent, index, 'left'))}
        </div>

        <div className="office-shared-area" role="group" aria-label="Shared work table">
          <div className="office-hub" ref={hubRef}>
            <div className="office-hub-icon"><span /></div>
            <div className="eyebrow">SHARED WORK TABLE</div>
            <strong>Operations Hub</strong>
            <p>Task handoff area</p>
            <div className="office-hub-metrics">
              <div><b>{working}</b><span>WORKING</span></div>
              <div><b>{queued}</b><span>QUEUED</span></div>
              <div><b>{paused}</b><span>PAUSED</span></div>
              <div><b>{heartbeats}</b><span>HEARTBEATS</span></div>
              <div><b>{blocked}</b><span>BLOCKED</span></div>
              <div><b>{stale}</b><span>STALE</span></div>
            </div>
            <div className={`office-hub-state ${globallyPaused ? 'is-paused' : ''}`}>
              {globallyPaused ? 'GLOBAL PAUSE IS ON' : 'SCHEDULER MONITORING'}
            </div>
          </div>
          <div className="office-floor-note">
            <span className="office-floor-note-dot" />
            {!syncFresh
              ? 'Snapshot is stale; every agent marker and route is frozen until fresh data arrives.'
              : returning > 0
              ? 'A recently completed role-specific task is returning to its assigned desk.'
              : working > 0
                ? 'A role-specific internal task is in progress.'
              : globallyPaused
                ? 'All agent movement is stopped while the safety pause is active.'
                : blocked > 0
                  ? 'A role/task mismatch was detected. The affected marker stays stationary.'
                  : 'No agent currently has a running task.'}
          </div>
        </div>

        <div className="office-desk-column" role="list" aria-label="Right office desks">
          {rightAgents.map((agent, index) => renderAgent(agent, index + leftAgents.length, 'right'))}
        </div>
      </div>

      <div className="office-legend" role="group" aria-label="Agent status legend">
        <span><i className="office-legend-dot working" /> Working</span>
        <span><i className="office-legend-dot heartbeat" /> Heartbeat only</span>
        <span><i className="office-legend-dot queued" /> Queued</span>
        <span><i className="office-legend-dot paused" /> Paused</span>
        <span><i className="office-legend-dot blocked" /> Blocked</span>
        <span><i className="office-legend-dot stale" /> Sync stale</span>
        <span><i className="office-legend-dot standby" /> Standby</span>
      </div>
      <p className="office-footnote">
        Read-only visualization. Running role-matched tasks travel once from desk to the shared table; recent successful completions return once to their assigned desk.
        Dry-run heartbeats remain stationary; failed tasks, paused roles and stale snapshots are never animated, and no customer-facing activity is implied.
      </p>
    </article>
  );
}
