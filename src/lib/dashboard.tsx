import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { demoEntities, demoServers } from './demo';
import { domainOf, homeDomains, readEntities, sendAction, validateConnection, type Connection, type Entity } from './home-assistant';

const storageKey = 'nexo.connection.v1';
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
type Snapshot = { entities: Entity[]; refreshedAt: Date | null; stale: boolean };
const empty: Snapshot = { entities: [], refreshedAt: null, stale: true };

function useDashboardState() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [startup, setStartup] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>({ entities: demoEntities, refreshedAt: null, stale: false });
  const locked = useRef(false);

  const run = useCallback(async (label: string, work: () => Promise<void>, quiet = false) => {
    if (locked.current) return false;
    locked.current = true;
    setWorking(label);
    if (!quiet) setMessage(null);
    try {
      await work();
      return true;
    } catch (error) {
      setMessage({ text: errorText(error), error: true });
      return false;
    } finally {
      locked.current = false;
      setWorking(null);
    }
  }, []);

  const fetchSnapshot = useCallback(async (config: Connection) => {
    const entities = await readEntities(config);
    setSnapshot({ entities, refreshedAt: new Date(), stale: false });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      setStartup(false);
      return;
    }
    let active = true;
    async function load() {
      try {
        const saved = await SecureStore.getItemAsync(storageKey);
        if (!active || !saved) return;
        const data = JSON.parse(saved) as Connection;
        const config = validateConnection(data.url, data.token, data.serverIds.join(','));
        setConnection(config);
        setSnapshot(empty);
        await fetchSnapshot(config);
      } catch (error) {
        if (active) setMessage({ text: errorText(error), error: true });
      } finally {
        if (active) setStartup(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [fetchSnapshot]);

  const refresh = useCallback((quiet = false) => run('refresh', async () => {
    if (!connection) {
      setSnapshot(previous => ({ ...previous, refreshedAt: new Date() }));
      return;
    }
    try {
      await fetchSnapshot(connection);
      if (quiet) setMessage(current => current?.error ? null : current);
    } catch (error) {
      setSnapshot(previous => ({ ...previous, stale: true }));
      throw error;
    }
  }, quiet), [connection, fetchSnapshot, run]);

  useEffect(() => {
    if (!connection || startup) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh(true);
    }, 30000);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh(true);
    });
    return () => { clearInterval(timer); listener.remove(); };
  }, [connection, refresh, startup]);

  const save = (url: string, token: string, ids: string) => run('connect', async () => {
    if (Platform.OS === 'web') throw new Error('Abre la app móvil para conectar Home Assistant.');
    const config = validateConnection(url, token, ids);
    const entities = await readEntities(config);
    try {
      await SecureStore.setItemAsync(storageKey, JSON.stringify(config));
    } catch {
      throw new Error('No se pudo guardar la conexión de forma segura.');
    }
    setConnection(config);
    setSnapshot({ entities, refreshedAt: new Date(), stale: false });
    setMessage({ text: 'Conexión guardada.', error: false });
  });

  const disconnect = () => run('disconnect', async () => {
    await SecureStore.deleteItemAsync(storageKey);
    setConnection(null);
    setSnapshot({ entities: demoEntities, refreshedAt: null, stale: false });
  });

  const act = (entity: Entity, action: string) => run(entity.entity_id, async () => {
    if (connection) {
      if (snapshot.stale) throw new Error('Actualiza la conexión antes de enviar una acción.');
      await sendAction(connection, entity, action);
      try {
        await fetchSnapshot(connection);
      } catch {
        setSnapshot(previous => ({ ...previous, stale: true }));
        throw new Error('La acción se envió, pero no se pudo actualizar el estado.');
      }
    } else {
      const state = action === 'press' ? new Date().toISOString() : action === 'turn_on' ? 'on' : 'off';
      setSnapshot(previous => ({
        entities: previous.entities.map(item => {
          if (item.entity_id === entity.entity_id) return { ...item, state };
          if (entity.entity_id === 'button.copias_wake' && item.entity_id === 'binary_sensor.copias') {
            return { ...item, state: 'on' };
          }
          return item;
        }),
        refreshedAt: new Date(),
        stale: false,
      }));
    }
    if (action === 'press') setMessage({ text: connection ? 'Acción enviada.' : 'Acción simulada.', error: false });
  });

  const groups = useMemo(() => {
    const serverIds = connection?.serverIds ?? demoServers;
    const byId = new Map(snapshot.entities.map(item => [item.entity_id, item]));
    const servers = serverIds.map(id => byId.get(id) ?? { entity_id: id, state: 'unavailable', attributes: {} });
    const serverSet = new Set(serverIds);
    const home = snapshot.entities.filter(item => !serverSet.has(item.entity_id) && homeDomains.includes(domainOf(item)));
    return { servers, home };
  }, [connection, snapshot.entities]);

  return { connection, startup, working, message, snapshot, ...groups, refresh, save, disconnect, act };
}

const Context = createContext<ReturnType<typeof useDashboardState> | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useDashboardState()}>{children}</Context.Provider>;
}

export function useDashboard() {
  const context = useContext(Context);
  if (!context) throw new Error('El panel debe estar dentro de DashboardProvider.');
  return context;
}
