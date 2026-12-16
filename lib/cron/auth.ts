export function cronAuthorized(header: string | null, secret: string | undefined) {
  if (!secret || secret.length < 16) return false;
  return header === `Bearer ${secret}`;
}
