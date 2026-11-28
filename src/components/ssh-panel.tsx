import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useIntegrations } from '../lib/integrations';
import { nativeNetwork, type SshResult, type SshTask } from '../lib/native-network';
import { useServiceTask } from '../lib/service-task';
import { Button, Confirm, Feedback, Section, ui, type PendingAction } from './panel';

export function SshPanel() {
  const router = useRouter();
  const { profiles } = useIntegrations();
  const task = useServiceTask();
  const [result, setResult] = useState<SshResult | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const profile = profiles.ssh;

  const run = (action: SshTask) => {
    if (!nativeNetwork || !profile) return;
    const transport = nativeNetwork;
    setResult(null);
    void task.run(async () => setResult(await transport.ssh(profile, action)),
      'Falló la sesión SSH. Comprueba la red, la credencial y la huella. Si era una actualización, revisa el servidor antes de repetirla.', true);
  };

  return (
    <View style={ui.card}>
      <Section title="SSH" detail={profile ? 'Configurar' : undefined} onPress={profile ? () => router.push('/ajustes') : undefined} />
      {!nativeNetwork ? <Text style={ui.muted}>Disponible en la compilación nativa de Android.</Text> : profile ? (
        <>
          <Text style={ui.muted}>{profile.user + ' · ' + profile.host}</Text>
          <Feedback text={task.error} error />
          <Button secondary disabled={task.busy} onPress={() => run('system')}>Sistema y tiempo activo</Button>
          <Button secondary disabled={task.busy} onPress={() => run('disk')}>Espacio en disco</Button>
          <Button secondary disabled={task.busy} onPress={() => run('memory')}>Memoria</Button>
          <Button disabled={task.busy} onPress={() => setPending({
            title: 'Actualizar índices APT',
            detail: 'Ejecutar sudo apt-get update en ' + profile.host + '. Esta acción descarga los índices de paquetes.',
            execute: () => run('update'),
          })}>{task.busy ? 'Ejecutando SSH…' : 'Ejecutar apt-get update'}</Button>
          {result ? (
            <View style={ui.card}>
              <Text style={[ui.rowTitle, result.exitCode !== 0 && ui.error]}>
                {result.exitCode === 0 ? 'Comando completado' : 'Código de salida ' + result.exitCode}
              </Text>
              <Text selectable style={[ui.muted, { fontFamily: 'monospace' }]}>{result.output || 'Sin salida'}</Text>
              {result.truncated ? <Text style={ui.muted}>Salida limitada a 64 KiB.</Text> : null}
            </View>
          ) : null}
        </>
      ) : <Button secondary onPress={() => router.push('/ajustes')}>Configurar SSH</Button>}
      <Confirm pending={pending} onClose={() => setPending(null)} />
    </View>
  );
}
