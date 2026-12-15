export type WorkspaceRole = 'owner' | 'admin' | 'operator' | 'viewer';
export type WorkspaceCapability = 'business_read' | 'business_write' | 'service_manage' | 'member_manage';

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const grants: Record<WorkspaceRole, WorkspaceCapability[]> = {
  owner: ['business_read', 'business_write', 'service_manage', 'member_manage'],
  admin: ['business_read', 'business_write', 'service_manage'],
  operator: ['business_read', 'business_write'],
  viewer: ['business_read'],
};

export function canAccess(role: WorkspaceRole, capability: WorkspaceCapability): boolean {
  return grants[role].includes(capability);
}
