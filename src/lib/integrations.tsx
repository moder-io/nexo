import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { readPiHole, readWireGuard, serviceNames, validateProfile, type Profile, type Service } from './network-api';
import { nativeNetwork } from './native-network';

const storageKey = (service: Service) => 'nexo.integration.v1.' + service;
type StandardService = Exclude<Service, 'ssh'>;
type SavedSsh = { id: string; profile: Profile };
const services = (Object.keys(serviceNames) as Service[]).filter((service): service is StandardService => service !== 'ssh');
const sshIndex = 'nexo.ssh.v2.index';
const sshKey = (id: string) => id === 'legacy' ? storageKey('ssh') : 'nexo.ssh.v2.' + id;

async function readSshIndex() {
  const index = await SecureStore.getItemAsync(sshIndex);
  const ids: unknown = index ? JSON.parse(index) : ['legacy'];
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !/^(legacy|[1-9][0-9]*)$/.test(id))) {
    throw new Error('Índice SSH no válido.');
  }
  return [...new Set<string>(ids)];
}

async function loadSsh() {
  const ids = await readSshIndex();
  const records = await Promise.allSettled(ids.map(async id => {
    const stored = await SecureStore.getItemAsync(sshKey(id));
    return stored ? { id, profile: validateProfile('ssh', JSON.parse(stored)) } : undefined;
  }));
  return {
    entries: records.flatMap(record => record.status === 'fulfilled' && record.value ? [record.value] : []),
    failed: records.some(record => record.status === 'rejected'),
  };
}
const canConfigure = Platform.OS !== 'web';

function useIntegrationState() {
  const [profiles, setProfiles] = useState<Partial<Record<StandardService, Profile>>>({});
  const [sshServers, setSshServers] = useState<SavedSsh[]>([]);
  const [ready, setReady] = useState(!canConfigure);
  const [loadError, setLoadError] = useState('');
  const locked = useRef(false);

  useEffect(() => {
    if (!canConfigure) return;
    let active = true;
    void SecureStore.deleteItemAsync('nexo.connection.v1').catch(() => {
      if (active) setLoadError('No se pudo borrar la configuración de la versión anterior.');
    });
    void Promise.all([
      Promise.allSettled(services.map(async service => {
        const stored = await SecureStore.getItemAsync(storageKey(service));
        return [service, stored ? validateProfile(service, JSON.parse(stored)) : undefined] as const;
      })),
      loadSsh().catch(() => ({ entries: [], failed: true })),
    ]).then(([results, ssh]) => {
      if (!active) return;
      setProfiles(Object.fromEntries(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])));
      setSshServers(ssh.entries);
      if (ssh.failed || results.some(result => result.status === 'rejected')) {
        setLoadError('Alguna conexión guardada debe configurarse de nuevo.');
      }
      setReady(true);
    });
    return () => { active = false; };
  }, []);

  async function save(service: Service, input: Profile, sshId?: string) {
    if (!canConfigure || !ready || locked.current) throw new Error('Espera a que termine la otra operación.');
    locked.current = true;
    try {
      const profile = validateProfile(service, input);
      switch (service) {
        case 'pihole': await readPiHole(profile); break;
        case 'wireguard': await readWireGuard(profile); break;
        case 'samba':
          if (!nativeNetwork) throw new Error('Samba requiere la compilación nativa de Nexo para Android.');
          try { await nativeNetwork.smbList(profile, []); }
          catch { throw new Error('No se pudo abrir el recurso Samba. Revisa la red, el usuario y el nombre compartido.'); }
          break;
        case 'ssh':
          if (!nativeNetwork) throw new Error('SSH requiere la compilación nativa de Nexo para Android.');
          if (!profile.fingerprint) throw new Error('Confirma antes la huella del servidor SSH.');
          if (sshServers.some(server => server.id !== sshId
            && server.profile.host.toLowerCase() === profile.host.toLowerCase()
            && Number(server.profile.port) === Number(profile.port)
            && server.profile.user === profile.user)) {
            throw new Error('Ya tienes guardada esta conexión SSH.');
          }
          await nativeNetwork.sshVerify(profile);
          if (sshId) {
            await SecureStore.setItemAsync(sshKey(sshId), JSON.stringify(profile));
            setSshServers(previous => previous.map(server => server.id === sshId ? { id: sshId, profile } : server));
          } else {
            const ids = await readSshIndex();
            const id = String(ids.reduce((latest, value) => Math.max(latest, Number(value) || 0), Date.now()) + 1);
            await SecureStore.setItemAsync(sshKey(id), JSON.stringify(profile));
            try {
              await SecureStore.setItemAsync(sshIndex, JSON.stringify([...ids, id]));
            } catch (error) {
              await SecureStore.deleteItemAsync(sshKey(id)).catch(() => {});
              throw error;
            }
            setSshServers(previous => [...previous, { id, profile }]);
          }
          return;
      }
      await SecureStore.setItemAsync(storageKey(service), JSON.stringify(profile));
      setProfiles(previous => ({ ...previous, [service]: profile }));
    } finally {
      locked.current = false;
    }
  }

  async function remove(service: Service, sshId?: string) {
    if (!canConfigure || !ready || locked.current) throw new Error('Espera a que termine la otra operación.');
    locked.current = true;
    try {
      if (service === 'ssh') {
        if (!sshId) return;
        await SecureStore.deleteItemAsync(sshKey(sshId));
        setSshServers(previous => previous.filter(server => server.id !== sshId));
        await readSshIndex().then(ids =>
          SecureStore.setItemAsync(sshIndex, JSON.stringify(ids.filter(id => id !== sshId)))).catch(() => {});
        return;
      }
      await SecureStore.deleteItemAsync(storageKey(service));
      setProfiles(previous => ({ ...previous, [service]: undefined }));
    } finally {
      locked.current = false;
    }
  }

  return { profiles, sshServers, ready, loadError, canConfigure, save, remove };
}

const Integrations = createContext<ReturnType<typeof useIntegrationState> | null>(null);

export function IntegrationProvider({ children }: { children: ReactNode }) {
  return <Integrations.Provider value={useIntegrationState()}>{children}</Integrations.Provider>;
}

export function useIntegrations() {
  const value = useContext(Integrations);
  if (!value) throw new Error('Falta IntegrationProvider.');
  return value;
}
