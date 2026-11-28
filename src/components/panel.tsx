import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDashboard } from '../lib/dashboard';
import { useDirectServers } from '../lib/direct-servers';
import { actionFor, domainOf, isAvailable, nameOf, type Entity } from '../lib/home-assistant';

export const colors = {
  bg: '#111310', panel: '#1B1E19', line: '#30352A', white: '#F3F4EA',
  dim: '#A8B0A0', lime: '#D9FC76', dark: '#1B2709', bad: '#FFAA98',
};

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color = colors.lime }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

export function Screen({ children }: { children: ReactNode }) {
  const { connection, startup, working, message, refresh } = useDashboard();
  const direct = useDirectServers();
  const refreshPanel = () => {
    if (connection || !direct.servers.length) void refresh();
    if (direct.servers.length) void direct.refreshAll();
  };
  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={working === 'refresh' || direct.working === 'refresh'} onRefresh={refreshPanel} tintColor={colors.lime} />}
        contentContainerStyle={ui.scroll}>
        {startup || !direct.ready ? <ActivityIndicator color={colors.lime} accessibilityLabel="Cargando panel" /> : (
          <>
            {message ? (
              <Text accessibilityLiveRegion="polite" style={[ui.notice, message.error && ui.error]}>{message.text}</Text>
            ) : null}
            {children}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Button({ children, onPress, secondary, disabled }: {
  children: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => [ui.button, secondary && ui.secondary, (pressed || disabled) && { opacity: .56 }]}>
      <Text style={[ui.buttonLabel, secondary && { color: colors.white }]}>{children}</Text>
    </Pressable>
  );
}

export function Section({ title, detail, onPress }: { title: string; detail?: string; onPress?: () => void }) {
  return (
    <View style={ui.section}>
      <Text accessibilityRole="header" style={ui.sectionTitle}>{title}</Text>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={ui.inline}>
          <Text style={ui.link}>{detail}</Text><Icon name="arrow-top-right" size={15} />
        </Pressable>
      ) : detail ? <Text style={ui.muted}>{detail}</Text> : null}
    </View>
  );
}

function entityIcon(entity: Entity): IconName {
  switch (domainOf(entity)) {
    case 'light': return 'lightbulb-outline';
    case 'switch': return 'power-socket-eu';
    case 'fan': return 'fan';
    case 'sensor': return 'chart-timeline-variant';
    case 'button':
    case 'input_button': return 'gesture-tap-button';
    default: return 'lan-check';
  }
}

function stateLabel(entity: Entity, server: boolean) {
  if (actionFor(entity) === 'press') return 'Acción manual';
  if (!isAvailable(entity)) return 'Sin datos';
  if (entity.state === 'on' || entity.state === 'off') {
    if (server) return entity.state === 'on' ? 'En línea' : 'Fuera de línea';
    if (domainOf(entity) === 'binary_sensor') return entity.state === 'on' ? 'Activo' : 'Inactivo';
    return entity.state === 'on' ? 'Encendido' : 'Apagado';
  }
  return entity.state + (entity.attributes.unit_of_measurement ? ' ' + entity.attributes.unit_of_measurement : '');
}

export function EntityList({ entities, server = false, empty }: { entities: Entity[]; server?: boolean; empty: string }) {
  const { act, working, snapshot } = useDashboard();
  const [pending, setPending] = useState<{ entity: Entity; action: string } | null>(null);
  if (!entities.length) return <Text style={[ui.card, ui.muted]}>{empty}</Text>;

  return (
    <View style={ui.list}>
      {entities.map(entity => {
        const domain = domainOf(entity);
        const isButton = ['button', 'input_button'].includes(domain);
        const name = nameOf(entity);
        const action = actionFor(entity);
        const disabled = Boolean(working) || snapshot.stale || !action;
        const active = entity.state === 'on';
        const requestAction = () => {
          if (!action) return;
          if (server || isButton) setPending({ entity, action });
          else void act(entity, action);
        };
        return (
          <View key={entity.entity_id} style={ui.row}>
            <View style={[ui.entityIcon, active && ui.entityIconActive]}>
              <Icon name={entityIcon(entity)} color={active ? colors.lime : colors.dim} />
            </View>
            <View style={ui.rowBody}>
              <Text style={ui.rowTitle} numberOfLines={2}>{name}</Text>
              <Text style={ui.muted} numberOfLines={2}>{stateLabel(entity, server)}</Text>
            </View>
            {working === entity.entity_id ? <ActivityIndicator color={colors.lime} accessibilityLabel="Enviando acción" />
              : isButton ? (
                <Pressable accessibilityRole="button" accessibilityLabel={'Ejecutar ' + name} accessibilityState={{ disabled }}
                  disabled={disabled} onPress={requestAction} style={[ui.action, disabled && { opacity: .45 }]}>
                  <Text style={ui.link}>Ejecutar</Text>
                </Pressable>
              ) : ['light', 'switch', 'fan'].includes(domain) ? (
                <Switch accessibilityLabel={name} value={active} onValueChange={requestAction} disabled={disabled}
                  trackColor={{ true: '#8FA953', false: '#494F43' }} thumbColor={active ? colors.lime : '#CACFC1'} />
              ) : server && domain === 'binary_sensor' ? (
                <View style={[ui.dot, { backgroundColor: active ? colors.lime : colors.dim }]} />
              ) : null}
          </View>
        );
      })}
      <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={ui.overlay}>
          {pending ? (
            <View style={ui.dialog} accessibilityViewIsModal>
              <Text accessibilityRole="header" style={ui.sectionTitle}>Confirmar acción</Text>
              <Text style={ui.muted}>
                {pending.action === 'press' ? 'Ejecutar' : pending.action === 'turn_on' ? 'Encender' : 'Apagar'}
                {' · ' + nameOf(pending.entity)}
              </Text>
              <Button disabled={Boolean(working) || snapshot.stale} onPress={() => {
                setPending(null);
                const current = entities.find(entity => entity.entity_id === pending.entity.entity_id);
                if (current) void act(current, pending.action);
              }}>Confirmar</Button>
              <Button secondary onPress={() => setPending(null)}>Cancelar</Button>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 16, paddingBottom: 22, gap: 18 },
  display: { color: colors.white, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1.9 },
  muted: { color: colors.dim, fontSize: 13, lineHeight: 19 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: colors.white, fontSize: 20, fontWeight: '700', letterSpacing: -.5, flexShrink: 1 },
  card: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 19, padding: 15, gap: 9 },
  link: { color: colors.lime, fontSize: 12, fontWeight: '700' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34 },
  list: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 19, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 72, paddingVertical: 10,
    borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  rowBody: { flex: 1 },
  rowTitle: { color: colors.white, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  entityIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#2C3228', alignItems: 'center', justifyContent: 'center' },
  entityIconActive: { backgroundColor: '#344127' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lime },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9 },
  button: { minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.lime },
  buttonLabel: { color: colors.dark, fontSize: 14, fontWeight: '800' },
  secondary: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  notice: { color: colors.lime, backgroundColor: colors.panel, borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 20 },
  error: { color: colors.bad },
  overlay: { flex: 1, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, borderRadius: 18, padding: 20, gap: 12, backgroundColor: colors.bg, borderColor: colors.line, borderWidth: 1 },
});
