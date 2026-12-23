/**
 * Normalize a phone route to digits only after strict syntax validation.
 * Accepts common international formatting and rejects misplaced/repeated plus signs.
 */
export function normalizePhoneRoute(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const phone = value.normalize('NFKC').trim();
  if (phone.length < 7 || phone.length > 40 || !/^[+0-9()\\s.-]+$/.test(phone)) return null;

  const plusCount = (phone.match(/\\+/g) || []).length;
  if (plusCount > 1 || (plusCount === 1 && !phone.startsWith('+'))) return null;
  if (!/\\d$/.test(phone)) return null;

  const openCount = (phone.match(/\\(/g) || []).length;
  const closeCount = (phone.match(/\\)/g) || []).length;
  if (openCount !== closeCount || openCount > 1) return null;
  if (openCount === 1) {
    const openAt = phone.indexOf('(');
    const closeAt = phone.indexOf(')');
    if (openAt >= closeAt || !/\\d/.test(phone.slice(openAt + 1, closeAt))) return null;
  }

  const digits = phone.replace(/\\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}
