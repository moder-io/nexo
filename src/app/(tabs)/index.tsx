import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, Metric, Screen, Section, usePanel, type IconName } from '../../components/panel';
import { usePreferences } from '../../lib/preferences';
import { connectionStatus, useIntegrations } from '../../lib/integrations';

function Shortcut({ title, detail, icon, onPress }: {
  title: string; detail: string; icon: IconName; onPress: () => void;
}) {
  const { colors, ui } = usePanel();
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [ui.card, styles.shortcut, pressed && { backgroundColor: colors.bg, borderColor: colors.lime }]}>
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
  const { ui } = usePanel();
  const router = useRouter();
  const { prefs } = usePreferences();
  const { profiles, sshServers, ready, checks } = useIntegrations();
  const services = [['pihole', 'Pi-hole'], ['wireguard', 'WireGuard'], ['samba', 'Samba']] as const;
  const networkCount = Number(Boolean(profiles.pihole)) + Number(Boolean(profiles.wireguard));

  return (
    <Screen>
      <View style={ui.pageHeader}>
        <Text accessibilityRole="header" style={ui.display}>Nexo</Text>
        <Image source={require('../../../assets/favicon.png')} style={styles.logo} accessible={false} />
      </View>
      {prefs.dashboardSummary ? (
        <View style={ui.card}>
          <Section title="Conexiones" detail={ready ? undefined : 'Cargando…'} />
          <View style={ui.metrics}>
            <Metric value={ready ? String(sshServers.length) : '—'} label="Servidores SSH" />
            <Metric value={ready ? String(networkCount) + '/2' : '—'} label="Servicios de red" />
            <Metric value={ready ? (profiles.samba ? 'Sí' : 'No') : '—'} label="Samba configurado" />
          </View>
          {ready ? services.map(([service, label]) => {
            const profile = profiles[service];
            const check = checks[service];
            return profile ? (
              <View key={service} style={ui.row}>
                <Text style={ui.rowTitle}>{label}</Text>
                <Text style={[ui.muted, ui.rowBody]}>{connectionStatus(check?.profile === profile ? check : undefined)}</Text>
              </View>
            ) : null;
          }) : null}
        </View>
      ) : null}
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
});
