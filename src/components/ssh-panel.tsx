import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useIntegrations } from '../lib/integrations';
import { nativeNetwork } from '../lib/native-network';
import type { Profile } from '../lib/network-api';
import { useServiceTask } from '../lib/service-task';
import { Button, colors, Feedback, Section, ui } from './panel';

function Terminal({ profile, transport }: { profile: Profile; transport: NonNullable<typeof nativeNetwork> }) {
  const task = useServiceTask();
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
        <ScrollView ref={scroll} nestedScrollEnabled style={styles.console}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
          <Text selectable style={styles.output}>{transcript || 'Esperando al servidor…'}</Text>
        </ScrollView>
      ) : null}
      {session ? (
        <>
          <TextInput accessibilityLabel="Entrada de la terminal SSH" placeholder="Escribe un comando"
            placeholderTextColor={colors.dim} autoCapitalize="none" autoCorrect={false}
            autoComplete="off" spellCheck={false} value={command} onChangeText={setCommand}
            returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => send(command + '\n')}
            style={styles.input} />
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
  const router = useRouter();
  const { profiles, ready } = useIntegrations();
  const profile = profiles.ssh;
  const configure = () => router.push('/ajustes');

  return (
    <View style={ui.card}>
      <Section title="Terminal SSH" detail={profile ? 'Configurar' : undefined} onPress={profile ? configure : undefined} />
      {!nativeNetwork ? <Text style={ui.muted}>Disponible en la compilación nativa de Android.</Text>
        : !ready ? <Text style={ui.muted}>Cargando conexión…</Text>
        : profile ? <Terminal profile={profile} transport={nativeNetwork} />
        : <Button secondary onPress={configure}>Configurar SSH</Button>}
    </View>
  );
}

const styles = StyleSheet.create({
  console: { height: 240, flexGrow: 0, backgroundColor: colors.bg, borderRadius: 12 },
  output: { color: colors.white, fontFamily: 'monospace', fontSize: 13, lineHeight: 19, padding: 12 },
  input: {
    backgroundColor: colors.bg, borderColor: colors.line, borderWidth: 1, borderRadius: 12,
    color: colors.white, fontFamily: 'monospace', minHeight: 46, paddingHorizontal: 12,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
