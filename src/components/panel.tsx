import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePreferences, type Palette } from '../lib/preferences';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: ColorValue }) {
  const { colors } = usePreferences();
  return <MaterialCommunityIcons name={name} size={size} color={color ?? colors.lime} />;
}

export function Screen({ children }: { children: ReactNode }) {
  const { ui } = usePanel();
  return (
    <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'android' ? 'padding' : undefined}>
      <SafeAreaView style={ui.screen} edges={['top']}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={ui.scroll}>
          {children}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

export function PageHeader({ title, icon }: { title: string; icon: IconName }) {
  const { ui } = usePanel();
  return (
    <View style={ui.pageHeader}>
      <Text accessibilityRole="header" style={ui.display}>{title}</Text>
      <View style={ui.entityIcon}><Icon name={icon} /></View>
    </View>
  );
}

export function Metric({ value, label }: { value: string; label: string }) {
  const { ui } = usePanel();
  return (
    <View style={ui.metric}>
      <Text style={ui.metricValue}>{value}</Text>
      <Text style={ui.muted}>{label}</Text>
    </View>
  );
}

export function Button({ children, onPress, secondary, disabled, selected }: {
  children: string; onPress: () => void; secondary?: boolean; disabled?: boolean; selected?: boolean;
}) {
  const { colors, ui } = usePanel();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled, selected }}
      style={({ pressed }) => [ui.button, secondary && ui.secondary, (pressed || disabled) && { opacity: .56 }]}>
      <Text style={[ui.buttonLabel, secondary && { color: colors.white }]}>{children}</Text>
    </Pressable>
  );
}

export function Section({ title, detail, onPress }: { title: string; detail?: string; onPress?: () => void }) {
  const { ui } = usePanel();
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
  const { ui } = usePanel();
  return (
    <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={ui.overlay}>
        {pending ? (
          <View style={ui.dialog} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={ui.sectionTitle}>{pending.title}</Text>
            <ScrollView style={{ flexShrink: 1 }}>
              <Text style={ui.muted}>{pending.detail}</Text>
            </ScrollView>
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
  const { ui } = usePanel();
  return text ? <Text accessibilityLiveRegion="polite" style={[ui.notice, error && ui.error]}>{text}</Text> : null;
}

export function usePanel() {
  const { colors, prefs } = usePreferences();
  const ui = useMemo(() => panelStyles(colors, prefs.compact), [colors, prefs.compact]);
  return { colors, ui };
}

const panelStyles = (colors: Palette, compact: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 30, gap: compact ? 10 : 16 },
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flex: 1, minWidth: 100, padding: 11, backgroundColor: colors.bg, borderRadius: 12, gap: 3 },
  metricValue: { color: colors.lime, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  display: { color: colors.white, flexShrink: 1, fontSize: 36, lineHeight: 40, fontWeight: '800', letterSpacing: -1.9 },
  muted: { color: colors.dim, fontSize: 14, lineHeight: 20 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: colors.white, fontSize: 20, fontWeight: '700', letterSpacing: -.5, flexShrink: 1 },
  card: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: compact ? 12 : 16, gap: compact ? 8 : 12 },
  link: { color: colors.lime, fontSize: 12, fontWeight: '700' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34 },
  list: { backgroundColor: colors.panel, borderColor: colors.line, borderWidth: 1, borderRadius: 19, paddingHorizontal: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: compact ? 56 : 72, paddingVertical: 10,
    borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  rowBody: { flex: 1 },
  rowTitle: { color: colors.white, fontSize: 14, fontWeight: '700', marginBottom: 2 },
  entityIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.lime },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9 },
  button: { minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.lime },
  buttonLabel: { color: colors.dark, fontSize: 14, fontWeight: '800' },
  secondary: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.line },
  notice: { color: colors.lime, backgroundColor: colors.panel, borderRadius: 10, padding: 12, fontSize: 13, lineHeight: 20 },
  error: { color: colors.bad },
  overlay: { flex: 1, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { maxHeight: '90%', width: '100%', maxWidth: 380, borderRadius: 18, padding: 20, gap: 12, backgroundColor: colors.bg, borderColor: colors.line, borderWidth: 1 },
});
