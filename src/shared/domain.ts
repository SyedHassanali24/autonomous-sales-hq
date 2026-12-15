export const AGENT_ROLES = [
  'ORBIT', 'SCOUT', 'LENS', 'SIGNAL', 'ECHO',
  'RELAY', 'CLOSER', 'PULSE', 'STUDIO', 'BEACON',
] as const;

export type AgentName = (typeof AGENT_ROLES)[number];

export interface LeadSignals {
  needFit: number;
  businessPotential: number;
  digitalGap: number;
  contactability: number;
  marketFit: number;
}

export type LeadStage =
  | 'new' | 'researched' | 'qualified' | 'approval'
  | 'contacted' | 'interested' | 'proposal' | 'won'
  | 'lost' | 'suppressed';