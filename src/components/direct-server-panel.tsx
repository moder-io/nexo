import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useDirectServers } from '../lib/direct-servers';
import { serverOrigin, type Server } from '../lib/servers';
import { Field } from './field';
import { Button, colors, Icon, Section, ui } from './panel';

function ServerForm({ server, onClose }: { server: Server | null; onClose: () => void }) {
  const { save, working, feedback } = useDirectServers();
  const [name, setName] = useState(server?.name ?? '');
  const [url, setUrl] = useState(server?.url ?? '');
  const [token, setToken] = useState('');
  const [useToken, setUseToken] = useState(Boolean(server?.token));
  const [actionName, setActionName] = useState(server?.actionName ?? '');
  const [actionPath, setActionPath] = useState(server?.actionPath ?? '');

  const retainToken = useToken && server && serverOrigin(server.url) === serverOrigin(url.trim());
  const editable = !working;

  return (
    <View style={ui.card}>
      <Section title={server ? 'Editar servidor' : 'Añadir servidor'} />
      {feedback?.error ? <Text accessibilityLiveRegion="polite" style={ui.error}>{feedback.text}</Text> : null}
      <Field label="Nombre" editable={editable} value={name} onChangeText={setName} placeholder="Mi servidor" maxLength={60} />
      <Field label="URL HTTPS de estado" editable={editable} value={url} onChangeText={setUrl}
        placeholder="https://servidor.example.com/healthz" keyboardType="url" />
      <Field label="Token de acceso (opcional)" editable={editable} value={token} onChangeText={setToken}
        placeholder={retainToken ? 'Deja vacío para conservarlo' : 'Token Bearer'} secureTextEntry />
      {retainToken ? (
        <Button secondary disabled={!editable} onPress={() => setUseToken(false)}>Quitar el token guardado</Button>
      ) : null}
      <Field label="Nombre de la acción (opcional)" editable={editable} value={actionName} onChangeText={setActionName}
        placeholder="Reiniciar servicio" maxLength={60} />
      <Field label="Ruta POST de la acción (opcional)" editable={editable} value={actionPath} onChangeText={setActionPath}
        placeholder="/api/reiniciar-servicio" />
      <Text style={ui.muted}>La acción usa el mismo servidor y pide confirmación antes de enviarse.</Text>
      <Button disabled={!editable} onPress={async () => {
        const success = await save({
          name, url, actionName, actionPath, token: token.trim() || (retainToken ? server.token : ''),
        }, server?.id);
        if (success) onClose();
      }}>{working === 'save' ? 'Guardando…' : 'Guardar servidor'}</Button>
      <Button secondary disabled={!editable} onPress={onClose}>Cancelar</Button>
    </View>
  );
}

type Pending = { server: Server; kind: 'action' | 'remove' };

export function DirectServerPanel() {
  const { servers, statuses, ready, canConfigure, working, feedback, action, remove, refreshAll } = useDirectServers();
  const [form, setForm] = useState<Server | 'new' | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);

  const edit = (target: Server | 'new') => {
    setShowFeedback(false);
    setForm(target);
  };

  return (
    <View style={{ gap: 11 }}>
      <Section title="Servidores directos" detail={servers.length ? 'Actualizar' : undefined}
        onPress={servers.length && !working ? () => void refreshAll() : undefined} />
      {showFeedback && feedback ? (
        <Text accessibilityLiveRegion="polite" style={[ui.notice, feedback.error && ui.error]}>{feedback.text}</Text>
      ) : null}
      {servers.length ? (
        <View style={ui.list}>
          {servers.map(server => {
            const status = statuses[server.id];
            const active = status?.state === 'online';
            return (
              <View key={server.id} style={ui.row}>
                <View style={[ui.entityIcon, active && ui.entityIconActive]}><Icon name="server" color={active ? colors.lime : colors.dim} /></View>
                <View style={ui.rowBody}>
                  <Text style={ui.rowTitle} numberOfLines={2}>{server.name}</Text>
                  <Text style={ui.muted}>{status?.state === 'online' ? 'En línea · ' + status.detail
                    : status?.state === 'offline' ? 'Sin servicio · ' + status.detail : 'Comprobando…'}</Text>
                  {server.actionPath ? (
                    <Pressable style={ui.action} disabled={Boolean(working) || !active} accessibilityRole="button"
                      accessibilityState={{ disabled: Boolean(working) || !active }}
                      onPress={() => setPending({ server, kind: 'action' })}>
                      <Text style={[ui.link, !active && { color: colors.dim }]}>{server.actionName}</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View>
                  <Pressable style={ui.action} accessibilityRole="button" accessibilityLabel={'Editar ' + server.name}
                    disabled={Boolean(working)} onPress={() => edit(server)}><Icon name="pencil-outline" size={19} /></Pressable>
                  <Pressable style={ui.action} accessibilityRole="button" accessibilityLabel={'Quitar ' + server.name}
                    disabled={Boolean(working)} onPress={() => setPending({ server, kind: 'remove' })}>
                    <Icon name="trash-can-outline" size={19} color={colors.dim} />
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={[ui.card, ui.muted]}>
          {canConfigure ? 'Añade cualquier servidor con una URL HTTPS de estado.' : 'En la app móvil puedes configurar tus propios servidores por HTTPS.'}
        </Text>
      )}
      {form ? <ServerForm key={form === 'new' ? 'new' : form.id} server={form === 'new' ? null : form} onClose={() => setForm(null)} />
        : canConfigure ? <Button disabled={!ready || Boolean(working)} onPress={() => edit('new')}>Añadir servidor</Button> : null}
      <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={() => setPending(null)}>
        <View style={ui.overlay}>
          {pending ? (
            <View style={ui.dialog} accessibilityViewIsModal>
              <Section title={pending.kind === 'remove' ? 'Quitar servidor' : 'Confirmar acción'} />
              <Text style={ui.muted}>{pending.kind === 'remove' ? pending.server.name : pending.server.actionName + ' · ' + pending.server.name}</Text>
              <Button disabled={Boolean(working)} onPress={() => {
                setPending(null);
                setShowFeedback(true);
                if (pending.kind === 'remove') void remove(pending.server.id);
                else void action(pending.server.id);
              }}>Confirmar</Button>
              <Button secondary onPress={() => setPending(null)}>Cancelar</Button>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}
