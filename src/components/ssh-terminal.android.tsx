import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { SshTerminalProps } from './ssh-terminal';
import { usePreferences } from '../lib/preferences';
import terminalHtml from './ssh.terminal';

const source = { html: terminalHtml, baseUrl: 'https://terminal.nexo.invalid/' };
const shortcuts = [
  ['Esc', 'Esc', 'Escape'], ['Tab', 'Tab', 'Tabulador'], ['←', 'Left', 'Izquierda'], ['↑', 'Up', 'Arriba'],
  ['↓', 'Down', 'Abajo'], ['→', 'Right', 'Derecha'], ['Inicio', 'Home', 'Inicio'], ['Fin', 'End', 'Fin'],
  ['Pg↑', 'PageUp', 'Página anterior'], ['Pg↓', 'PageDown', 'Página siguiente'], ['Supr', 'Delete', 'Suprimir'],
] as const;

type Size = { cols: number; rows: number };

export function SshTerminal({ profile, transport, onClose }: SshTerminalProps) {
  const { prefs } = usePreferences();
  const web = useRef<WebView>(null);
  const size = useRef<Size>({ cols: 80, rows: 24 });
  const session = useRef<string | null>(null);
  const writes = useRef(Promise.resolve());
  const wakeReader = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [documentKey, setDocumentKey] = useState(0);
  const [state, setState] = useState<'connecting' | 'connected' | 'closed'>('connecting');
  const [error, setError] = useState('');
  const [control, setControl] = useState(false);
  const pendingControl = useRef(false);
  const [selected, setSelected] = useState(false);

  const inject = useCallback((method: string, ...args: unknown[]) => {
    web.current?.injectJavaScript('window.nexo?.' + method + '(...' + JSON.stringify(args)
      .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + '); true;');
  }, []);

  useEffect(() => {
    if (ready) inject('options', prefs.terminalFontSize, prefs.terminalAutoScroll);
  }, [inject, prefs.terminalAutoScroll, prefs.terminalFontSize, ready]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let id: string | undefined;
    let idle = 50;
    let reading = false;

    function closed(message: string) {
      if (!active) return;
      session.current = null;
      wakeReader.current = null;
      setState('closed');
      setError(message);
      if (id) void transport.sshClose(id).catch(() => {});
    }

    async function read(current: string) {
      reading = true;
      try {
        const packet = await transport.sshRead(current);
        if (!active) return;
        if (packet.data) inject('write', packet.data);
        if (packet.closed) {
          closed('');
          return;
        }
        idle = packet.data ? 32 : Math.min(Math.round(idle * 1.5), 450);
        timer = setTimeout(() => void read(current), idle);
      } catch {
        closed('Se perdió la conexión SSH.');
      } finally {
        reading = false;
      }
    }

    async function connect() {
      inject('reset');
      try {
        id = await transport.sshOpen(profile, size.current.cols, size.current.rows);
        if (!active) {
          await transport.sshClose(id);
          return;
        }
        session.current = id;
        const { cols, rows } = size.current;
        await transport.sshResize(id, cols, rows);
        if (!active) return;
        const opened = id;
        wakeReader.current = () => {
          idle = 32;
          if (!reading) {
            clearTimeout(timer);
            void read(opened);
          }
        };
        setState('connected');
        await read(id);
      } catch (failure) {
        closed(failure instanceof Error ? failure.message : 'No se pudo abrir la terminal SSH.');
      }
    }

    void connect();
    return () => {
      active = false;
      clearTimeout(timer);
      wakeReader.current = null;
      session.current = null;
      if (id) void transport.sshClose(id).catch(() => {});
    };
  }, [attempt, inject, profile, ready, transport]);

  function toggleControl(active: boolean) {
    pendingControl.current = active;
    setControl(active);
  }

  function send(data: string) {
    const id = session.current;
    if (!id || !data || data.length > 65536) return;
    if (pendingControl.current) {
      toggleControl(false);
      if (/^[a-z@\[\\\]\^_? ]$/i.test(data)) {
        data = data === '?' ? '\x7f' : String.fromCharCode(data.toUpperCase().charCodeAt(0) & 31);
      }
    }
    writes.current = writes.current.then(async () => {
      if (session.current !== id) return;
      await transport.sshWrite(id, data);
      if (session.current === id) wakeReader.current?.();
    }).catch(() => {
      if (session.current === id) setError('No se pudo enviar la entrada al servidor.');
    });
  }

  function onMessage(event: WebViewMessageEvent) {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      switch (message?.type) {
        case 'ready': setReady(true); break;
        case 'keyboard':
          if (session.current) void transport.sshShowKeyboard().catch(() => {});
          break;
        case 'input':
          if (typeof message.data === 'string') send(message.data);
          break;
        case 'selection': setSelected(message.active === true); break;
        case 'copy':
          if (typeof message.data === 'string' && message.data) {
            void Clipboard.setStringAsync(message.data)
              .then(() => ToastAndroid.show('Copiado al portapapeles.', ToastAndroid.SHORT))
              .catch(() => setError('No se pudo copiar la salida.'));
          }
          break;
        case 'resize': {
          const { cols, rows } = message;
          if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || cols > 500 || rows < 1 || rows > 300) return;
          size.current = { cols, rows };
          const id = session.current;
          if (id) void transport.sshResize(id, cols, rows).catch(() => {});
          break;
        }
      }
    } catch {
      // Ignore malformed messages from the document.
    }
  }

  const connected = state === 'connected';

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <Key label="‹" description="Volver a servidores y cerrar terminal" onPress={onClose} />
          <View style={styles.identity}>
            <Text style={styles.title} numberOfLines={1}>{profile.name || profile.host}</Text>
            <Text style={styles.muted} numberOfLines={1}>{profile.user}@{profile.host}</Text>
          </View>
          <Text accessibilityLiveRegion="polite" style={connected ? styles.online : styles.muted}>
            {connected ? 'Conectado' : state === 'connecting' ? 'Conectando…' : 'Desconectado'}
          </Text>
          {state === 'closed' ? (
            <Key label="Reintentar" onPress={() => {
              setError('');
              toggleControl(false);
              setState('connecting');
              if (!ready) setDocumentKey(value => value + 1);
              setAttempt(value => value + 1);
            }} />
          ) : null}
        </View>
        {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        <WebView key={documentKey} ref={web} source={source} onMessage={onMessage} style={styles.web}
          originWhitelist={['*']} onShouldStartLoadWithRequest={request =>
            request.url === 'about:blank' || request.url === source.baseUrl}
          allowFileAccess={false} setSupportMultipleWindows={false} keyboardDisplayRequiresUserAction={false}
          onError={() => { setReady(false); setState('closed'); setError('No se pudo cargar la terminal.'); }}
          onRenderProcessGone={() => { setReady(false); setState('closed'); setError('La terminal se cerró. Vuelve a abrirla desde Servidores.'); }}
        />
        <View style={styles.toolbar}>
          <Key label="⌨" description="Abrir teclado" onPress={() => {
            web.current?.requestFocus();
            inject('focus');
          }} disabled={!connected} />
          <Key label="Ctrl" active={control} disabled={!connected} onPress={() => toggleControl(!pendingControl.current)} />
          <Key label="^C" description="Enviar Control C" disabled={!connected} onPress={() => {
            toggleControl(false);
            send('\x03');
          }} />
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.keys}>
            {shortcuts.map(([label, key, description]) => (
              <Key key={key} label={label} description={description} disabled={!connected}
                onPress={() => inject('key', key)} />
            ))}
            <Key label={selected ? "Copiar selección" : "Copiar pantalla"} disabled={!ready} onPress={() => inject('copy')} />
            <Key label="Pegar" disabled={!connected} onPress={() => {
              void Clipboard.getStringAsync().then(value => {
                if (value) inject('paste', value);
              }).catch(() => setError('No se pudo leer el portapapeles.'));
            }} />
          </ScrollView>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function Key({ label, description = label, active, disabled, onPress }: {
  label: string; description?: string; active?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={description} accessibilityState={{ disabled, selected: active }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.key, active && styles.active, (pressed || disabled) && styles.dim]}>
      <Text style={styles.keyText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0a1010' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8, gap: 10 },
  identity: { flex: 1 },
  title: { color: '#edf6f1', fontWeight: '700', fontSize: 16 },
  muted: { color: '#a0b0aa', fontSize: 12 },
  online: { color: '#8de8b0', fontSize: 12 },
  error: { padding: 10, color: '#ffc0ba' },
  web: { flex: 1, backgroundColor: '#101515' },
  toolbar: { flexDirection: 'row', gap: 4, padding: 6, borderTopColor: '#263330', borderTopWidth: 1 },
  keys: { gap: 4, paddingRight: 4 },
  key: { minWidth: 44, minHeight: 46, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 8, borderRadius: 8, backgroundColor: '#202e2b' },
  active: { backgroundColor: '#346148' },
  dim: { opacity: 0.52 },
  keyText: { color: '#e1ede8', fontWeight: '700', fontSize: 13 },
});
