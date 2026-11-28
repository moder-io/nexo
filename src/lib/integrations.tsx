import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { readPiHole, readWireGuard, serviceNames, validateProfile, type Profile, type Service } from './network-api';
import { nativeNetwork } from './native-network';

const storageKey = (service: Service) => 'nexo.integration.v1.' + service;
const services = Object.keys(serviceNames) as Service[];
const canConfigure = Platform.OS !== 'web';

function useIntegrationState() {
  const [profiles, setProfiles] = useState<Partial<Record<Service, Profile>>>({});
  const [ready, setReady] = useState(!canConfigure);
  const [loadError, setLoadError] = useState('');
  const locked = useRef(false);

  useEffect(() => {
    if (!canConfigure) return;
    let active = true;
    void SecureStore.deleteItemAsync('nexo.connection.v1').catch(() => {
      if (active) setLoadError('No se pudo borrar la configuración de la versión anterior.');
    });
    void Promise.allSettled(services.map(async service => {
      const stored = await SecureStore.getItemAsync(storageKey(service));
      return [service, stored ? validateProfile(service, JSON.parse(stored)) : undefined] as const;
    })).then(results => {
      if (!active) return;
      setProfiles(Object.fromEntries(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])));
      if (results.some(result => result.status === 'rejected')) setLoadError('Alguna conexión guardada debe configurarse de nuevo.');
      setReady(true);
    });
    return () => { active = false; };
  }, []);

  async function save(service: Service, input: Profile) {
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
          try {
            const result = await nativeNetwork.ssh(profile, 'system');
            if (result.exitCode !== 0) throw new Error();
          } catch {
            throw new Error('No se pudo verificar SSH. Revisa el acceso y la huella ECDSA del servidor.');
          }
          break;
      }
      await SecureStore.setItemAsync(storageKey(service), JSON.stringify(profile));
      setProfiles(previous => ({ ...previous, [service]: profile }));
    } finally {
      locked.current = false;
    }
  }

  async function remove(service: Service) {
    if (!canConfigure || !ready || locked.current) throw new Error('Espera a que termine la otra operación.');
    locked.current = true;
    try {
      await SecureStore.deleteItemAsync(storageKey(service));
      setProfiles(previous => ({ ...previous, [service]: undefined }));
    } finally {
      locked.current = false;
    }
  }

  return { profiles, ready, loadError, canConfigure, save, remove };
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
