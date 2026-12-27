import type { Peer } from './network-api';

export const peerFilters = ['Todos', 'Recientes', 'Sin contacto', 'Pausados'] as const;
export const peerOrders = ['Original', 'Último contacto', 'Más tráfico'] as const;

export function isRecent(peer: Peer, time: number) {
  const age = time - peer.lastHandshake * 1000;
  return !peer.paused && peer.lastHandshake > 0 && age >= 0 && age < 180000;
}

export function listPeers(peers: readonly Peer[], time: number, search: string,
  filter: typeof peerFilters[number], order: typeof peerOrders[number]) {
  const query = search.trim().toLowerCase();
  const matches = peers.filter(peer => {
    if (filter === 'Recientes' && !isRecent(peer, time)) return false;
    if (filter === 'Pausados' && !peer.paused) return false;
    if (filter === 'Sin contacto' && peer.lastHandshake !== 0) return false;
    return !query || [peer.publicKey, peer.endpoint, ...peer.allowedIps].some(value => value?.toLowerCase().includes(query));
  });
  const traffic = (peer: Peer) => peer.receivedBytes + peer.sentBytes;
  if (order === 'Último contacto') matches.sort((a, b) => b.lastHandshake - a.lastHandshake);
  if (order === 'Más tráfico') matches.sort((a, b) => traffic(b) - traffic(a));
  return matches;
}
