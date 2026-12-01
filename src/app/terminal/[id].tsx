import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from 'react-native';
import { Button, Screen, usePanel } from '../../components/panel';
import { SshTerminal } from '../../components/ssh-terminal';
import { useIntegrations } from '../../lib/integrations';
import { nativeNetwork } from '../../lib/native-network';

export default function TerminalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { sshServers, ready } = useIntegrations();
  const { ui } = usePanel();
  const server = sshServers.find(item => item.id === id);
  const close = () => router.canGoBack() ? router.back() : router.replace('/servidores');

  if (server && nativeNetwork) {
    return <SshTerminal key={server.id} profile={server.profile} transport={nativeNetwork} onClose={close} />;
  }

  return (
    <Screen>
      <Text style={ui.muted}>{ready ? 'La conexión SSH no está disponible.' : 'Cargando servidor…'}</Text>
      <Button secondary onPress={close}>Volver a servidores</Button>
    </Screen>
  );
}
