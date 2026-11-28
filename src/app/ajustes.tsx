import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Button, Icon, Screen, Section, ui } from '../components/panel';
import { Field } from '../components/field';
import { useDashboard } from '../lib/dashboard';
import type { Connection } from '../lib/home-assistant';

function ConnectionForm({ connection }: { connection: Connection | null }) {
  const { working, save, disconnect } = useDashboard();
  const [url, setUrl] = useState(connection?.url ?? '');
  const [token, setToken] = useState('');
  const [ids, setIds] = useState(connection?.serverIds.join(',\n') ?? '');

  return (
    <>
      <View style={ui.card}>
        <Field label="Dirección HTTPS" editable={!working} value={url} onChangeText={setUrl}
          placeholder="https://casa.example.com" keyboardType="url" />
        <Field label="Token de acceso" editable={!working} value={token} onChangeText={setToken}
          placeholder={connection ? 'Deja vacío para conservarlo en la misma dirección' : 'Token de larga duración'}
          secureTextEntry />
        <Field label="Entidades de servidor" editable={!working} value={ids} onChangeText={setIds}
          placeholder={'binary_sensor.nas,\nbutton.encender_nas'} multiline />
        <Text style={ui.muted}>Separa los identificadores con comas o saltos de línea. Puedes copiarlos desde Home Assistant.</Text>
      </View>
      <Button disabled={Boolean(working)} onPress={async () => {
        const storedToken = connection?.url === url.trim().replace(/\/$/, '') ? connection.token : '';
        if (await save(url, token.trim() || storedToken, ids)) setToken('');
      }}>{working === 'connect' ? 'Conectando…' : connection ? 'Guardar cambios' : 'Probar y conectar'}</Button>
      {connection ? (
        <Button secondary disabled={Boolean(working)} onPress={() => void disconnect()}>Desconectar y volver a la demo</Button>
      ) : null}
    </>
  );
}

export default function Ajustes() {
  const { connection } = useDashboard();
  return (
    <Screen>
      <Text accessibilityRole="header" style={ui.display}>Ajustes</Text>
      <Section title="Home Assistant" />
      {Platform.OS === 'web' ? (
        <View style={ui.card}>
          <Icon name="cellphone" />
          <Text style={ui.rowTitle}>Vista de demostración</Text>
          <Text style={ui.muted}>Abre Nexo en Android o iOS para conectar Home Assistant y guardar el token en el dispositivo.</Text>
        </View>
      ) : (
        <>
          <Text style={ui.muted}>Conecta tu instancia para ver dispositivos y ejecutar las acciones que ya tengas configuradas.</Text>
          <ConnectionForm key={connection?.url ?? 'demo'} connection={connection} />
        </>
      )}
    </Screen>
  );
}
