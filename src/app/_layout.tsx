import { Stack } from 'expo-router';
import { IntegrationProvider } from '../lib/integrations';
import { PreferencesProvider, usePreferences } from '../lib/preferences';

function Navigation() {
  const { colors } = usePreferences();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}

export default function Layout() {
  return (
    <PreferencesProvider>
      <IntegrationProvider>
        <Navigation />
      </IntegrationProvider>
    </PreferencesProvider>
  );
}
