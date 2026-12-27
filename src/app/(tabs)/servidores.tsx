import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Field } from '../../components/field';
import { listServers } from '../../lib/ssh-list';
import { Button, Icon, PageHeader, Screen, usePanel } from '../../components/panel';
import { useIntegrations } from '../../lib/integrations';
import { nativeNetwork } from '../../lib/native-network';

export default function Servidores() {
  const router = useRouter();
  const { colors, ui } = usePanel();
  const { sshServers, ready } = useIntegrations();
  const [search, setSearch] = useState('');
  const [alphabetical, setAlphabetical] = useState(false);
  const servers = listServers(sshServers, search, alphabetical);
  return (
    <Screen>
      <PageHeader title="Servidores" icon="console" />
      {nativeNetwork ? (
        <>
          <Button onPress={() => router.push({ pathname: '/conexion', params: { service: 'ssh' } })}>
            Añadir servidor SSH
          </Button>
          {!ready ? <Text style={ui.muted}>Cargando servidores…</Text> : null}
          {ready && !sshServers.length ? <Text style={ui.muted}>Añade un servidor para abrir tu primera terminal.</Text> : null}
          {sshServers.length > 1 || search ? (
            <>
              <Field label="Buscar servidor" placeholder="Nombre, usuario, host o puerto" value={search} onChangeText={setSearch} />
              <View style={ui.metrics}>
                <Button secondary onPress={() => setAlphabetical(value => !value)}>
                  {alphabetical ? 'Orden: A–Z' : 'Orden: guardado'}
                </Button>
                {search ? <Button secondary onPress={() => setSearch('')}>Limpiar búsqueda</Button> : null}
              </View>
              <Text style={ui.muted}>{servers.length ? servers.length + ' de ' + sshServers.length : 'Ningún servidor coincide.'}</Text>
            </>
          ) : null}
          {servers.map(({ id, profile }) => (
            <View key={id} style={[ui.card, styles.server]}>
              <Pressable accessibilityRole="button" accessibilityLabel={'Abrir terminal de ' + (profile.name || profile.host)}
                onPress={() => router.push({ pathname: '/terminal/[id]', params: { id } })}
                style={({ pressed }) => [styles.connection, pressed && styles.pressed]}>
                <View style={ui.entityIcon}><Icon name="console" /></View>
                <View style={ui.rowBody}>
                  <Text style={ui.rowTitle}>{profile.name || profile.host}</Text>
                  <Text style={ui.muted}>{profile.user} · {profile.host}:{profile.port}</Text>
                </View>
                <Icon name="chevron-right" color={colors.dim} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={'Editar ' + (profile.name || profile.host)}
                style={styles.edit} onPress={() => router.push({ pathname: '/conexion', params: { service: 'ssh', id } })}>
                <Icon name="pencil-outline" size={20} color={colors.dim} />
              </Pressable>
            </View>
          ))}
        </>
      ) : <Text style={ui.muted}>SSH está disponible en la compilación nativa de Android.</Text>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  server: { flexDirection: 'row', alignItems: 'center', padding: 0, gap: 0 },
  connection: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  edit: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  pressed: { opacity: 0.65 },
});
