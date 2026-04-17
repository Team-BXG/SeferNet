import React from 'react';
import { StyleSheet, View, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Header from '../components/Header';
import SearchBar from '../components/SearchBar';
import TrendingSection from '../components/TrendingSection';
import UpdateCard from '../components/UpdateCard';
import FloatingAIAction from '../components/FloatingAIAction';

export default function Dashboard() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <ScrollView 
          style={styles.scrollView} 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 150 }}
        >
          <Header />
          <SearchBar />
          <TrendingSection />
          <UpdateCard />
        </ScrollView>
        <FloatingAIAction />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  scrollView: { flex: 1 }
});
