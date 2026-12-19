export type RateLimitBinding = {
  limit(options: { key: string }): Promise<{ success: boolean }>;
};

/**
 * Cloudflare's Worker Rate Limiting binding is approximate and local to a
 * Cloudflare location. Treat binding outages as fail-open so an unavailable
 * limiter does not take the workspace offline; edge/WAF controls are separate.
 */
export async function isRateLimited(
  binding: RateLimitBinding | undefined,
  key: string,
): Promise<boolean> {
  if (!binding || !key) return false;
  try {
    const result = await binding.limit({ key });
    return result.success !== true;
  } catch {
    return false;
  }
}

/** Build a stable opaque key without retaining a user's email in rate-limit state. */
export async function getIdentityRateLimitKey(userUuid: unknown, normalizedEmail: string): Promise<string> {
  if (typeof userUuid === 'string' && userUuid.trim().length > 0 && userUuid.length <= 128) {
    return 'user:' + userUuid.trim();
  }
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalizedEmail));
    const hex = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
    return 'email:' + hex;
  } catch {
    // The caller treats an empty key as fail-open if crypto is unavailable.
    return '';
  }
}
