import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { usePreferences } from '../lib/preferences';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { colors } = usePreferences();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.white }]}>{label}</Text>
      <TextInput {...props} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false}
        placeholderTextColor={colors.dim} style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.line, color: colors.white }, props.multiline && styles.multiline]} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontWeight: '700', fontSize: 13 },
  input: { borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 11, minHeight: 46, fontSize: 15 },
  multiline: { minHeight: 82, textAlignVertical: 'top' },
});
