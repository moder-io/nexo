import { PageHeader, Screen } from '../components/panel';
import { SshPanel } from '../components/ssh-panel';

export default function Servidores() {
  return (
    <Screen>
      <PageHeader title="Servidores" icon="console" />
      <SshPanel />
    </Screen>
  );
}
