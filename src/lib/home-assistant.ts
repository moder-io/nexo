import { fetch } from 'expo/fetch';

export type Connection = { url: string; token: string; serverIds: string[] };

export type Entity = {
  entity_id: string;
  state: string;
  attributes: { friendly_name?: string; unit_of_measurement?: string };
};

const entityId = /^[a-z0-9_]+\.[a-z0-9_]+$/;
export const homeDomains = ['light', 'switch', 'fan', 'sensor', 'binary_sensor'];
export const serverDomains = [...homeDomains, 'button', 'input_button', 'device_tracker'];
const toggleDomains = ['light', 'switch', 'fan'];

export const domainOf = (entity: Entity) => entity.entity_id.split('.')[0];
export const nameOf = (entity: Entity) =>
  entity.attributes.friendly_name || entity.entity_id.split('.')[1].replaceAll('_', ' ');
export const isAvailable = (entity: Entity) =>
  !['unknown', 'unavailable'].includes(entity.state);
export const isOnline = (entity: Entity) =>
  isAvailable(entity) && !['off', 'not_home', 'offline', 'down'].includes(entity.state);

export function actionFor(entity: Entity) {
  const domain = domainOf(entity);
  if (['button', 'input_button'].includes(domain)) {
    return entity.state === 'unavailable' ? null : 'press';
  }
  if (!isAvailable(entity)) return null;
  if (toggleDomains.includes(domain) && ['on', 'off'].includes(entity.state)) {
    return entity.state === 'on' ? 'turn_off' : 'turn_on';
  }
  return null;
}

export function validateConnection(url: string, token: string, ids: string): Connection {
  const address = url.trim();
  // An HTTPS origin only. Reject paths, redirects from supplied login pages and credentials in the URL.
  if (!/^https:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?\/?$/i.test(address)) {
    throw new Error('Introduce la dirección HTTPS de Home Assistant, sin rutas ni parámetros.');
  }
  const port = address.match(/:(\d+)\/?$/)?.[1];
  if (port && (Number(port) < 1 || Number(port) > 65535)) throw new Error('El puerto no es válido.');
  if (!token.trim() || /\s/.test(token.trim())) throw new Error('Introduce un token válido.');
  const serverIds = [...new Set(ids.toLowerCase().split(/[\s,]+/).filter(Boolean))];
  if (serverIds.some(id => !entityId.test(id) || !serverDomains.includes(id.split('.')[0]))) {
    throw new Error('Revisa los identificadores de servidor. Ejemplo: binary_sensor.nas.');
  }
  if (serverIds.join(',').length > 1400) throw new Error('Reduce la lista de entidades de servidor.');
  return { url: address.replace(/\/$/, ''), token: token.trim(), serverIds };
}

type Service = { domain: string; name: string };
async function request(connection: Connection, path: string, params?: { entity_id: string }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    let response: Response;
    try {
      response = await fetch(connection.url + path, {
        method: params ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + connection.token,
          ...(params ? { 'Content-Type': 'application/json' } : {}),
        },
        body: params ? JSON.stringify(params) : undefined,
        redirect: 'error',
        credentials: 'omit',
        signal: controller.signal,
      });
    } catch {
      throw new Error('No se pudo contactar con Home Assistant. Revisa la red y el certificado HTTPS.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Home Assistant rechazó el token o los permisos de la cuenta.');
    }
    if (!response.ok) throw new Error('Home Assistant devolvió un error (' + response.status + ').');
    if (params) return;
    try {
      return await response.json() as unknown;
    } catch {
      throw new Error('La respuesta recibida no es una lista de entidades de Home Assistant.');
    }
  } finally {
    clearTimeout(timeout);
  }
}

export async function readEntities(connection: Connection): Promise<Entity[]> {
  const data = await request(connection, '/api/states');
  if (!Array.isArray(data)) throw new Error('La respuesta de Home Assistant no es válida.');
  return data.flatMap((record): Entity[] => {
    if (!record || typeof record.entity_id !== 'string' || !entityId.test(record.entity_id)
      || typeof record.state !== 'string') return [];
    const attributes = record.attributes;
    return [{
      entity_id: record.entity_id,
      state: record.state,
      attributes: {
        friendly_name: typeof attributes?.friendly_name === 'string' ? attributes.friendly_name : undefined,
        unit_of_measurement: typeof attributes?.unit_of_measurement === 'string' ? attributes.unit_of_measurement : undefined,
      },
    }];
  });
}

export async function sendAction(connection: Connection, entity: Entity, expected: string) {
  const action = actionFor(entity);
  if (!action || action !== expected || !entityId.test(entity.entity_id)) {
    throw new Error('La acción ya no está disponible. Actualiza el estado y vuelve a intentarlo.');
  }
  const service: Service = { domain: domainOf(entity), name: action };
  await request(connection, '/api/services/' + service.domain + '/' + service.name, { entity_id: entity.entity_id });
}
