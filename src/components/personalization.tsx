import { Pressable, StyleSheet, Switch, Text, View, type ColorValue } from 'react-native';
import { accents, defaults, supportsMaterial, usePreferences } from '../lib/preferences';
import { Button, Feedback, Icon, Section, usePanel, type IconName } from './panel';

const themes = [
  { value: 'dark', label: 'Oscuro', icon: 'weather-night' },
  { value: 'light', label: 'Claro', icon: 'white-balance-sunny' },
  { value: 'system', label: 'Sistema', icon: 'cellphone' },
] as const;

function Choice({ label, selected, onPress, icon, swatch, disabled }: {
  label: string; selected: boolean; onPress: () => void; icon?: IconName;
  swatch?: ColorValue; disabled: boolean;
}) {
  const { colors, ui } = usePanel();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        { borderColor: selected ? colors.lime : colors.line, backgroundColor: selected ? colors.tile : colors.panel },
        pressed && styles.pressed,
      ]}>
      {swatch ? <View style={[styles.swatch, { backgroundColor: swatch }]} /> : null}
      {icon ? <Icon name={icon} size={17} color={selected ? colors.lime : colors.dim} /> : null}
      <Text style={ui.rowTitle}>{label}</Text>
      {selected ? <Icon name="check" size={16} /> : null}
    </Pressable>
  );
}

function Toggle({ title, detail, value, disabled, onChange }: {
  title: string; detail: string; value: boolean; disabled: boolean; onChange: (value: boolean) => void;
}) {
  const { colors, ui } = usePanel();
  return (
    <View style={ui.row}>
      <View style={ui.rowBody}>
        <Text style={ui.rowTitle}>{title}</Text>
        <Text style={ui.muted}>{detail}</Text>
      </View>
      <Switch value={value} disabled={disabled} onValueChange={onChange}
        accessibilityLabel={title} accessibilityHint={detail}
        trackColor={{ false: colors.line, true: colors.lime }}
        thumbColor={value ? colors.dark : colors.dim} />
    </View>
  );
}

export function Personalization() {
  const { prefs, ready, error, update, dark } = usePreferences();
  const { ui } = usePanel();
  return (
    <>
      <Feedback error text={error} />
      <View style={ui.card}>
        <Section title="Apariencia" />
        <Text style={ui.rowTitle}>Tema</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Tema" style={styles.choices}>
          {themes.map(({ value, label, icon }) => (
            <Choice key={value} label={label} icon={icon} selected={prefs.theme === value}
              disabled={!ready} onPress={() => update({ theme: value })} />
          ))}
        </View>
        <Text style={ui.rowTitle}>Color de la interfaz</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Color de la interfaz" style={styles.choices}>
          <Choice label="Material You" icon="palette-outline"
            selected={supportsMaterial && prefs.accent === 'material'}
            disabled={!ready || !supportsMaterial} onPress={() => update({ accent: 'material' })} />
          {(Object.keys(accents) as (keyof typeof accents)[]).map(key => (
            <Choice key={key} label={accents[key].label} swatch={accents[key][dark ? 'dark' : 'light']}
              selected={prefs.accent === key || (key === 'lime' && !supportsMaterial && prefs.accent === 'material')}
              disabled={!ready} onPress={() => update({ accent: key })} />
          ))}
        </View>
        <Text style={ui.muted}>{supportsMaterial
          ? 'Material You usa la paleta del sistema generada a partir de tu fondo de pantalla.'
          : 'Los colores dinámicos de Material You están disponibles en Android 12 o posterior.'}</Text>
      </View>
      <View style={ui.card}>
        <Section title="Inicio y navegación" />
        <Toggle title="Diseño compacto" detail="Reduce el espacio entre tarjetas y filas."
          value={prefs.compact} disabled={!ready} onChange={compact => update({ compact })} />
        <Toggle title="Etiquetas de pestañas" detail="Muestra los nombres debajo de los iconos."
          value={prefs.tabLabels} disabled={!ready} onChange={tabLabels => update({ tabLabels })} />
        <Toggle title="Resumen de conexiones" detail="Muestra el estado de tus servicios en Inicio."
          value={prefs.dashboardSummary} disabled={!ready} onChange={dashboardSummary => update({ dashboardSummary })} />
      </View>
      <View style={ui.card}>
        <Section title="Terminal SSH" />
        <Text style={ui.rowTitle}>Tamaño de texto</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Tamaño de texto de la terminal" style={styles.choices}>
          {([13, 16, 19] as const).map(size => (
            <Choice key={size} label={String(size)} selected={prefs.terminalFontSize === size}
              disabled={!ready} onPress={() => update({ terminalFontSize: size })} />
          ))}
        </View>
        <Toggle title="Seguir la salida" detail="Desplaza la terminal al final cuando llega texto nuevo."
          value={prefs.terminalAutoScroll} disabled={!ready}
          onChange={terminalAutoScroll => update({ terminalAutoScroll })} />
      </View>
      <View style={ui.card}>
        <Section title="Explorador de archivos" />
        <Toggle title="Carpetas primero" detail="Agrupa las carpetas antes de los archivos."
          value={prefs.foldersFirst} disabled={!ready} onChange={foldersFirst => update({ foldersFirst })} />
      </View>
      <View style={ui.card}>
        <Section title="Preferencias" />
        <Text style={ui.muted}>Recupera los valores originales y conserva tus conexiones guardadas.</Text>
        <Button secondary disabled={!ready} onPress={() => update(defaults)}>Restablecer preferencias</Button>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44,
    paddingVertical: 8, paddingHorizontal: 11, borderWidth: 1, borderRadius: 14,
  },
  swatch: { width: 15, height: 15, borderRadius: 8 },
  pressed: { opacity: .65 },
});
