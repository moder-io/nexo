import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Icon, type IconName } from '../components/panel';
import { IntegrationProvider } from '../lib/integrations';
import { PreferencesProvider, usePreferences } from '../lib/preferences';

const routes: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Inicio', icon: 'view-dashboard-outline' },
  { name: 'servidores', title: 'Servidores', icon: 'server' },
  { name: 'red', title: 'Red', icon: 'lan' },
  { name: 'archivos', title: 'Archivos', icon: 'folder-outline' },
  { name: 'ajustes', title: 'Ajustes', icon: 'tune-variant' },
];

export default function Layout() {
  return (
    <PreferencesProvider>
      <IntegrationProvider>
        <Navigation />
      </IntegrationProvider>
    </PreferencesProvider>
  );
}

function Navigation() {
  const { colors, dark, prefs } = usePreferences();
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Tabs screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarShowLabel: prefs.tabLabels,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line, minHeight: 64, paddingTop: 5 },
        tabBarLabelPosition: 'below-icon',
        sceneStyle: { backgroundColor: colors.bg },
      }}>
        {routes.map(route => (
          <Tabs.Screen key={route.name} name={route.name} options={{
            title: route.title,
            tabBarAccessibilityLabel: route.title,
            tabBarIcon: ({ focused }) => <Icon name={route.icon} color={focused ? colors.lime : colors.dim} size={22} />,
            tabBarLabel: ({ focused }) => (
              <Text numberOfLines={1} style={{ color: focused ? colors.lime : colors.dim, fontSize: 11, fontWeight: '600' }}>
                {route.title}
              </Text>
            ),
          }} />
        ))}
      </Tabs>
    </>
  );
}
