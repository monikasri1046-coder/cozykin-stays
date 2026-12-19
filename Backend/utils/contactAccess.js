// In addition to the route-specific permission, require explicit phone access.
export function canViewPhones(user) {
  return (
    user?.role === 'superadmin' ||
    (user?.role === 'admin' &&
      Array.isArray(user.adminPermissions) &&
      user.adminPermissions.some((p) => p === '*' || p === 'phones'))
  );
}
export function privateContacts(user, rows) {
  if (canViewPhones(user)) return rows;
  return rows.map(({ mobile, phone, normalized_mobile, ...safe }) => safe);
}
