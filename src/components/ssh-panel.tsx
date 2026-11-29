import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useIntegrations } from '../lib/integrations';
import { nativeNetwork } from '../lib/native-network';
import type { Profile } from '../lib/network-api';
import { usePreferences } from '../lib/preferences';
import { useServiceTask } from '../lib/service-task';
import { Button, Feedback, Icon, Section, usePanel } from './panel';

function Terminal({ profile, transport }: { profile: Profile; transport: NonNullable<typeof nativeNetwork> }) {
  const { colors, ui } = usePanel();
  const task = useServiceTask();
  const { prefs } = usePreferences();
  const fontSize = prefs.terminalFontSize;
  const [session, setSession] = useState<string | null>(null);
  const [output, setOutput] = useState('');
  const [command, setCommand] = useState('');
  const [status, setStatus] = useState('');
  const current = useRef<string | null>(null);
  const generation = useRef(0);
  const scroll = useRef<ScrollView>(null);

  const disconnect = useCallback(() => {
    generation.current += 1;
    const id = current.current;
    current.current = null;
    if (id) void transport.sshClose(id).catch(() => {});
    setSession(null);
    setCommand('');
  }, [transport]);

  useFocusEffect(useCallback(() => disconnect, [disconnect]));

  useEffect(() => {
    if (!session) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read(id: string) {
      try {
        const packet = await transport.sshRead(id);
        if (!active || current.current !== id) return;
        if (packet.data) setOutput(previous => (previous + packet.data).slice(-24000));
        if (packet.closed) {
          disconnect();
          setStatus('Sesión cerrada.');
        } else {
          timer = setTimeout(() => void read(id), 140);
        }
      } catch {
        if (!active || current.current !== id) return;
        disconnect();
        setStatus('Se perdió la conexión SSH.');
      }
    }
    void read(session);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [disconnect, session, transport]);

  function connect() {
    void task.run(async () => {
      const attempt = generation.current;
      setOutput('');
      setStatus('');
      const id = await transport.sshOpen(profile);
      if (generation.current !== attempt) {
        await transport.sshClose(id);
        return;
      }
      current.current = id;
      setSession(id);
    });
  }

  function send(data: string) {
    const id = current.current;
    if (!id || task.busy) return;
    void task.run(async () => {
      await transport.sshWrite(id, data);
      setCommand('');
    });
  }

  // A dumb PTY provides a line-oriented shell. Strip formatting from programs that still emit it.
  const transcript = output.replace(/\u001b\][^\u0007]*?(?:\u0007|\u001b\\)/g, '')
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\r/g, '');

  return (
    <>
      <Text style={ui.muted}>{profile.user} · {profile.host}</Text>
      <Feedback text={task.error} error />
      <Feedback text={status} />
      {session || output ? (
        <ScrollView ref={scroll} nestedScrollEnabled style={[styles.console, { backgroundColor: colors.bg }]}
          onContentSizeChange={prefs.terminalAutoScroll ? () => scroll.current?.scrollToEnd({ animated: false }) : undefined}>
          <Text selectable style={[styles.output, { color: colors.white, fontSize, lineHeight: fontSize + 6 }]}>{transcript || 'Esperando al servidor…'}</Text>
        </ScrollView>
      ) : null}
      {session ? (
        <>
          <TextInput accessibilityLabel="Entrada de la terminal SSH" placeholder="Escribe un comando"
            placeholderTextColor={colors.dim} autoCapitalize="none" autoCorrect={false}
            autoComplete="off" spellCheck={false} value={command} onChangeText={setCommand}
            returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => send(command + '\n')}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.line, color: colors.white, fontSize }]} />
          <View style={styles.actions}>
            <Button disabled={task.busy} onPress={() => send(command + '\n')}>Enviar</Button>
            <Button secondary disabled={task.busy} onPress={() => send('\u0003')}>Ctrl+C</Button>
            <Button secondary onPress={() => {
              disconnect();
              setStatus('Sesión cerrada.');
            }}>Desconectar</Button>
          </View>
        </>
      ) : <Button disabled={task.busy} onPress={connect}>{task.busy ? 'Conectando…' : 'Abrir terminal'}</Button>}
    </>
  );
}

export function SshPanel() {
  const { colors, ui } = usePanel();
  const router = useRouter();
  const { sshServers, ready } = useIntegrations();
  const [selectedId, setSelectedId] = useState<string>();
  const selected = sshServers.find(server => server.id === selectedId) ?? sshServers[0];
  const configure = () => router.push('/ajustes');

  if (!nativeNetwork) return <Text style={ui.muted}>SSH está disponible en la compilación nativa de Android.</Text>;
  if (!ready) return <Text style={ui.muted}>Cargando servidores…</Text>;

  return (
    <>
      <View style={ui.card}>
        <Section title="Conexiones SSH" />
        {sshServers.map(({ id, profile }) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === id }}
            onPress={() => setSelectedId(id)} style={({ pressed }) => [styles.server, { borderColor: colors.line }, (pressed || selected?.id === id) && { backgroundColor: colors.bg, borderColor: colors.lime }]}>
            <Icon name="server" size={20} color={selected?.id === id ? colors.lime : colors.dim} />
            <View style={ui.rowBody}>
              <Text style={ui.rowTitle}>{profile.name || profile.host}</Text>
              <Text style={ui.muted}>{profile.user} · {profile.host}:{profile.port}</Text>
            </View>
            {selected?.id === id ? <Icon name="check" size={18} /> : null}
          </Pressable>
        ))}
        <Button secondary onPress={configure}>{selected ? 'Gestionar servidores' : 'Configurar SSH'}</Button>
      </View>
      {selected ? (
        <View style={ui.card}>
          <Section title="Terminal SSH" />
          <Terminal key={selected.id} profile={selected.profile} transport={nativeNetwork} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  server: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 56, borderRadius: 12, borderWidth: 1 },
  console: { height: 240, flexGrow: 0, borderRadius: 12 },
  output: { fontFamily: 'monospace', padding: 12 },
  input: {
    borderWidth: 1, borderRadius: 12,
    fontFamily: 'monospace', minHeight: 46, paddingHorizontal: 12,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
