import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors } from './panel';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...props} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false}
        placeholderTextColor={colors.dim} style={[styles.input, props.multiline && styles.multiline]} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.white, fontWeight: '700', fontSize: 13 },
  input: { backgroundColor: colors.bg, borderColor: colors.line, borderWidth: 1, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 11, minHeight: 46, color: colors.white, fontSize: 15 },
  multiline: { minHeight: 82, textAlignVertical: 'top' },
});
