import type { readPiHole } from './network-api';

type Rule = Awaited<ReturnType<typeof readPiHole>>['domains'][number];
export const ruleStates = ['Cualquier estado', 'Activas', 'Desactivadas'] as const;

export function filterRules(rules: readonly Rule[], search: string, type: 'all' | Rule['type'], state: typeof ruleStates[number]) {
  const query = search.trim().toLowerCase();
  return rules.filter(rule =>
    (type === 'all' || rule.type === type)
    && (state === 'Cualquier estado' || rule.enabled === (state === 'Activas'))
    && rule.domain.toLowerCase().includes(query));
}
