import { useState } from 'react';
import { Text, View } from 'react-native';
import { Field } from './field';
import { Button, Confirm, Feedback, Section, usePanel, type PendingAction } from './panel';
import { useIntegrations } from '../lib/integrations';
import { nativeNetwork } from '../lib/native-network';
import { serviceNames, validateProfile, type Profile, type Service } from '../lib/network-api';
import { useServiceTask } from '../lib/service-task';

const descriptions: Record<Service, string> = {
  pihole: 'Pi-hole v6 por HTTP o HTTPS. Usa la contraseña de aplicación si activaste 2FA.',
  wireguard: 'WireGuard manual por HTTPS. Instala el servicio de Nexo en tu Raspberry e introduce su token.',
  samba: 'SMB 2 o 3 con el nombre del recurso compartido, normalmente en el puerto 445.',
  ssh: 'La primera conexión te pedirá que verifiques la huella del servidor.',
};

export function ConnectionForm({ service, profile, sshId, onDone, onSaved, startEditing }: {
  service: Service; profile?: Profile; sshId?: string; onDone?: () => void; onSaved?: () => void; startEditing?: boolean;
}) {
  const { ui } = usePanel();
  const { save, remove } = useIntegrations();
  const task = useServiceTask();
  const [editing, setEditing] = useState(Boolean(startEditing));
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [saved, setSaved] = useState(false);
  const [privateKey, setPrivateKey] = useState(profile?.secret.startsWith('-----BEGIN ') ?? false);
  const [input, setInput] = useState<Profile>(profile ?? { host: '', secret: '' });
  const http = service === 'pihole' || service === 'wireguard';
  const supported = http || Boolean(nativeNetwork);
  const fields = (key: keyof Profile) => ({
    value: input[key] ?? '',
    onChangeText: (value: string) => setInput(previous => {
      // Never reuse a saved credential after the endpoint or username changes.
      const oldIdentity = key === 'host' || key === 'port' || key === 'user' || key === 'domain';
      const reusedSecret = profile && previous.secret === profile.secret && value !== profile[key];
      return { ...previous, ...(oldIdentity && reusedSecret ? { secret: '' } : {}), [key]: value };
    }),
    editable: !task.busy,
  });

  async function saveConnection() {
    const candidate = validateProfile(service, input);
    const sameEndpoint = profile?.host.toLowerCase() === candidate.host.toLowerCase()
      && Number(profile?.port) === Number(candidate.port);
    if (service !== 'ssh' || (sameEndpoint && profile?.fingerprint)) {
      await save(service, { ...candidate, fingerprint: profile?.fingerprint }, sshId);
      setEditing(false);
      setSaved(true);
      onSaved?.();
      return;
    }
    if (!nativeNetwork) return;
    const { host, port, user } = candidate;
    const fingerprint = await nativeNetwork.sshFingerprint({ host, port, user });
    setPending({
      title: 'Verificar la huella SSH',
      detail: host + ':' + port + '\n\nECDSA · ' + fingerprint
        + '\n\nCompara esta huella con la del servidor desde una consola de confianza. Confirma solo si coinciden.',
      execute: () => void task.run(async () => {
        await save(service, { ...candidate, fingerprint }, sshId);
        setEditing(false);
        setSaved(true);
        onSaved?.();
      }),
    });
  }

  return (
    <View style={ui.card}>
      <Section title={service === 'ssh' ? profile?.name || profile?.host || 'Nuevo servidor SSH' : serviceNames[service]}
        detail={profile && service !== 'ssh' ? 'Guardado' : undefined} />
      <Text style={ui.muted}>{service === 'ssh' && profile
        ? profile.user + ' · ' + profile.host + ':' + profile.port
        : descriptions[service]}</Text>
      <Feedback text={task.error} error />
      <Feedback text={saved && !editing && profile ? "Conexión comprobada y guardada." : ""} />
      {!supported ? <Text style={ui.muted}>Disponible en la compilación nativa de Android.</Text> : null}
      {supported && !editing ? (
        <Button secondary onPress={() => {
          setInput(profile ?? { host: '', secret: '' });
          setPrivateKey(profile?.secret.startsWith('-----BEGIN ') ?? false);
          setEditing(true);
        }}>{profile ? 'Editar conexión' : 'Configurar ' + serviceNames[service]}</Button>
      ) : null}
      {supported && editing ? (
        <>
          {service === 'ssh' ? <Field label="Nombre (opcional)" {...fields('name')} maxLength={60} placeholder="Raspberry" /> : null}
          <Field label={service === 'pihole' ? 'Dirección HTTP o HTTPS' : http ? 'Dirección HTTPS' : 'Servidor o IP'} {...fields('host')}
            placeholder={http ? 'https://servidor.example.com' : '192.168.1.10'} keyboardType="url" />
          {service === 'pihole' ? (
            <Text style={ui.muted}>{/^http:\/\//i.test(input.host.trim())
              ? 'HTTP envía la contraseña y la sesión sin cifrar. Usa esta opción en una red de confianza.'
              : 'Usa HTTPS si tu servidor tiene un certificado de confianza.'}</Text>
          ) : null}
          {!http ? <>
            <Field label="Puerto" {...fields('port')} keyboardType="number-pad" placeholder={service === 'ssh' ? '22' : '445'} />
            <Field label="Usuario" {...fields('user')} />
          </> : null}
          {service === 'samba' ? <>
            <Field label="Recurso compartido" {...fields('share')} placeholder="documentos" />
            <Field label="Dominio (opcional)" {...fields('domain')} placeholder="WORKGROUP" />
          </> : null}
          {service === 'ssh' ? (
            <Button secondary disabled={task.busy} onPress={() => {
              setPrivateKey(!privateKey);
              setInput(previous => ({ ...previous, secret: '' }));
            }}>{privateKey ? 'Usar contraseña' : 'Usar clave privada'}</Button>
          ) : null}
          <Field key={privateKey ? 'key' : 'secret'} label={service === 'wireguard' ? 'Token' : privateKey ? 'Clave privada OpenSSH' : 'Contraseña'}
            {...fields('secret')} secureTextEntry={!privateKey} multiline={privateKey} />
          <Button disabled={task.busy} onPress={() => void task.run(saveConnection)}>{task.busy ? 'Probando conexión…' : 'Probar y guardar'}</Button>
          <Button secondary disabled={task.busy} onPress={() => { setEditing(false); onDone?.(); }}>Cancelar</Button>
        </>
      ) : null}
      {profile && !editing ? <Button secondary disabled={task.busy} onPress={() => setPending({
        title: 'Quitar conexión',
        detail: 'Se elimina la conexión de ' + (profile.name || profile.host) + ' de este dispositivo.',
        execute: () => void task.run(() => remove(service, sshId)),
      })}>Quitar conexión</Button> : null}
      <Confirm pending={pending} onClose={() => setPending(null)} />
    </View>
  );
}
