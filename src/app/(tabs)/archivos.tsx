import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field } from '../../components/field';
import { Button, Feedback, Icon, PageHeader, Screen, Section, usePanel, type IconName } from '../../components/panel';
import { connectionStatus, useIntegrations } from '../../lib/integrations';
import { nativeNetwork, type SmbEntry, type SmbProgress } from '../../lib/native-network';
import { formatBytes, type Profile } from '../../lib/network-api';
import { usePreferences } from '../../lib/preferences';
import { refreshAfterChange } from '../../lib/refresh-after-change';

type Transfer = SmbProgress & { kind: 'Subiendo' | 'Descargando'; name: string };
type Location = { path: string[]; entries: SmbEntry[] };
let transferSequence = 0;

function Action({ label, icon, onPress, disabled }: { label: string; icon: IconName; onPress: () => void; disabled?: boolean }) {
  const { ui } = usePanel();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      style={({ pressed }) => [ui.secondary, styles.action, (pressed || disabled) && styles.dim]} onPress={onPress}>
      <Icon name={icon} size={19} /><Text style={ui.rowTitle}>{label}</Text>
    </Pressable>
  );
}

function Explorer({ profile, client }: { profile: Profile; client: NonNullable<typeof nativeNetwork> }) {
  const { colors, ui } = usePanel();
  const { prefs } = usePreferences();
  const { checks, recordCheck } = useIntegrations();
  const [location, setLocation] = useState<Location>();
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState<string | null>(null);
  const [folderError, setFolderError] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [transfer, setTransfer] = useState<Transfer>();
  const lock = useRef(false);
  const list = useRef<FlatList<SmbEntry>>(null);
  const path = location?.path ?? [];

  useEffect(() => {
    const subscription = client.addListener('onSmbProgress', progress => {
      setTransfer(value => value?.id === progress.id ? { ...value, ...progress } : value);
    });
    return () => subscription.remove();
  }, [client]);

  const readFolder = useCallback(async (target: string[]): Promise<Location> => {
    try {
      const entries = await client.smbList(profile, target);
      recordCheck('samba', profile, true);
      return { path: target, entries };
    } catch (failure) {
      recordCheck('samba', profile, false);
      throw failure;
    }
  }, [client, profile, recordCheck]);

  const open = useCallback(async (target: string[]) => {
    setLocation(await readFolder(target));
  }, [readFolder]);

  const run = useCallback(async (operation: () => Promise<void>, fallback: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await operation();
    } catch {
      setError(fallback);
    } finally {
      lock.current = false;
      setBusy(false);
      setTransfer(undefined);
    }
  }, []);

  useEffect(() => {
    void run(() => open([]), 'No se pudo abrir el recurso. Comprueba la red y los permisos de lectura.');
  }, [open, run]);

  function browse(target: string[]) {
    void run(async () => {
      await open(target);
      setSearch('');
      list.current?.scrollToOffset({ offset: 0, animated: false });
    }, 'No se pudo abrir la carpeta. Comprueba la conexión y los permisos.');
  }

  function write(change: () => Promise<unknown>, message: string, onConfirmed?: () => void) {
    return refreshAfterChange(change, () => readFolder(path), setLocation, () => {
      onConfirmed?.();
      setNotice(message);
      setTransfer(undefined);
    }, () => setError('No se pudo actualizar el listado. Pulsa Actualizar para volver a consultar.'));
  }

  function startTransfer(kind: Transfer['kind'], name: string, total: number) {
    const id = String(++transferSequence);
    setTransfer({ id, name, kind, total, bytes: 0 });
    return id;
  }

  function upload() {
    void run(async () => {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false });
      if (picked.canceled) return;
      const file = picked.assets[0];
      const id = startTransfer('Subiendo', file.name, file.size ?? -1);
      await write(() => client.smbUpload(profile, [...path, file.name], file.uri, id), 'Archivo subido: ' + file.name);
    }, 'No se pudo subir el archivo. Comprueba los permisos y que el nombre esté libre.');
  }

  function download(entry: SmbEntry) {
    void run(async () => {
      if (!await Sharing.isAvailableAsync()) {
        setError('Tu dispositivo no puede abrir el menú para compartir archivos.');
        return;
      }
      const id = startTransfer('Descargando', entry.name, entry.size);
      const uri = await client.smbDownload(profile, [...path, entry.name], id);
      setTransfer(undefined);
      setNotice('Archivo descargado: ' + entry.name);
      try {
        await Sharing.shareAsync(uri, { dialogTitle: 'Guardar o compartir ' + entry.name });
      } catch {
        setError('El archivo se descargó, pero no se pudo abrir el menú para compartir.');
      }
    }, 'No se pudo descargar el archivo.');
  }

  function createFolder() {
    const name = folder?.trim();
    if (!name) return;
    if (name === '.' || name === '..' || name.length > 255 || /[\\/:*?"<>|\u0000-\u001f]/.test(name)) {
      setFolderError('Escribe un nombre de carpeta válido.');
      return;
    }
    void run(async () => {
      try {
        await write(() => client.smbMkdir(profile, [...path, name]), 'Carpeta creada: ' + name, () => setFolder(null));
      } catch {
        setFolderError('No se pudo crear. Comprueba los permisos y que el nombre esté libre.');
      }
    }, 'No se pudo crear la carpeta.');
  }

  const sorted = useMemo(() => [...(location?.entries ?? [])].sort((a, b) =>
    (prefs.foldersFirst ? Number(b.directory) - Number(a.directory) : 0)
    || a.name.localeCompare(b.name, 'es', { numeric: true })), [location, prefs.foldersFirst]);
  const query = search.trim().toLocaleLowerCase();
  const entries = query ? sorted.filter(entry => entry.name.toLocaleLowerCase().includes(query)) : sorted;
  const fraction = transfer && transfer.total > 0 ? Math.min(1, transfer.bytes / transfer.total) : undefined;
  const percent = fraction === undefined ? undefined : Math.round(fraction * 100);

  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <FlatList ref={list} data={entries} keyExtractor={entry => entry.name} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[ui.scroll, styles.list]}
        ListHeaderComponent={
          <View style={styles.header}>
            <PageHeader title="Archivos" icon="folder-outline" />
            <View style={ui.card}>
              <Section title={profile.share ?? 'Samba'} detail={profile.host} />
              <Text style={ui.muted}>{connectionStatus(checks.samba?.profile === profile ? checks.samba : undefined)}</Text>
              <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
                <View style={styles.breadcrumbs}>
                  {[profile.share ?? 'Inicio', ...path].map((name, index) => (
                    <Pressable key={index} accessibilityRole="button" accessibilityState={{ selected: index === path.length, disabled: busy }}
                      disabled={busy || index === path.length} style={styles.crumb} onPress={() => browse(path.slice(0, index))}>
                      <Icon name={index === 0 ? 'folder-network-outline' : 'chevron-right'} size={17} color={colors.dim} />
                      <Text style={index === path.length ? ui.rowTitle : ui.link}>{name}</Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
              <View style={styles.actions}>
                {path.length ? <Action label="Subir nivel" icon="arrow-up" disabled={busy} onPress={() => browse(path.slice(0, -1))} /> : null}
                <Action label="Actualizar" icon="refresh" disabled={busy} onPress={() =>
                  void run(() => open(path), 'No se pudo actualizar el listado.')} />
                {location ? <>
                  <Action label="Nueva carpeta" icon="folder-plus-outline" disabled={busy} onPress={() => {
                    setFolderError('');
                    setFolder('');
                  }} />
                  <Action label="Subir archivo" icon="upload-outline" disabled={busy} onPress={upload} />
                </> : null}
              </View>
            </View>
            <Feedback text={notice} />
            <Feedback text={error} error />
            {transfer ? (
              <View style={ui.card} accessibilityLiveRegion="polite">
                <Text style={ui.rowTitle}>{transfer.kind} {transfer.name}</Text>
                <Text style={ui.muted}>{formatBytes(transfer.bytes)}
                  {percent === undefined ? '' : ' / ' + formatBytes(transfer.total) + ' · ' + percent + ' %'}
                </Text>
                {percent === undefined ? <ActivityIndicator color={colors.lime} /> : (
                  <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}
                    style={[styles.track, { backgroundColor: colors.tile }]}>
                    <View style={[styles.bar, { width: `${percent}%`, backgroundColor: colors.lime }]} />
                  </View>
                )}
              </View>
            ) : busy ? <ActivityIndicator accessibilityLabel="Operación Samba en curso" color={colors.lime} /> : null}
            {location ? <>
              <Field label="Buscar en esta carpeta" value={search} onChangeText={setSearch} placeholder="Nombre de archivo o carpeta" />
              <Section title="Contenido" detail={query ? entries.length + ' de ' + sorted.length : String(entries.length)} />
            </> : null}
          </View>
        }
        ListEmptyComponent={location ? (
          <View style={[ui.card, styles.empty]}>
            <Icon name={query ? 'magnify' : 'folder-open-outline'} size={32} />
            <Text style={ui.rowTitle}>{query ? 'Sin coincidencias' : 'Carpeta vacía'}</Text>
          </View>
        ) : null}
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
            accessibilityLabel={(item.directory ? 'Abrir carpeta ' : 'Descargar ') + item.name}
            style={({ pressed }) => [ui.row, styles.entry, { backgroundColor: colors.tile }, pressed && styles.dim]}
            onPress={() => item.directory ? browse([...path, item.name]) : download(item)}>
            <Icon name={item.directory ? 'folder-outline' : 'file-outline'} />
            <View style={ui.rowBody}>
              <Text style={ui.rowTitle} numberOfLines={2}>{item.name}</Text>
              <Text style={ui.muted}>{item.directory ? 'Carpeta' : formatBytes(item.size)}</Text>
            </View>
            <Icon name={item.directory ? 'chevron-right' : 'download-outline'} size={20} color={colors.dim} />
          </Pressable>
        )}
      />
      <Modal visible={folder !== null} transparent animationType="fade" onRequestClose={() => {
        if (!busy) setFolder(null);
      }}>
        <View style={ui.overlay}>
          <View style={ui.dialog} accessibilityViewIsModal>
            <Section title="Nueva carpeta" />
            <Field label="Nombre de carpeta" value={folder ?? ''} editable={!busy} onChangeText={value => {
              setFolder(value);
              setFolderError('');
            }} onSubmitEditing={createFolder} returnKeyType="done" />
            <Feedback text={folderError} error />
            <Button disabled={busy || !folder?.trim()} onPress={createFolder}>{busy ? 'Creando…' : 'Crear carpeta'}</Button>
            <Button secondary disabled={busy} onPress={() => setFolder(null)}>Cancelar</Button>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

export default function Archivos() {
  const { ui } = usePanel();
  const router = useRouter();
  const { profiles, ready } = useIntegrations();
  const profile = profiles.samba;
  if (nativeNetwork && profile) return (
    <Explorer key={[profile.host, profile.port, profile.share, profile.user, profile.domain].join('/')}
      profile={profile} client={nativeNetwork} />
  );

  return (
    <Screen>
      <PageHeader title="Archivos" icon="folder-outline" />
      <View style={ui.card}>
        <Section title="Samba" />
        <Text style={ui.muted}>{nativeNetwork
          ? ready ? 'Conecta un recurso compartido para explorar, subir y descargar archivos.' : 'Cargando conexión…'
          : 'Disponible en la compilación nativa de Android.'}</Text>
        {nativeNetwork && ready ? <Button onPress={() => router.push({ pathname: '/conexion', params: { service: 'samba' } })}>
          Configurar Samba
        </Button> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 7 },
  header: { gap: 12, marginBottom: 8 },
  breadcrumbs: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingRight: 7 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 9, minHeight: 44, borderWidth: 1, borderRadius: 10 },
  dim: { opacity: .58 },
  entry: { borderRadius: 12, padding: 12, minHeight: 60 },
  empty: { alignItems: 'center', paddingVertical: 28 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: '100%' },
});
