const DISALLOWED_SUFFIXES = ['.localhost', '.local', '.internal', '.test', '.invalid', '.example', '.onion', '.arpa', '.alt'];

function isIpLiteral(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host.includes(':')) return true;
  if (/^\d+(?:\.\d+){0,3}$/.test(host)) return true;
  return false;
}

/**
 * Accept syntactically valid public DNS hostnames only.
 * This is a hostname-shape check, not a DNS lookup or proof that a host is reachable.
 */
export function isPublicHostname(hostname: string): boolean {
  if (typeof hostname !== 'string') return false;
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || !host.includes('.') || isIpLiteral(host)) return false;
  if (host === 'localhost' || DISALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  const labels = host.split('.');
  if (host.length > 253 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  // Public DNS hostnames must end in a named (not numeric-only) top-level label.
  return /[a-z]/.test(labels[labels.length - 1]);
}
