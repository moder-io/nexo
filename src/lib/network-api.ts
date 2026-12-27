import { fetch } from 'expo/fetch';

export type Profile = {
  host: string;
  secret: string;
  user?: string;
  port?: string;
  domain?: string;
  share?: string;
  fingerprint?: string;
  name?: string;
};

export type Service = 'pihole' | 'wireguard' | 'samba' | 'ssh';

export const serviceNames: Record<Service, string> = {
  pihole: 'Pi-hole', wireguard: 'WireGuard', samba: 'Samba', ssh: 'SSH',
};

export function validateProfile(service: Service, input: Profile): Profile {
  const address = input.host.trim();
  const host = (service === 'pihole' ? address.replace(/\/(?:admin|api)\/?$/i, '') : address)
    .replace(/\/$/, '');
  const secret = input.secret ?? '';
  const user = input.user?.trim() ?? '';
  if (service === 'pihole' || service === 'wireguard') {
    if (!/^https?:\/\/(?:[a-z\d.-]+|\[[a-f\d:]+\])(?::\d{1,5})?$/i.test(host) || host.length > 240
      || (service === 'wireguard' && !/^https:/i.test(host))) {
      throw new Error(service === 'pihole'
        ? 'Introduce la dirección HTTP o HTTPS de Pi-hole, sin rutas ni parámetros.'
        : 'Introduce la dirección HTTPS del servicio, sin rutas ni parámetros.');
    }
    const port = host.match(/:(\d+)$/)?.[1];
    if (port && (Number(port) < 1 || Number(port) > 65535)) throw new Error('El puerto no es válido.');
    if (service === 'wireguard' && !/^[A-Za-z0-9_-]{32,128}$/.test(secret.trim())) {
      throw new Error('Introduce el token del servicio de WireGuard.');
    }
    if (secret.length > 600) throw new Error('La contraseña supera el tamaño admitido.');
    return { host, secret: service === 'wireguard' ? secret.trim() : secret };
  }
  if (!/^(?:[a-z\d.-]+|[a-f\d:]+)$/i.test(host) || host.length > 240) {
    throw new Error('Introduce una IP o un nombre de servidor.');
  }
  const port = input.port?.trim() || (service === 'samba' ? '445' : '22');
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('El puerto no es válido.');
  }
  if (!user || user.length > 120 || secret.length > 1400) throw new Error('Revisa el usuario y la credencial.');
  if (service === 'ssh') {
    const fingerprint = input.fingerprint?.trim().replace(/=+$/, '') ?? '';
    if (fingerprint && !/^SHA256:[A-Za-z0-9+/]{43}$/.test(fingerprint)) throw new Error('La huella SSH guardada no es válida.');
    if (!secret) throw new Error('Indica una contraseña o una clave privada.');
    const name = input.name?.trim() ?? '';
    if (name.length > 60) throw new Error('El nombre del servidor admite hasta 60 caracteres.');
    return { host, port, user, secret: secret.startsWith('-----BEGIN ') ? secret.trim() : secret, fingerprint, name };
  }
  const share = input.share?.trim() ?? '';
  if (!share || share.length > 255 || share === '.' || share === '..' || /[\\/:*?"<>|\u0000-\u001f]/.test(share)) {
    throw new Error('Introduce el nombre del recurso compartido. Ejemplo: documentos.');
  }
  const domain = input.domain?.trim() ?? '';
  if (domain.length > 120) throw new Error('Revisa el dominio de Samba.');
  return { host, port, user, secret, share, domain };
}

class HttpError extends Error {
  constructor(status: number) {
    super(status === 401 || status === 403
      ? 'El servidor rechazó las credenciales o los permisos.'
      : 'El servidor devolvió HTTP ' + status + '.');
  }
}

async function request<T>(
  origin: string,
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  consume: (response: Response) => Promise<T>,
  options: { headers?: Record<string, string>; body?: object; probe?: boolean } = {},
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let response: Response;
    try {
      response = await fetch(origin + path, {
        method, credentials: 'omit', redirect: options.probe ? 'manual' : 'error', signal: controller.signal,
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new Error(/^https:/i.test(origin)
        ? 'No se pudo conectar. Revisa la red, la dirección y el certificado HTTPS.'
        : 'No se pudo conectar por HTTP. Comprueba la red local, el puerto y que Pi-hole admita HTTP.');
    }
    return await consume(response);
  } finally {
    clearTimeout(timer);
  }
}

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw new HttpError(response.status);
  if (response.status === 204) return undefined as T;
  try {
    return await response.json() as T;
  } catch {
    throw new Error('El servicio no devolvió una respuesta JSON válida.');
  }
}

function json<T>(origin: string, path: string, method: 'GET' | 'POST' | 'DELETE', headers?: Record<string, string>, body?: object) {
  return request(origin, path, method, parseJson<T>, { headers, body });
}

type PiHoleAuth = { session?: { sid?: string | null; valid?: boolean } };

async function probePiHoleHttp(origin: string, hasPassword: boolean) {
  return request(origin, '/api/auth', 'GET', async response => {
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('Location');
      const target = location ? new URL(location, origin + '/api/auth') : undefined;
      if (target?.protocol !== 'https:' || target.hostname !== new URL(origin).hostname
        || target.username || target.password) {
        throw new Error('Pi-hole redirige a otra dirección. Introduce la URL HTTPS final en la conexión.');
      }
      return { origin: target.origin };
    }
    if (response.status === 0) throw new Error('Introduce la dirección HTTPS de Pi-hole si el servidor redirige HTTP.');
    if (hasPassword && (response.ok || response.status === 401 || response.status === 403)) return { origin };
    return { origin, auth: await parseJson<PiHoleAuth>(response) };
  }, { probe: true });
}

type DomainRule = { domain: string; type: 'allow' | 'deny'; enabled: boolean; readonly?: boolean };
type PiHoleStats = { queries?: { total?: number; blocked?: number }; gravity?: { domains_being_blocked?: number } };
type Blocking = { blocking?: 'enabled' | 'disabled' | 'failed' | 'unknown'; timer?: number | null };
type DomainReply = { domains?: (DomainRule & { kind?: string })[] };

async function withPiHole<T>(profile: Profile, operation: (origin: string, headers: Record<string, string>) => Promise<T>) {
  const endpoint = /^http:\/\//i.test(profile.host)
    ? await probePiHoleHttp(profile.host, Boolean(profile.secret))
    : { origin: profile.host };
  const { origin } = endpoint;
  const auth = endpoint.auth ?? await json<PiHoleAuth>(
    origin, '/api/auth', profile.secret ? 'POST' : 'GET', undefined,
    profile.secret ? { password: profile.secret } : undefined,
  );
  if (!auth?.session?.valid) throw new Error('Pi-hole v6 no aceptó la sesión. Para 2FA utiliza una contraseña de aplicación.');
  const sid = auth.session.sid;
  const headers: Record<string, string> = sid ? { 'X-FTL-SID': sid } : {};
  try {
    return await operation(origin, headers);
  } finally {
    if (sid) await json(origin, '/api/auth', 'DELETE', headers).catch(() => {});
  }
}

async function piHoleSnapshot(origin: string, headers: Record<string, string>) {
  const [stats, blocking, domains] = await Promise.all([
    json<PiHoleStats>(origin, '/api/stats/summary', 'GET', headers),
    json<Blocking>(origin, '/api/dns/blocking', 'GET', headers),
    json<DomainReply>(origin, '/api/domains', 'GET', headers),
  ]);
  if (!stats?.queries || !blocking?.blocking || !Array.isArray(domains?.domains)) {
    throw new Error('La versión de Pi-hole no devolvió los datos esperados.');
  }
  return { stats, blocking, domains: domains.domains.filter(rule =>
    rule?.kind === 'exact' && typeof rule?.domain === 'string' && ['allow', 'deny'].includes(rule.type)) };
}

export const readPiHole = (profile: Profile) => withPiHole(profile, piHoleSnapshot);

export type PiHoleActivity = 'domains' | 'blocked' | 'clients';

export function readPiHoleActivity(profile: Profile, activity: PiHoleActivity) {
  return withPiHole(profile, async (origin, headers) => {
    const path = '/api/stats/top_' + (activity === 'clients' ? 'clients' : 'domains')
      + '?count=10&blocked=' + (activity === 'blocked');
    const reply = await json<{
      clients?: { ip: string; name?: string | null; count: number }[];
      domains?: { domain: string; count: number }[];
    }>(origin, path, 'GET', headers);
    const rows = activity === 'clients' ? reply?.clients : reply?.domains;
    if (!Array.isArray(rows)) throw new Error('Pi-hole no devolvió la actividad solicitada.');
    return rows.flatMap(row => {
      if (!row || !Number.isFinite(row.count)) return [];
      const id = 'ip' in row ? row.ip : row.domain;
      if (typeof id !== 'string' || !id) return [];
      const label = 'ip' in row && typeof row.name === 'string' && row.name ? row.name : id;
      return [{ id, label, count: row.count }];
    });
  });
}

export function changeBlocking(profile: Profile, enabled: boolean, seconds = 300) {
  return withPiHole(profile, (origin, headers) => json<Blocking>(
    origin, '/api/dns/blocking', 'POST', headers, { blocking: enabled, timer: enabled ? null : seconds },
  ));
}

export function editDomain(profile: Profile, type: DomainRule['type'], value: string, remove = false) {
  const domain = value.trim().toLowerCase().replace(/\.$/, '');
  if (domain.length > 253 || !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(domain)) {
    throw new Error('Introduce un dominio válido, como ejemplo.com.');
  }
  return withPiHole(profile, async (origin, headers) => {
    const path = '/api/domains/' + type + '/exact';
    if (remove) await json(origin, path + '/' + encodeURIComponent(domain), 'DELETE', headers);
    else await json(origin, path, 'POST', headers, { domain, comment: 'Nexo', enabled: true });
  });
}

export type Peer = {
  publicKey: string;
  allowedIps: string[];
  paused: boolean;
  lastHandshake: number;
  receivedBytes: number;
  sentBytes: number;
  endpoint?: string | null;
  keepaliveSeconds?: number;
};
type WireGuardStatus = { interface: string; peers: Peer[] };

const bearer = (profile: Profile) => ({ Authorization: 'Bearer ' + profile.secret });

function validPeer(peer: Peer) {
  return typeof peer?.publicKey === 'string' && peer.publicKey.trim().length > 0
    && Array.isArray(peer.allowedIps) && peer.allowedIps.every(ip => typeof ip === 'string')
    && typeof peer.paused === 'boolean'
    && (peer.endpoint == null || typeof peer.endpoint === 'string')
    && [peer.receivedBytes, peer.sentBytes, peer.lastHandshake, peer.keepaliveSeconds ?? 0]
      .every(value => Number.isInteger(value) && value >= 0)
    && peer.lastHandshake <= 8640000000000;
}

export async function readWireGuard(profile: Profile) {
  const data = await json<WireGuardStatus>(profile.host, '/v1/wireguard', 'GET', bearer(profile));
  if (typeof data?.interface !== 'string' || !Array.isArray(data?.peers)
    || !data.peers.every(validPeer)
    || new Set(data.peers.map(peer => peer.publicKey)).size !== data.peers.length) {
    throw new Error('Comprueba que el servicio de WireGuard de Nexo esté instalado en la Raspberry.');
  }
  return data;
}

export async function togglePeer(profile: Profile, peer: Peer) {
  await json(profile.host, '/v1/wireguard/' + (peer.paused ? 'resume' : 'pause'), 'POST', bearer(profile), { publicKey: peer.publicKey });
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 4);
  return (bytes / 1024 ** unit).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' ' + ['B', 'KiB', 'MiB', 'GiB', 'TiB'][unit];
}
