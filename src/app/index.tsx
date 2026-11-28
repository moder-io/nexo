import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, EntityList, Icon, Screen, Section, ui, type IconName } from '../components/panel';
import { useDashboard } from '../lib/dashboard';
import { useDirectServers } from '../lib/direct-servers';
import { domainOf, isOnline } from '../lib/home-assistant';

function SummaryCard({ title, value, detail, icon, onPress }: {
  title: string; value: string; detail: string; icon: IconName; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title + ', ' + value + ' ' + detail}
      onPress={onPress} style={({ pressed }) => [ui.card, styles.metric, pressed && { opacity: .7 }]}>
      <View style={ui.section}>
        <Icon name={icon} size={19} />
        <Icon name="arrow-top-right" size={16} color={colors.dim} />
      </View>
      <Text style={styles.metricLabel}>{title}</Text>
      <View style={styles.metricValue}>
        <Text style={styles.count}>{value}</Text>
        <Text style={ui.muted}>{detail}</Text>
      </View>
    </Pressable>
  );
}

export default function Index() {
  const router = useRouter();
  const { connection, servers, home, snapshot, working, refresh } = useDashboard();
  const direct = useDirectServers();
  const demo = !connection && !direct.servers.length;
  const monitors = (connection || demo ? servers : []).filter(entity => ['binary_sensor', 'device_tracker', 'switch'].includes(domainOf(entity)));
  const devices = (connection || demo ? home : []).filter(entity => ['light', 'switch', 'fan'].includes(domainOf(entity)));
  const time = (connection || demo ? snapshot.refreshedAt : direct.refreshedAt)?.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const status = demo ? 'Modo demo' : connection ? (snapshot.stale ? 'Sin conexión' : 'Conectado') : 'Servidores directos';
  const online = monitors.filter(isOnline).length + direct.servers.filter(server => direct.statuses[server.id]?.state === 'online').length;
  const total = monitors.length + direct.servers.length;
  return (
    <Screen>
      <View style={ui.section}>
        <View style={styles.brand}>
          <View style={styles.logo}><Icon name="connection" color={colors.dark} size={24} /></View>
          <Text style={styles.brandText}>Nexo</Text>
        </View>
        <Text style={styles.mode}>{status}</Text>
      </View>
      <View style={styles.hero}>
        <View importantForAccessibility="no-hide-descendants" style={styles.orbitOuter} />
        <View importantForAccessibility="no-hide-descendants" style={styles.orbitInner} />
        <View style={styles.heroMark}><Icon name="lan-connect" color="#475D24" size={39} /></View>
        <Text accessibilityRole="header" style={styles.heroTitle}>{'Tu centro\nde control'}</Text>
        <Text style={styles.heroDetail}>Casa y servidores desde el móvil.</Text>
        <View style={styles.heroFooter}>
          <Text style={styles.heroStatus}>{time ? 'Actualizado a las ' + time : demo ? 'Datos de demostración' : 'Consulta el estado de tus equipos'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Actualizar panel" disabled={Boolean(working || direct.working)}
            onPress={() => {
              if (demo || connection) void refresh();
              if (direct.servers.length) void direct.refreshAll();
            }} style={styles.refresh}>
            <Icon name="refresh" color={colors.dark} size={22} />
          </Pressable>
        </View>
      </View>
      <Section title="Resumen" />
      <View style={styles.metrics}>
        <SummaryCard title="Servidores" value={total ? online + '/' + total : '–'}
          detail="en línea" icon="server" onPress={() => router.push('/servidores')} />
        <SummaryCard title="Dispositivos" value={String(devices.filter(entity => entity.state === 'on').length)}
          detail="encendidos" icon="lightbulb-outline" onPress={() => router.push('/casa')} />
      </View>
      <Section title="Control rápido" detail="Ver casa" onPress={() => router.push('/casa')} />
      <EntityList entities={devices.slice(0, 3)} empty="Tus luces, enchufes y ventiladores aparecerán aquí." />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logo: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.lime },
  brandText: { color: colors.white, fontSize: 25, fontWeight: '800', letterSpacing: -1.1 },
  mode: { color: colors.lime, backgroundColor: '#252E1B', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 99, fontWeight: '700', fontSize: 11 },
  hero: { backgroundColor: colors.lime, borderRadius: 22, paddingHorizontal: 19, paddingTop: 20, paddingBottom: 10, gap: 10, overflow: 'hidden' },
  heroTitle: { color: colors.dark, fontSize: 42, lineHeight: 42, fontWeight: '900', letterSpacing: -2.8 },
  heroDetail: { color: '#3A4A20', fontSize: 13, fontWeight: '600' },
  heroFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#BBD96A' },
  heroStatus: { fontSize: 12, color: '#36451D', fontWeight: '700', flexShrink: 1 },
  refresh: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  orbitOuter: { position: 'absolute', width: 205, height: 205, borderRadius: 103, right: -42, top: -58, borderWidth: 1, borderColor: '#B1CE60' },
  orbitInner: { position: 'absolute', width: 153, height: 153, borderRadius: 77, right: -16, top: -32, borderWidth: 1, borderColor: '#B1CE60' },
  heroMark: { position: 'absolute', right: 29, top: 27, transform: [{ rotate: '-15deg' }] },
  metrics: { flexDirection: 'row', gap: 11 },
  metric: { flex: 1, minWidth: 0 },
  metricLabel: { color: colors.white, fontSize: 13, fontWeight: '700' },
  metricValue: { flexDirection: 'row', alignItems: 'baseline', gap: 5, flexWrap: 'wrap' },
  count: { color: colors.white, fontSize: 29, fontWeight: '800', letterSpacing: -1.1 },
});
