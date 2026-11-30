import Constants from 'expo-constants';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Personalization } from '../components/personalization';
import { Field } from '../components/field';
import { Button, Confirm, Feedback, Icon, PageHeader, Screen, Section, usePanel, type PendingAction } from '../components/panel';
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

function Form({ service, profile, sshId, onDone }: {
  service: Service; profile?: Profile; sshId?: string; onDone?: () => void;
}) {
  const { ui } = usePanel();
  const { save, remove } = useIntegrations();
  const task = useServiceTask();
  const [editing, setEditing] = useState(Boolean(onDone));
  const [pending, setPending] = useState<PendingAction | null>(null);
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
        onDone?.();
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

export default function Ajustes() {
  const { ui } = usePanel();
  const { canConfigure, ready, loadError, profiles, sshServers } = useIntegrations();
  const [addingSsh, setAddingSsh] = useState(false);
  return (
    <Screen>
      <PageHeader title="Ajustes" icon="tune-variant" />
      <Personalization />
      <Section title="Conexiones" />
      <Feedback text={loadError} error />
      {!canConfigure ? (
        <View style={ui.card}>
          <Icon name="cellphone" />
          <Text style={ui.rowTitle}>Vista de navegador</Text>
          <Text style={ui.muted}>Abre Nexo en el móvil para guardar y probar tus propias conexiones.</Text>
        </View>
      ) : ready ? (
        <>
          <Section title="Servidores SSH" detail={String(sshServers.length)} />
          {sshServers.map(({ id, profile }) => <Form key={id} service="ssh" profile={profile} sshId={id} />)}
          {nativeNetwork ? addingSsh
            ? <Form service="ssh" onDone={() => setAddingSsh(false)} />
            : <Button onPress={() => setAddingSsh(true)}>Añadir servidor SSH</Button>
            : <Text style={ui.muted}>SSH está disponible en la compilación nativa de Android.</Text>}
          <Section title="Red y archivos" />
          {(['pihole', 'wireguard', 'samba'] as const).map(service => (
            <Form key={service} service={service} profile={profiles[service]} />
          ))}
        </>
      ) : <Text style={ui.muted}>Cargando conexiones…</Text>}
      <View style={ui.card}>
        <Section title="Acerca de Nexo" detail={Constants.expoConfig?.version} />
        <Text style={ui.muted}>Panel para gestionar servidores, red y archivos.</Text>
      </View>
    </Screen>
  );
}
