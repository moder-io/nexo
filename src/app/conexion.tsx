import { useLocalSearchParams, useRouter } from 'expo-router';
import { AccessibilityInfo, Platform, Text, ToastAndroid } from 'react-native';
import { ConnectionForm } from '../components/connection-form';
import { Button, PageHeader, Screen, usePanel } from '../components/panel';
import { useIntegrations } from '../lib/integrations';
import { serviceNames, type Service } from '../lib/network-api';

function isService(value: string | undefined): value is Service {
  return typeof value === 'string' && Object.hasOwn(serviceNames, value);
}

export default function ConnectionRoute() {
  const { service, id } = useLocalSearchParams<{ service: string; id: string }>();
  const router = useRouter();
  const { profiles, sshServers, ready, canConfigure } = useIntegrations();
  const { ui } = usePanel();
  const back = () => router.canGoBack() ? router.back() : router.replace('/ajustes');
  const profile = service === 'ssh' ? sshServers.find(server => server.id === id)?.profile
    : isService(service) && service !== 'ssh' ? profiles[service] : undefined;
  function saved() {
    const message = 'Conexión comprobada y guardada.';
    if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
    else AccessibilityInfo.announceForAccessibility(message);
    back();
  }

  return (
    <Screen>
      <PageHeader title={isService(service) ? serviceNames[service] : 'Conexión'} icon="tune-variant" />
      {ready && canConfigure && isService(service) && (!id || profile) ? (
        <ConnectionForm key={service + (id ?? '')} service={service} profile={profile} sshId={id}
          startEditing onDone={back} onSaved={saved} />
      ) : <Text style={ui.muted}>{ready ? 'Conexión no disponible.' : 'Cargando conexión…'}</Text>}
      <Button secondary onPress={back}>Volver</Button>
    </Screen>
  );
}
