export function isPontoOnly(roles: string[]) {
  return roles.includes('ponto') && !roles.some(r => ['master', 'admin', 'user'].includes(r));
}

export function canAccessPath(roles: string[], path: string) {
  if (roles.some(r => ['master', 'admin', 'user'].includes(r))) return true;
  return roles.includes('ponto') && path === '/ponto';
}