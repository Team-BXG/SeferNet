import React from 'react';
import { View, Text, StyleSheet, Platform, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';

export default function UpdateCard() {
  return (
    <View style={styles.sectionContainer}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Updates</Text>
        <View style={styles.tabContainer}>
          <TouchableOpacity style={[styles.tab, styles.activeTab]}>
            <Text style={styles.activeTabText}>Recent</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tab}>
            <Text style={styles.tabText}>Hot</Text>
          </TouchableOpacity>
        </View>
      </View>
      
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.authorInfo}>
            <View style={styles.avatarPlaceholder}>
              <Feather name="calendar" size={20} color="#007A5E" />
            </View>
            <View>
              <Text style={styles.authorName}>Abebe Bikila</Text>
              <Text style={styles.meta}>2h ago • Kebele 14</Text>
            </View>
          </View>
          <View style={styles.tag}>
            <Text style={styles.tagText}>EVENTS</Text>
          </View>
        </View>
        
        <Text style={styles.title}>Monthly Neighborhood Cleanup</Text>
        <Text style={styles.body}>
          Let's gather this Saturday at the main square for our community cleaning day. Tools will be provided by the Kebele office.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: { marginTop: 8, paddingHorizontal: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  tabContainer: { flexDirection: 'row', backgroundColor: '#F9FAFB', borderRadius: 16, padding: 2 },
  tab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
  activeTab: { backgroundColor: '#007A5E' },
  activeTabText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  tabText: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: '#F3F4F6', ...Platform.select({ ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 4}, shadowOpacity: 0.05, shadowRadius: 12 }, android: { elevation: 3 }, default: { boxShadow: '0px 4px 12px rgba(0,0,0,0.05)' }}) },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  authorInfo: { flexDirection: 'row', alignItems: 'center' },
  avatarPlaceholder: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  authorName: { fontSize: 15, fontWeight: 'bold', color: '#111827' },
  meta: { fontSize: 12, color: '#9CA3AF', marginTop: 2 },
  tag: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  tagText: { fontSize: 10, fontWeight: 'bold', color: '#6B7280', letterSpacing: 0.5 },
  title: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 8 },
  body: { fontSize: 15, color: '#4B5563', lineHeight: 22 }
});
