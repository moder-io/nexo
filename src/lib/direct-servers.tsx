import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { createServer, probeServer, runServerAction, type Server, type ServerInput, type ServerStatus } from './servers';

const indexKey = 'nexo.servers.v1';
const keyFor = (id: string) => 'nexo.server.v1.' + id;
const canConfigure = Platform.OS !== 'web';

function useDirectServerState() {
  const [servers, setServers] = useState<Server[]>([]);
  const [statuses, setStatuses] = useState<Record<string, ServerStatus>>({});
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const [ready, setReady] = useState(!canConfigure);
  const [working, setWorking] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const locked = useRef(false);
  const version = useRef(0);

  const refresh = useCallback(async (targets: Server[], isActive: () => boolean = () => true) => {
    const requestVersion = ++version.current;
    const results = await Promise.all(targets.map(async server => [server.id, await probeServer(server)] as const));
    if (isActive() && version.current === requestVersion) {
      setStatuses(Object.fromEntries(results));
      setRefreshedAt(new Date());
    }
  }, []);

  useEffect(() => {
    if (!canConfigure) return;
    let active = true;
    async function load() {
      try {
        const raw = await SecureStore.getItemAsync(indexKey);
        const ids: unknown = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !/^[a-z0-9]+$/.test(id))) {
          throw new Error('La lista guardada de servidores no es válida.');
        }
        const records = await Promise.all(ids.map(id => SecureStore.getItemAsync(keyFor(id))));
        const restored = records.flatMap((record, index) =>
          record ? [createServer(JSON.parse(record) as ServerInput, ids[index])] : []);
        if (active) setServers(restored);
      } catch {
        if (active) setFeedback({ text: 'No se pudieron leer los servidores guardados.', error: true });
      } finally {
        if (active) setReady(true);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!servers.length) return;
    let active = true;
    let refreshing = false;
    async function update() {
      if (refreshing || locked.current) return;
      refreshing = true;
      try {
        await refresh(servers, () => active && !locked.current);
      } finally {
        refreshing = false;
      }
    }
    void update();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void update();
    }, 30000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void update();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [refresh, servers]);

  const run = async (label: string, operation: () => Promise<void>) => {
    if (!canConfigure || !ready || locked.current) return false;
    locked.current = true;
    ++version.current;
    setWorking(label);
    setFeedback(null);
    try {
      await operation();
      return true;
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : 'No se pudo completar el cambio.', error: true });
      return false;
    } finally {
      locked.current = false;
      setWorking(null);
    }
  };

  const save = (input: ServerInput, id?: string) => run('save', async () => {
    if (!id && servers.length >= 20) throw new Error('Puedes guardar hasta 20 servidores directos.');
    const server = createServer(input, id ?? Date.now().toString(36));
    try {
      await SecureStore.setItemAsync(keyFor(server.id), JSON.stringify(server));
      if (!id) {
        try {
          await SecureStore.setItemAsync(indexKey, JSON.stringify([...servers.map(item => item.id), server.id]));
        } catch (error) {
          await SecureStore.deleteItemAsync(keyFor(server.id)).catch(() => {});
          throw error;
        }
      }
    } catch {
      throw new Error('No se pudo guardar el servidor en el almacenamiento seguro.');
    }
    setStatuses(current => ({ ...current, [server.id]: { state: 'checking', detail: 'Comprobando…' } }));
    setServers(current => id ? current.map(item => item.id === id ? server : item) : [...current, server]);
  });

  const remove = (id: string) => run('delete', async () => {
    const remaining = servers.filter(item => item.id !== id);
    try {
      await SecureStore.deleteItemAsync(keyFor(id));
    } catch {
      throw new Error('No se pudieron eliminar las credenciales guardadas.');
    }
    setServers(remaining);
    setStatuses(current => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)));
    await SecureStore.setItemAsync(indexKey, JSON.stringify(remaining.map(item => item.id))).catch(() => {});
  });

  const action = (id: string) => run(id, async () => {
    const server = servers.find(item => item.id === id);
    if (!server || statuses[id]?.state !== 'online') throw new Error('Comprueba que el servidor está en línea.');
    await runServerAction(server);
    setFeedback({ text: 'El servidor confirmó la acción.', error: false });
    await refresh(servers);
  });

  const refreshAll = () => run('refresh', () => refresh(servers));
  return { servers, statuses, refreshedAt, ready, working, feedback, save, remove, action, refreshAll, canConfigure };
}

const DirectServers = createContext<ReturnType<typeof useDirectServerState> | null>(null);

export function DirectServerProvider({ children }: { children: ReactNode }) {
  return <DirectServers.Provider value={useDirectServerState()}>{children}</DirectServers.Provider>;
}

export function useDirectServers() {
  const context = useContext(DirectServers);
  if (!context) throw new Error('Falta DirectServerProvider.');
  return context;
}
