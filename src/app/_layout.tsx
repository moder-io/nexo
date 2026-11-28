import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors, Icon, type IconName } from '../components/panel';
import { DashboardProvider } from '../lib/dashboard';
import { DirectServerProvider } from '../lib/direct-servers';

const routes: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Inicio', icon: 'view-dashboard-outline' },
  { name: 'servidores', title: 'Servidores', icon: 'server' },
  { name: 'casa', title: 'Casa', icon: 'home-outline' },
  { name: 'ajustes', title: 'Ajustes', icon: 'tune-variant' },
];

export default function Layout() {
  return (
    <DirectServerProvider>
      <DashboardProvider>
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
      </DashboardProvider>
    </DirectServerProvider>
  );
}
