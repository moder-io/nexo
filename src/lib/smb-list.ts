import type { SmbEntry } from './native-network';

export const entryTypes = ['Todo', 'Carpetas', 'Archivos'] as const;
export type EntryType = typeof entryTypes[number];
export type EntryOrder = 'Nombre' | 'Tamaño';

const names = new Intl.Collator('es', { numeric: true });

export function sortEntries(entries: readonly SmbEntry[], order: EntryOrder, foldersFirst: boolean, reverse = false) {
  const direction = reverse ? -1 : 1;
  return [...entries].sort((a, b) => {
    if (a.directory !== b.directory && (foldersFirst || order === 'Tamaño')) {
      return a.directory === foldersFirst ? -1 : 1;
    }
    if (order === 'Tamaño' && !a.directory && a.size !== b.size) return direction * (b.size - a.size);
    return (order === 'Nombre' ? direction : 1) * names.compare(a.name, b.name);
  });
}

function searchable(name: string) {
  return name.normalize('NFC').toLowerCase().replace(/[áéíóúü]/g, vowel => vowel.normalize('NFD')[0]);
}

export function filterEntries(entries: SmbEntry[], search: string, type: EntryType) {
  const query = searchable(search.trim());
  let bytes = 0;
  let files = 0;
  const visible = entries.filter(entry => {
    if (type !== 'Todo' && entry.directory !== (type === 'Carpetas')) return false;
    if (query && !searchable(entry.name).includes(query)) return false;
    if (!entry.directory) {
      bytes += entry.size;
      files++;
    }
    return true;
  });
  return { visible, bytes, files };
}
