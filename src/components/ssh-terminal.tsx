import { Text } from 'react-native';
import type { nativeNetwork } from '../lib/native-network';
import type { Profile } from '../lib/network-api';
import { Button, Screen, usePanel } from './panel';

export type SshTerminalProps = {
  profile: Profile;
  transport: NonNullable<typeof nativeNetwork>;
  onClose: () => void;
};

export function SshTerminal({ onClose }: SshTerminalProps) {
  const { ui } = usePanel();
  return (
    <Screen>
      <Text style={ui.muted}>SSH está disponible en la compilación nativa de Android.</Text>
      <Button secondary onPress={onClose}>Volver a servidores</Button>
    </Screen>
  );
}
