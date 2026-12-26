import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LoadingState } from './src/components/ui';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import MainAppTabs from './src/navigation/MainAppTabs';
import UnverifiedScreen from './src/screens/UnverifiedScreen';
import WelcomeAuthScreen from './src/screens/WelcomeAuthScreen';

function RootRouter() {
  const { bootstrapping, user, isVerifiedResident } = useAuth();

  if (bootstrapping) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <LoadingState message="Starting SeferNet..." />
      </View>
    );
  }

  if (!user) {
    return <WelcomeAuthScreen />;
  }

  if (!isVerifiedResident) {
    return <UnverifiedScreen />;
  }

  return (
    <NavigationContainer>
      <MainAppTabs />
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <View style={styles.webContainer}>
          <View style={styles.appWrapper}>
            <StatusBar style="dark" />
            <RootRouter />
          </View>
        </View>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  webContainer: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#E5E7EB' : '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1120 : '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0px 6px 28px rgba(0,0,0,0.08)',
        }
      : {}),
  },
});
