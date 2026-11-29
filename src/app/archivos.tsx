import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Field } from '../components/field';
import { Button, Feedback, Icon, PageHeader, Screen, Section, usePanel } from '../components/panel';
import { useIntegrations } from '../lib/integrations';
import { nativeNetwork, type SmbEntry } from '../lib/native-network';
import { formatBytes, type Profile } from '../lib/network-api';
import { usePreferences } from '../lib/preferences';
import { useServiceTask } from '../lib/service-task';

function Explorer({ profile, client }: { profile: Profile; client: NonNullable<typeof nativeNetwork> }) {
  const { colors, ui } = usePanel();
  const task = useServiceTask();
  const { prefs } = usePreferences();
  const [location, setLocation] = useState<{ path: string[]; entries: SmbEntry[] } | null>(null);
  const [directoryName, setDirectoryName] = useState('');
  const [newFolder, setNewFolder] = useState(false);
  const [limit, setLimit] = useState(60);
  const path = location?.path ?? [];

  const entries = useMemo(() => (
    [...(location?.entries ?? [])].sort((a, b) =>
      (prefs.foldersFirst ? Number(b.directory) - Number(a.directory) : 0) || a.name.localeCompare(b.name))
  ), [location, prefs.foldersFirst]);

  async function open(target: string[]) {
    const entries = await client.smbList(profile, target);
    setLocation({ path: target, entries });
    setLimit(60);
  }

  function browse(target: string[]) {
    void task.run(() => open(target), 'No se pudo abrir la carpeta. Revisa la conexión y los permisos de lectura.', true);
  }

  return (
    <>
      <View style={ui.card}>
        <Section title={profile.share ?? 'Samba'} detail={profile.host} />
        <Feedback text={task.error} error />
        {location ? <Text selectable style={ui.muted}>{'/' + path.join('/')}</Text> : null}
        <Button secondary disabled={task.busy} onPress={() => browse(path)}>
          {task.busy ? 'Accediendo a Samba…' : location ? 'Actualizar carpeta' : 'Abrir recurso compartido'}
        </Button>
        {path.length ? <Button secondary disabled={task.busy} onPress={() => browse(path.slice(0, -1))}>Subir un nivel</Button> : null}
        {location ? (
          <>
            <Button secondary disabled={task.busy} onPress={() => setNewFolder(!newFolder)}>
              {newFolder ? 'Cancelar carpeta nueva' : 'Nueva carpeta'}
            </Button>
            {newFolder ? <>
              <Field label="Nombre de carpeta" value={directoryName} onChangeText={setDirectoryName} editable={!task.busy} />
              <Button disabled={task.busy || !directoryName.trim()} onPress={() => void task.run(async () => {
                await client.smbMkdir(profile, [...path, directoryName.trim()]);
                setDirectoryName('');
                setNewFolder(false);
                await open(path);
              }, 'No se pudo crear la carpeta. Comprueba el nombre y el permiso de escritura.', true)}>Crear carpeta</Button>
            </> : null}
            <Button disabled={task.busy} onPress={() => void task.run(async () => {
              const selected = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false });
              if (selected.canceled) return;
              const file = selected.assets[0];
              await client.smbUpload(profile, [...path, file.name], file.uri);
              await open(path);
            }, 'No se pudo subir el archivo. Comprueba que tienes permiso y que el nombre está libre.', true)}>Subir archivo</Button>
          </>
        ) : null}
      </View>
      {location ? (
        <View style={ui.list}>
          {entries.slice(0, limit).map(entry => (
            <Pressable key={entry.name} accessibilityRole="button"
              accessibilityLabel={(entry.directory ? 'Abrir carpeta ' : 'Descargar ') + entry.name}
              disabled={task.busy} style={({ pressed }) => [ui.row, pressed && { opacity: .6 }]} onPress={() => {
                const target = [...path, entry.name];
                if (entry.directory) browse(target);
                else void task.run(async () => {
                  if (!await Sharing.isAvailableAsync()) throw new Error();
                  await Sharing.shareAsync(await client.smbDownload(profile, target));
                }, 'No se pudo descargar o compartir el archivo.', true);
              }}>
              <View style={ui.entityIcon}><Icon name={entry.directory ? 'folder-outline' : 'file-outline'} /></View>
              <View style={ui.rowBody}>
                <Text style={ui.rowTitle} numberOfLines={2}>{entry.name}</Text>
                {!entry.directory ? <Text style={ui.muted}>{formatBytes(entry.size)}</Text> : null}
              </View>
              <Icon name={entry.directory ? 'chevron-right' : 'download-outline'} size={20} color={colors.dim} />
            </Pressable>
          ))}
          {!entries.length ? <Text style={[ui.muted, { padding: 12 }]}>Carpeta vacía.</Text> : null}
          {entries.length > limit ? <Button secondary onPress={() => setLimit(limit + 60)}>Mostrar más</Button> : null}
        </View>
      ) : null}
    </>
  );
}

export default function Archivos() {
  const { ui } = usePanel();
  const router = useRouter();
  const { profiles } = useIntegrations();
  const profile = profiles.samba;
  return (
    <Screen>
      <PageHeader title="Archivos" icon="folder-outline" />
      {nativeNetwork && profile ? (
        <Explorer key={profile.host + '/' + profile.share} profile={profile} client={nativeNetwork} />
      ) : (
        <View style={ui.card}>
          <Section title="Samba" />
          <Text style={ui.muted}>Abre carpetas compartidas, sube archivos y descarga documentos por SMB.</Text>
          {nativeNetwork ? <Button onPress={() => router.push('/ajustes')}>Configurar Samba</Button> : (
            <Text style={ui.muted}>Disponible en la compilación nativa de Android.</Text>
          )}
        </View>
      )}
    </Screen>
  );
}
