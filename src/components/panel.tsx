import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDirectServers } from '../lib/direct-servers';

export const colors = {
  bg: '#111310', panel: '#1B1E19', line: '#30352A', white: '#F3F4EA',
  dim: '#A8B0A0', lime: '#D9FC76', dark: '#1B2709', bad: '#FFAA98',
};

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color = colors.lime }: { name: IconName; size?: number; color?: string }) {
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}

export function Screen({ children }: { children: ReactNode }) {
  const direct = useDirectServers();
  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={direct.working === 'refresh'} onRefresh={() => void direct.refreshAll()} tintColor={colors.lime} />}
        contentContainerStyle={ui.scroll}>
        {!direct.ready ? <ActivityIndicator color={colors.lime} accessibilityLabel="Cargando panel" /> : children}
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

export type PendingAction = { title: string; detail: string; execute: () => void };

export function Confirm({ pending, onClose }: { pending: PendingAction | null; onClose: () => void }) {
  return (
    <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={ui.overlay}>
        {pending ? (
          <View style={ui.dialog} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={ui.sectionTitle}>{pending.title}</Text>
            <Text style={ui.muted}>{pending.detail}</Text>
            <Button onPress={() => {
              onClose();
              pending.execute();
            }}>Confirmar</Button>
            <Button secondary onPress={onClose}>Cancelar</Button>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

export function Feedback({ text, error }: { text: string; error?: boolean }) {
  return text ? <Text accessibilityLiveRegion="polite" style={[ui.notice, error && ui.error]}>{text}</Text> : null;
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
