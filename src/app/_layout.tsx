import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors, Icon, type IconName } from '../components/panel';
import { IntegrationProvider } from '../lib/integrations';
import { DirectServerProvider } from '../lib/direct-servers';

const routes: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Inicio', icon: 'view-dashboard-outline' },
  { name: 'servidores', title: 'Servidores', icon: 'server' },
  { name: 'red', title: 'Red', icon: 'lan' },
  { name: 'archivos', title: 'Archivos', icon: 'folder-outline' },
  { name: 'ajustes', title: 'Ajustes', icon: 'tune-variant' },
];

export default function Layout() {
  return (
    <DirectServerProvider>
      <IntegrationProvider>
        <StatusBar style="light" />
        <Tabs screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.lime,
          tabBarInactiveTintColor: colors.dim,
          tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, minHeight: 64, paddingTop: 5 },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          tabBarLabelPosition: 'below-icon',
          sceneStyle: { backgroundColor: colors.bg },
        }}>
          {routes.map(route => (
            <Tabs.Screen key={route.name} name={route.name} options={{
              title: route.title,
              tabBarIcon: ({ color }) => <Icon name={route.icon} color={color} size={22} />,
            }} />
          ))}
        </Tabs>
      </IntegrationProvider>
    </DirectServerProvider>
  );
}
