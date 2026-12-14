/* Decodes the `roles` claim from the stored JWT for UI purposes only (e.g. disabling
   a control). The backend's own `require_role` dependency is the actual enforcement
   point; this never verifies the token's signature. */
const decodeRoles = (token: string): string[] => {
  const segments = token.split('.');
  if (segments.length !== 3) return [];
  try {
    const payload = JSON.parse(atob(segments[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Array.isArray(payload.roles) ? payload.roles : [];
  } catch {
    return [];
  }
};

export const useCurrentRole = (): { roles: string[]; isOperator: boolean } => {
  const token = localStorage.getItem('auth-token');
  const roles = token ? decodeRoles(token) : [];
  const normalizedRoles = roles.map((role) => role.toUpperCase());
  return { roles, isOperator: normalizedRoles.includes('OPERATOR') || normalizedRoles.includes('ADMIN') };
};
