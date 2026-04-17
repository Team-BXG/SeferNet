import React from 'react';
import { View, Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import MainAppTabs from './src/navigation/MainAppTabs';

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={styles.webContainer}>
        <View style={styles.mobileAppWrapper}>
          <StatusBar style="dark" />
          <NavigationContainer>
            <MainAppTabs />
          </NavigationContainer>
        </View>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  webContainer: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? '#e2e8f0' : '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileAppWrapper: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 420 : '100%',
    backgroundColor: '#fff',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0px 4px 24px rgba(0,0,0,0.1)',
    } : {})
  }
});