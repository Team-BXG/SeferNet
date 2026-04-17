import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform } from 'react-native';

const TRENDS = [
  { id: '1', tag: 'INFRASTRUCTURE', tagColors: { bg: '#3B82F6', text: '#FFFFFF' }, title: 'New Road Project' },
  { id: '2', tag: 'CULTURE', tagColors: { bg: '#10B981', text: '#FFFFFF' }, title: 'Tana Festival' }
];

export default function TrendingSection() {
  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleContainer}>
          <Text style={styles.title}>Trending</Text>
          <Text style={styles.emoji}> 🔥</Text>
        </View>
        <TouchableOpacity>
          <Text style={styles.viewAll}>VIEW ALL</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {TRENDS.map(t => (
          <TouchableOpacity key={t.id} style={styles.card}>
            <View style={[styles.tagContainer, { backgroundColor: t.tagColors.bg }]}>
              <Text style={[styles.tagText, { color: t.tagColors.text }]}>{t.tag}</Text>
            </View>
            <Text style={styles.cardTitle}>{t.title}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 16, backgroundColor: '#fff' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12 },
  titleContainer: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: 'bold', color: '#111827' },
  emoji: { fontSize: 18 },
  viewAll: { fontSize: 12, fontWeight: 'bold', color: '#007A5E', letterSpacing: 0.5 },
  scrollContent: { paddingHorizontal: 16, gap: 12, minHeight: 100 },
  card: { width: 160, minHeight: 90, backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#F3F4F6', ...Platform.select({ ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2}, shadowOpacity: 0.05, shadowRadius: 8 }, android: { elevation: 2 }, default: { boxShadow: '0px 2px 8px rgba(0,0,0,0.05)' }}) },
  tagContainer: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start', marginBottom: 12 },
  tagText: { fontSize: 9, fontWeight: 'bold', letterSpacing: 0.5 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827' }
});
