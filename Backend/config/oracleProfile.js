export function oracleProfile(values) {
  const profile = values.ORACLE_PROFILE?.trim().toLowerCase() || 'legacy';
  if (!['legacy', 'local', 'docker'].includes(profile)) {
    throw Error('ORACLE_PROFILE must be local, docker or legacy.');
  }
  const prefix = profile === 'legacy' ? 'ORACLE_' : 'ORACLE_' + profile.toUpperCase() + '_';
  const user = values[prefix + 'USER']?.trim();
  const connectString = values[prefix + 'CONNECT_STRING']?.trim();
  const password = values[prefix + 'PASSWORD'];
  if (profile !== 'legacy' && (!user || !connectString)) {
    throw Error('Configure ' + prefix + 'USER and ' + prefix + 'CONNECT_STRING in Backend/.env');
  }
  return {
    profile,
    user: user || 'cozykin_stays',
    password: password || '',
    connectString: connectString || 'localhost:1521/XEPDB1',
  };
}

export function requirePassword(oracle) {
  if (!oracle.password) {
    const prefix = oracle.profile === 'legacy' ? '' : oracle.profile.toUpperCase() + '_';
    throw Error('Set ORACLE_' + prefix + 'PASSWORD in Backend/.env');
  }
}
