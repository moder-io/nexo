import { Text } from 'react-native';
import { Screen, ui } from '../components/panel';
import { SshPanel } from '../components/ssh-panel';

export default function Servidores() {
  return (
    <Screen>
      <Text accessibilityRole="header" style={ui.display}>Servidores</Text>
      <SshPanel />
    </Screen>
  );
}
