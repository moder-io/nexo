import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { ConnectionForm } from '../../components/connection-form';
import { Personalization } from '../../components/personalization';
import { Button, Feedback, Icon, PageHeader, Screen, Section, usePanel } from '../../components/panel';
import { useIntegrations } from '../../lib/integrations';
import { nativeNetwork } from '../../lib/native-network';

export default function Ajustes() {
  const { ui } = usePanel();
  const { canConfigure, ready, loadError, profiles, sshServers } = useIntegrations();
  const router = useRouter();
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
          {sshServers.map(({ id, profile }) => <ConnectionForm key={id} service="ssh" profile={profile} sshId={id} />)}
          {nativeNetwork ? <Button onPress={() => router.push({ pathname: '/conexion', params: { service: 'ssh' } })}>Añadir servidor SSH</Button>
            : <Text style={ui.muted}>SSH está disponible en la compilación nativa de Android.</Text>}
          <Section title="Red y archivos" />
          {(['pihole', 'wireguard', 'samba'] as const).map(service => (
            <ConnectionForm key={service} service={service} profile={profiles[service]} />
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
