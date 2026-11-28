import { fetch } from 'expo/fetch';

export type Server = {
  id: string;
  name: string;
  url: string;
  token: string;
  actionPath: string;
  actionName: string;
};

export type ServerStatus = { state: 'checking' | 'online' | 'offline'; detail: string };
export type ServerInput = Omit<Server, 'id'>;

export function createServer(input: ServerInput, id: string): Server {
  const name = input.name.trim();
  const url = input.url.trim();
  const token = input.token.trim();
  const actionPath = input.actionPath.trim();
  const actionName = input.actionName.trim();
  if (!name || name.length > 60) throw new Error('Introduce un nombre de hasta 60 caracteres.');
  if (!/^https:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?(?:\/[^\s#\\]*)?$/i.test(url) || url.length > 400) {
    throw new Error('La dirección de estado debe ser HTTPS, sin credenciales ni fragmentos.');
  }
  const origin = serverOrigin(url);
  const port = origin.match(/:(\d+)$/)?.[1];
  if (port && (Number(port) < 1 || Number(port) > 65535)) throw new Error('El puerto no es válido.');
  if (/\s/.test(token) || token.length > 700) throw new Error('Introduce un token válido de hasta 700 caracteres.');
  if (actionPath && (!/^\/(?!\/)[a-z\d/_.~-]+$/i.test(actionPath) || actionPath.length > 200
    || actionPath.split('/').some(part => part === '.' || part === '..'))) {
    throw new Error('La acción debe ser una ruta del mismo servidor, como /api/reiniciar.');
  }
  if (actionPath && (!actionName || actionName.length > 60)) {
    throw new Error('Da un nombre de hasta 60 caracteres a la acción.');
  }
  return { id, name, url, token, actionPath, actionName: actionPath ? actionName : '' };
}

export function serverOrigin(url: string) {
  return url.match(/^https:\/\/[^/?#]+/i)?.[0].toLowerCase() ?? '';
}

async function serverRequest(server: Server, action: boolean) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const url = action ? serverOrigin(server.url) + server.actionPath : server.url;
    const response = await fetch(url, {
      method: action ? 'POST' : 'GET',
      headers: server.token ? { Authorization: 'Bearer ' + server.token } : undefined,
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal,
    });
    // The endpoint contract uses only HTTP status so no response body is stored or interpreted.
    void response.body?.cancel?.().catch(() => {});
    return response.status;
  } finally {
    clearTimeout(timer);
  }
}

export async function probeServer(server: Server): Promise<ServerStatus> {
  try {
    const status = await serverRequest(server, false);
    return {
      state: status >= 200 && status < 300 ? 'online' : 'offline',
      detail: 'HTTP ' + status,
    };
  } catch {
    return { state: 'offline', detail: 'Sin respuesta HTTPS' };
  }
}

export async function runServerAction(server: Server) {
  if (!server.actionPath) throw new Error('Este servidor no tiene una acción configurada.');
  let status: number;
  try {
    status = await serverRequest(server, true);
  } catch {
    throw new Error('No se pudo confirmar la acción. Comprueba el servidor antes de repetirla.');
  }
  if (status >= 200 && status < 300) return;
  throw new Error('El servidor no confirmó la acción (HTTP ' + status + ').');
}
