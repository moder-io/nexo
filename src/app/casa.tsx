import { Text } from 'react-native';
import { EntityList, Screen, Section, ui } from '../components/panel';
import { useDashboard } from '../lib/dashboard';
import { useDirectServers } from '../lib/direct-servers';
import { domainOf } from '../lib/home-assistant';

export default function Casa() {
  const { home: devicesAndSensors, connection } = useDashboard();
  const direct = useDirectServers();
  const home = !connection && direct.servers.length ? [] : devicesAndSensors;
  const sensors = home.filter(entity => ['sensor', 'binary_sensor'].includes(domainOf(entity)));
  const devices = home.filter(entity => !sensors.includes(entity));
  return (
    <Screen>
      <Text accessibilityRole="header" style={ui.display}>Casa</Text>
      <Section title="Dispositivos" />
      <EntityList entities={devices} empty="Aquí verás las luces, enchufes y ventiladores de Home Assistant." />
      <Section title="Sensores" />
      <EntityList entities={sensors} empty="No hay sensores domésticos para mostrar." />
    </Screen>
  );
}
