import type { Profile } from './network-api';

function normalize(value: string) {
  return value.normalize('NFC').toLowerCase().replace(/[áéíóúü]/g, vowel => vowel.normalize('NFD')[0]);
}

const names = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

export function listServers<T extends { profile: Profile }>(servers: readonly T[], search: string, alphabetical: boolean) {
  const terms = normalize(search.trim()).split(/\s+/);
  const matches = servers.filter(({ profile: { name, host, user, port } }) => {
    const text = normalize([name, user, host, port].join(' '));
    return terms.every(term => text.includes(term));
  });
  if (alphabetical) matches.sort(({ profile: a }, { profile: b }) => names.compare(a.name || a.host, b.name || b.host));
  return matches;
}
