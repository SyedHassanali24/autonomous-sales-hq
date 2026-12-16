export type WorkspaceRole = 'owner' | 'admin' | 'operator' | 'viewer';

/**
 * The Harbour Table concept demo is an owner-review surface, not a team module.
 * Treat missing or unknown roles as denied.
 */
export function canViewDemoLab(role: WorkspaceRole | null | undefined): boolean {
  return role === 'owner';
}
