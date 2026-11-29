type ReadItem = (key: string) => Promise<string | null>;

export const sshIndex = 'nexo.ssh.v2.index';
export const sshKey = (id: string) => id === 'legacy' ? 'nexo.integration.v1.ssh' : 'nexo.ssh.v2.' + id;

export async function readSshIndex(getItem: ReadItem) {
  const index = await getItem(sshIndex);
  const ids: unknown = index ? JSON.parse(index) : ['legacy'];
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !/^(legacy|[1-9][0-9]*)$/.test(id))) {
    throw new Error('Índice SSH no válido.');
  }
  return [...new Set<string>(ids)];
}

export async function loadSsh<T>(getItem: ReadItem, parseProfile: (stored: string) => T) {
  const ids = await readSshIndex(getItem);
  const records = await Promise.allSettled(ids.map(async id => {
    const stored = await getItem(sshKey(id));
    return stored ? { id, profile: parseProfile(stored) } : undefined;
  }));
  return {
    entries: records.flatMap(record => record.status === 'fulfilled' && record.value ? [record.value] : []),
    failed: records.some(record => record.status === 'rejected'),
  };
}
