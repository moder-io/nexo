import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Icon, Metric, Screen, Section, ui, type IconName } from '../components/panel';
import { useIntegrations } from '../lib/integrations';

function Shortcut({ title, detail, icon, onPress }: {
  title: string; detail: string; icon: IconName; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [ui.card, styles.shortcut, pressed && styles.pressed]}>
      <View style={ui.entityIcon}><Icon name={icon} size={20} /></View>
      <View style={ui.rowBody}>
        <Text style={ui.rowTitle}>{title}</Text>
        <Text style={ui.muted}>{detail}</Text>
      </View>
      <Icon name="chevron-right" color={colors.dim} size={20} />
    </Pressable>
  );
}

export default function Index() {
  const router = useRouter();
  const { profiles, sshServers, ready } = useIntegrations();
  const networkCount = Number(Boolean(profiles.pihole)) + Number(Boolean(profiles.wireguard));

  return (
    <Screen>
      <View style={ui.pageHeader}>
        <Text accessibilityRole="header" style={ui.display}>Nexo</Text>
        <Image source={require('../../assets/favicon.png')} style={styles.logo} accessible={false} />
      </View>
      <View style={ui.card}>
        <Section title="Conexiones" detail={ready ? undefined : 'Cargando…'} />
        <View style={ui.metrics}>
          <Metric value={ready ? String(sshServers.length) : '—'} label="Servidores SSH" />
          <Metric value={ready ? String(networkCount) + '/2' : '—'} label="Servicios de red" />
          <Metric value={ready ? (profiles.samba ? 'Sí' : 'No') : '—'} label="Samba configurado" />
        </View>
      </View>
      <Shortcut title="Servidores" detail="Terminal SSH" icon="console" onPress={() => router.push('/servidores')} />
      <Shortcut title="Red" detail="Pi-hole y WireGuard" icon="lan" onPress={() => router.push('/red')} />
      <Shortcut title="Archivos" detail="Recursos Samba" icon="folder-outline" onPress={() => router.push('/archivos')} />
      <Shortcut title="Ajustes" detail="Gestionar conexiones" icon="tune-variant" onPress={() => router.push('/ajustes')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { width: 38, height: 38 },
  shortcut: { flexDirection: 'row', alignItems: 'center' },
  pressed: { backgroundColor: colors.bg, borderColor: colors.lime },
});
