import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { COLORS, RADII } from '../theme/tokens';
import { TrendingTopic } from '../types';

const TAG_STYLES: Record<string, { bg: string; text: string }> = {
  UTILITIES_INFRASTRUCTURE: { bg: '#3B82F6', text: '#FFFFFF' },
  CULTURAL_MUTUAL_AID: { bg: '#10B981', text: '#FFFFFF' },
  COMMUNITY_ACTIVITIES: { bg: '#007A5E', text: '#FFFFFF' },
  PUBLIC_SAFETY: { bg: '#DC2626', text: '#FFFFFF' },
  LOCAL_SERVICES: { bg: '#7C3AED', text: '#FFFFFF' },
  LOST_AND_FOUND: { bg: '#D97706', text: '#FFFFFF' },
  GENERAL: { bg: '#4B5563', text: '#FFFFFF' },
};

export default function TrendingSection({
  topics,
  onSelectTopic,
  onViewAll,
}: {
  topics: TrendingTopic[];
  onSelectTopic: (topic: TrendingTopic) => void;
  onViewAll: () => void;
}) {
  const { language } = useAuth();
  if (topics.length === 0) return null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t(language, 'trendingTitle')}</Text>
        <TouchableOpacity onPress={onViewAll}>
          <Text style={styles.viewAll}>VIEW ALL</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {topics.map((item) => {
          const colors = TAG_STYLES[item.category] || TAG_STYLES.GENERAL;
          return (
            <TouchableOpacity key={item.id} style={styles.card} onPress={() => onSelectTopic(item)}>
              <View style={[styles.tagContainer, { backgroundColor: colors.bg }]}>
                <Text style={[styles.tagText, { color: colors.text }]} numberOfLines={1}>
                  {item.tag.replace(/_/g, ' ')}
                </Text>
              </View>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingVertical: 14, backgroundColor: COLORS.surface },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  viewAll: { fontSize: 12, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.5 },
  scrollContent: { paddingHorizontal: 16, gap: 12 },
  card: {
    width: 190,
    minHeight: 92,
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8 },
      android: { elevation: 2 },
      default: { boxShadow: '0px 2px 8px rgba(0,0,0,0.05)' } as any,
    }),
  },
  tagContainer: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, alignSelf: 'flex-start', marginBottom: 10 },
  tagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, lineHeight: 19 },
});
