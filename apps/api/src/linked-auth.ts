import { z } from 'zod';

const principal = z.object({
  userId: z.string().min(1).max(256),
  userRoles: z.array(z.string().max(100)).max(32),
});

export function linkedReviewer(headers: Headers) {
  const value = headers.get('x-ms-client-principal');
  if (!value || value.length > 8192 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  try {
    const data = principal.safeParse(JSON.parse(Buffer.from(value, 'base64').toString('utf8')));
    return (
      data.success &&
      ['authenticated', 'aerosathi-reviewer'].every((role) => data.data.userRoles.includes(role))
    );
  } catch {
    return false;
  }
}

// Enable only when Azure App Service Authentication rejects traffic outside the linked SWA.
const trustLinkedSwa = process.env.AEROSATHI_TRUST_LINKED_SWA === 'true';
export const protectedAuthLevel = trustLinkedSwa ? 'anonymous' : 'function';
export const mayUseProtectedRoute = (headers: Headers) =>
  !trustLinkedSwa || linkedReviewer(headers);
