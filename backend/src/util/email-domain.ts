export function isAllowedEmailDomain(
  email: string,
  domains: string[],
): boolean {
  const normalizedEmail = email.trim();
  const parts = normalizedEmail.split('@');

  if (
    parts.length !== 2
    || !parts[0]
    || !parts[1]
    || /\s/.test(normalizedEmail)
  ) {
    return false;
  }

  const domain = parts[1].toLowerCase();

  return domains.some(
    (allowedDomain) => allowedDomain.trim().toLowerCase() === domain,
  );
}
