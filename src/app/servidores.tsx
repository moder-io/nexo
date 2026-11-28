import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { DirectServerPanel } from '../components/direct-server-panel';
import { Button, EntityList, Screen, Section, ui } from '../components/panel';
import { useDashboard } from '../lib/dashboard';
import { useDirectServers } from '../lib/direct-servers';
import { domainOf } from '../lib/home-assistant';

export default function Servidores() {
  const { servers, connection } = useDashboard();
  const direct = useDirectServers();
  const showBridge = Boolean(connection) || !direct.servers.length;
  const router = useRouter();
  const actions = servers.filter(entity => ['button', 'input_button'].includes(domainOf(entity)));
  const monitors = servers.filter(entity => !actions.includes(entity));
  return (
    <Screen>
      <Text accessibilityRole="header" style={ui.display}>Servidores</Text>
      <Text style={ui.muted}>Disponibilidad, sensores y acciones de tus equipos.</Text>
      <DirectServerPanel />
      {showBridge ? (
        <>
          <Section title={connection ? 'Home Assistant' : 'Servidores de demostración'} />
          <EntityList server entities={monitors} empty="Añade las entidades de tus equipos desde Ajustes." />
          {actions.length ? <>
            <Section title="Acciones" />
            <EntityList server entities={actions} empty="" />
          </> : null}
        </>
      ) : null}
      <Button secondary onPress={() => router.push('/ajustes')}>Configurar Home Assistant</Button>
    </Screen>
  );
}
