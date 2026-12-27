import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Field } from '../../components/field';
import { Button, Confirm, Feedback, Metric, PageHeader, Screen, Section, usePanel, type PendingAction } from '../../components/panel';
import { filterRules, ruleStates } from '../../lib/domain-list';
import { connectionStatus, useIntegrations } from '../../lib/integrations';
import { changeBlocking, editDomain, formatBytes, readPiHole, readPiHoleActivity, readWireGuard, togglePeer, type Peer, type PiHoleActivity, type Profile } from '../../lib/network-api';
import { isRecent, listPeers, peerFilters, peerOrders } from '../../lib/peer-list';
import { refreshAfterChange } from '../../lib/refresh-after-change';
import { useServiceTask } from '../../lib/service-task';

const durations = [5, 15, 30, 60];
const activities: { id: PiHoleActivity; title: string }[] = [
  { id: 'domains', title: 'Dominios' },
  { id: 'blocked', title: 'Bloqueados' },
  { id: 'clients', title: 'Clientes' },
];
const number = (value: number) => value.toLocaleString('es-ES');
const domainFilters = [
  { id: 'all', label: 'Todos' },
  { id: 'allow', label: 'Permitidos' },
  { id: 'deny', label: 'Bloqueados' },
] as const;

function PiHolePanel({ profile }: { profile: Profile }) {
  const { ui } = usePanel();
  const { busy, error, run } = useServiceTask();
  const [data, setData] = useState<Awaited<ReturnType<typeof readPiHole>> | null>(null);
  const [domain, setDomain] = useState('');
  const [domainSearch, setDomainSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState<typeof domainFilters[number]['id']>('all');
  const [limit, setLimit] = useState(20);
  const [minutes, setMinutes] = useState(5);
  const [activity, setActivity] = useState<{ kind: PiHoleActivity; rows: Awaited<ReturnType<typeof readPiHoleActivity>> }>();
  const total = data?.stats.queries?.total ?? 0;
  const blocked = data?.stats.queries?.blocked ?? 0;
  const [pending, setPending] = useState<PendingAction | null>(null);
  const status = data?.blocking.blocking;
  const timer = data?.blocking.timer;
  const [ruleState, setRuleState] = useState<typeof ruleStates[number]>('Cualquier estado');
  const matchingDomains = filterRules(data?.domains ?? [], domainSearch, domainFilter, ruleState);
  const { checks, recordCheck } = useIntegrations();
  const read = useCallback(async () => {
    try {
      const result = await readPiHole(profile);
      recordCheck('pihole', profile, true);
      return result;
    } catch (failure) {
      recordCheck('pihole', profile, false);
      throw failure;
    }
  }, [profile, recordCheck]);
  const refresh = useCallback(async () => {
    setData(await read());
    setActivity(undefined);
  }, [read]);
  useEffect(() => { void run(refresh); }, [refresh, run]);
  const apply = (change: () => Promise<unknown>, onApplied?: () => void) =>
    refreshAfterChange(change, read, setData, () => {
      setData(null);
      setActivity(undefined);
      onApplied?.();
    });
  const edit = (type: 'allow' | 'deny', name = domain, remove = false) => {
    void run(() => apply(() => editDomain(profile, type, name, remove), () => {
      if (!remove) setDomain('');
    }));
  };

  return (
    <View style={ui.card}>
      <Section title="Pi-hole" />
      <Text style={ui.muted}>{connectionStatus(checks.pihole?.profile === profile ? checks.pihole : undefined)}</Text>
      <Feedback text={error} error />
      <Button secondary disabled={busy} onPress={() => void run(refresh)}>
        {busy ? 'Consultando Pi-hole…' : 'Actualizar Pi-hole'}
      </Button>
      {data ? (
        <>
          <Text style={ui.rowTitle}>
            {status === 'enabled' ? 'Bloqueo activo' : status === 'disabled' ? 'Bloqueo pausado' : 'Bloqueo sin estado disponible'}
          </Text>
          {typeof timer === 'number' && timer > 0 ? <Text style={ui.muted}>{Math.ceil(timer)} s hasta reactivar el bloqueo en la última consulta</Text> : null}
          <View style={ui.metrics}>
            <Metric value={number(total)} label="Consultas" />
            <Metric value={number(blocked)} label="Bloqueadas" />
            <Metric value={total ? number(Math.round(blocked / total * 100)) + ' %' : '0 %'} label="Tasa de bloqueo" />
          </View>
          {status === 'enabled' ? (
            <>
              <Text style={ui.rowTitle}>Duración de la pausa</Text>
              <View style={ui.metrics}>
                {durations.map(duration => (
                  <Button key={duration} selected={minutes === duration} secondary={minutes !== duration} disabled={busy}
                    onPress={() => setMinutes(duration)}>{duration + ' min'}</Button>
                ))}
              </View>
              <Button secondary disabled={busy} onPress={() => setPending({
                title: 'Pausar bloqueo durante ' + minutes + ' min',
                detail: 'Pi-hole suspenderá el filtrado DNS hasta que venza el temporizador.',
                execute: () => void run(() => apply(() => changeBlocking(profile, false, minutes * 60))),
              })}>Pausar bloqueo</Button>
            </>
          ) : status === 'disabled' ? (
            <Button disabled={busy} onPress={() => void run(() => apply(() => changeBlocking(profile, true)))}>Reactivar bloqueo</Button>
          ) : null}
          <Section title="Actividad DNS" />
          <View style={ui.metrics}>
            {activities.map(({ id, title }) => (
              <Button key={id} selected={activity?.kind === id} secondary={activity?.kind !== id} disabled={busy}
                onPress={() => void run(async () => {
                  setActivity(undefined);
                  setActivity({ kind: id, rows: await readPiHoleActivity(profile, id) });
                })}>{title}</Button>
            ))}
          </View>
          {activity?.rows.map(row => (
            <View key={row.id} style={ui.row}>
              <Text selectable style={[ui.rowTitle, ui.rowBody]}>{row.label}</Text>
              <Text style={ui.muted}>{number(row.count)}</Text>
            </View>
          ))}
          {activity && !activity.rows.length ? <Text style={ui.muted}>Sin resultados para esta consulta.</Text> : null}
          <Section title="Dominios exactos" detail={matchingDomains.length === data.domains.length
            ? String(data.domains.length) : matchingDomains.length + ' de ' + data.domains.length} />
          <Field label="Dominio" value={domain} onChangeText={setDomain} placeholder="ejemplo.com" editable={!busy} />
          <Button secondary disabled={busy || !domain.trim()} onPress={() => edit('allow')}>Permitir dominio</Button>
          <Button secondary disabled={busy || !domain.trim()} onPress={() => edit('deny')}>Bloquear dominio</Button>
          {data.domains.length > 0 ? (
            <>
              <Field label="Buscar reglas" value={domainSearch} placeholder="Nombre del dominio"
                onChangeText={value => { setDomainSearch(value); setLimit(20); }} />
              <View style={ui.metrics}>
                {domainFilters.map(({ id, label }) => (
                  <Button key={id} selected={id === domainFilter} secondary={id !== domainFilter}
                    onPress={() => { setDomainFilter(id); setLimit(20); }}>{label}</Button>
                ))}
              </View>
              <View style={ui.metrics}>
                {ruleStates.map(state => (
                  <Button key={state} selected={state === ruleState} secondary={state !== ruleState}
                    onPress={() => { setRuleState(state); setLimit(20); }}>{state}</Button>
                ))}
              </View>
              {domainSearch || domainFilter !== 'all' || ruleState !== 'Cualquier estado' ? (
                <Button secondary onPress={() => {
                  setDomainSearch('');
                  setDomainFilter('all');
                  setRuleState('Cualquier estado');
                  setLimit(20);
                }}>Limpiar filtros de reglas</Button>
              ) : null}
            </>
          ) : null}
          {!matchingDomains.length ? (
            <Text style={ui.muted}>{data.domains.length ? 'Ninguna regla coincide.' : 'No hay reglas de dominio.'}</Text>
          ) : null}
          {matchingDomains.slice(0, limit).map(rule => (
            <View key={rule.type + ':' + rule.domain} style={ui.row}>
              <View style={ui.rowBody}>
                <Text selectable style={ui.rowTitle}>{rule.domain}</Text>
                <Text style={ui.muted}>{rule.type === 'allow' ? 'Permitido' : 'Bloqueado'}{rule.enabled === false ? ' · desactivado' : ''}</Text>
              </View>
              {rule.readonly ? null : (
                <Button secondary disabled={busy} onPress={() => setPending({
                  title: 'Quitar regla',
                  detail: rule.domain + (rule.type === 'allow' ? ' · Permitido' : ' · Bloqueado'),
                  execute: () => edit(rule.type, rule.domain, true),
                })}>Quitar</Button>
              )}
            </View>
          ))}
          {matchingDomains.length > limit ? <Button secondary onPress={() => setLimit(value => value + 20)}>Mostrar más</Button> : null}
        </>
      ) : null}
      <Confirm pending={pending} onClose={() => setPending(null)} />
    </View>
  );
}

function WireGuardPanel({ profile }: { profile: Profile }) {
  const { ui } = usePanel();
  const { busy, error, run } = useServiceTask();
  const [snapshot, setSnapshot] = useState<{ data: Awaited<ReturnType<typeof readWireGuard>>; time: number }>();
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [filter, setFilter] = useState<typeof peerFilters[number]>('Todos');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(20);
  const peers = snapshot?.data.peers ?? [];
  const [order, setOrder] = useState<typeof peerOrders[number]>('Original');
  const time = snapshot?.time ?? 0;
  const recent = (peer: Peer) => isRecent(peer, time);
  const matches = listPeers(peers, time, search, filter, order);
  const received = peers.reduce((total, peer) => total + peer.receivedBytes, 0);
  const sent = peers.reduce((total, peer) => total + peer.sentBytes, 0);

  const { checks, recordCheck } = useIntegrations();
  const read = useCallback(async () => {
    try {
      const result = await readWireGuard(profile);
      recordCheck('wireguard', profile, true);
      return result;
    } catch (failure) {
      recordCheck('wireguard', profile, false);
      throw failure;
    }
  }, [profile, recordCheck]);
  const show = useCallback((data: Awaited<ReturnType<typeof read>>) => setSnapshot({ data, time: Date.now() }), []);
  const refresh = useCallback(async () => show(await read()), [read, show]);
  useEffect(() => { void run(refresh); }, [refresh, run]);

  return (
    <View style={ui.card}>
      <Section title="WireGuard" detail={snapshot?.data.interface} />
      <Text style={ui.muted}>{connectionStatus(checks.wireguard?.profile === profile ? checks.wireguard : undefined)}</Text>
      <Feedback text={error} error />
      <Button secondary disabled={busy} onPress={() => void run(refresh)}>
        {busy ? 'Consultando WireGuard…' : 'Actualizar WireGuard'}
      </Button>
      {snapshot ? (
        <>
          <View style={ui.metrics}>
            <Metric value={String(peers.length)} label="Clientes" />
            <Metric value={String(peers.filter(recent).length)} label="Contacto < 3 min" />
            <Metric value={String(peers.filter(peer => peer.paused).length)} label="Pausados" />
            <Metric value={formatBytes(received)} label="Recibido" />
            <Metric value={formatBytes(sent)} label="Enviado" />
          </View>
          {peers.length ? (
            <>
              <Field label="Buscar cliente" value={search} onChangeText={value => { setSearch(value); setLimit(20); }}
                placeholder="Red, endpoint o clave pública" />
              <View style={ui.metrics}>
                {peerFilters.map(item => (
                  <Button key={item} selected={item === filter} secondary={item !== filter} onPress={() => { setFilter(item); setLimit(20); }}>{item}</Button>
                ))}
              </View>
              <Text style={ui.rowTitle}>Orden de clientes</Text>
              <View style={ui.metrics}>
                {peerOrders.map(item => (
                  <Button key={item} selected={item === order} secondary={item !== order} onPress={() => { setOrder(item); setLimit(20); }}>{item}</Button>
                ))}
              </View>
              <Text style={ui.muted}>{matches.length} de {peers.length} clientes · Consulta de las {new Date(time).toLocaleTimeString('es-ES')}</Text>
              {search || filter !== 'Todos' || order !== 'Original' ? (
                <Button secondary onPress={() => {
                  setSearch('');
                  setFilter('Todos');
                  setOrder('Original');
                  setLimit(20);
                }}>Restablecer lista</Button>
              ) : null}
            </>
          ) : null}
          {!matches.length ? <Text style={ui.muted}>{peers.length ? 'Ningún cliente coincide.' : 'La interfaz no tiene clientes.'}</Text> : null}
        </>
      ) : null}
      {matches.slice(0, limit).map(peer => (
        <View key={peer.publicKey} style={ui.card}>
          <Section title={peer.allowedIps.join(', ') || 'Cliente sin redes asignadas'}
            detail={peer.paused ? 'Pausado' : recent(peer) ? 'Contacto reciente' : undefined} />
          <Text selectable style={ui.muted}>{peer.publicKey}</Text>
          {peer.endpoint ? <Text selectable style={ui.muted}>{'Endpoint · ' + peer.endpoint}</Text> : null}
          {peer.keepaliveSeconds ? <Text style={ui.muted}>{'Keepalive · ' + peer.keepaliveSeconds + ' s'}</Text> : null}
          <Text style={ui.muted}>
            {peer.lastHandshake > 0 ? 'Último contacto · ' + new Date(peer.lastHandshake * 1000).toLocaleString('es-ES') : 'Sin contacto registrado'}
          </Text>
          <Text style={ui.muted}>{'Recibido ' + formatBytes(peer.receivedBytes) + ' · Enviado ' + formatBytes(peer.sentBytes)}</Text>
          {peer.paused || peer.allowedIps.length ? (
            <Button secondary disabled={busy} onPress={() => setPending({
              title: peer.paused ? 'Reanudar tráfico' : 'Pausar tráfico',
              detail: (peer.allowedIps.join(', ') || peer.publicKey) + '\n\n' + (peer.paused
                ? 'Se restaurarán las redes de este cliente.'
                : 'Si usas este túnel para acceder a la Raspberry, podrías perder el acceso desde el móvil.'),
              execute: () => void run(() => refreshAfterChange(() => togglePeer(profile, peer), read, show, () => setSnapshot(undefined))),
            })}>{peer.paused ? 'Reanudar tráfico' : 'Pausar tráfico'}</Button>
          ) : null}
        </View>
      ))}
      {matches.length > limit ? <Button secondary onPress={() => setLimit(value => value + 20)}>Mostrar más</Button> : null}
      <Confirm pending={pending} onClose={() => setPending(null)} />
    </View>
  );
}

export default function Red() {
  const { ui } = usePanel();
  const router = useRouter();
  const { profiles, ready } = useIntegrations();
  return (
    <Screen>
      <PageHeader title="Red" icon="lan" />
      {profiles.pihole ? <PiHolePanel key={profiles.pihole.host} profile={profiles.pihole} /> : (
        <View style={ui.card}>
          <Section title="Pi-hole" />
          <Text style={ui.muted}>Consulta el filtrado DNS y gestiona los dominios permitidos y bloqueados.</Text>
          <Button secondary disabled={!ready} onPress={() => router.push({ pathname: '/conexion', params: { service: 'pihole' } })}>Configurar Pi-hole</Button>
        </View>
      )}
      {profiles.wireguard ? <WireGuardPanel key={profiles.wireguard.host} profile={profiles.wireguard} /> : (
        <View style={ui.card}>
          <Section title="WireGuard" />
          <Text style={ui.muted}>Consulta clientes, tráfico y último contacto de tu túnel.</Text>
          <Button secondary disabled={!ready} onPress={() => router.push({ pathname: '/conexion', params: { service: 'wireguard' } })}>Configurar WireGuard</Button>
        </View>
      )}
    </Screen>
  );
}
