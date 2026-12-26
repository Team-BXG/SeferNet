import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { COLORS, RADII } from '../theme/tokens';
import { CommunityPost } from '../types';
import { StatusBadge } from './ui';

export default function UpdateCard({
  post,
  onOpenDetail,
  onToggleReaction,
  onReport,
}: {
  post: CommunityPost;
  onOpenDetail: (post: CommunityPost) => void;
  onToggleReaction: (post: CommunityPost) => void;
  onReport: (post: CommunityPost) => void;
}) {
  const { language } = useAuth();

  return (
    <TouchableOpacity
      style={[styles.card, post.is_official && styles.officialCard]}
      onPress={() => onOpenDetail(post)}
      activeOpacity={0.85}
    >
      {post.is_official ? (
        <View style={styles.officialBanner}>
          <Feather name="shield" size={12} color="#FFFFFF" style={{ marginRight: 5 }} />
          <Text style={styles.officialBannerText}>{t(language, 'officialNotice')}</Text>
        </View>
      ) : null}

      <View style={styles.cardHeader}>
        <View style={styles.authorInfo}>
          <View style={[styles.avatarPlaceholder, post.is_official && { backgroundColor: COLORS.primary }]}>
            <Feather
              name={post.is_official ? 'award' : 'file-text'}
              size={18}
              color={post.is_official ? '#FFFFFF' : COLORS.primary}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.authorName} numberOfLines={1}>
              {post.author.full_name}
            </Text>
            <Text style={styles.meta}>
              {new Date(post.created_at).toLocaleDateString()} • {post.category.replace(/_/g, ' ')}
            </Text>
          </View>
        </View>
        {post.is_pinned ? <StatusBadge status="ACTIVE" labelOverride="Pinned" /> : null}
      </View>

      <Text style={styles.title}>{post.title}</Text>
      <Text style={styles.body} numberOfLines={3}>
        {post.body}
      </Text>

      <View style={styles.footerRow}>
        <TouchableOpacity
          style={[styles.actionBtn, post.user_reacted && styles.actionBtnActive]}
          onPress={() => onToggleReaction(post)}
        >
          <Feather name="thumbs-up" size={14} color={post.user_reacted ? COLORS.primary : COLORS.textMuted} />
          <Text style={[styles.actionText, post.user_reacted && { color: COLORS.primary }]}>
            Helpful ({post.reaction_count})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={() => onOpenDetail(post)}>
          <Feather name="message-circle" size={14} color={COLORS.textMuted} />
          <Text style={styles.actionText}>Notes ({post.comment_count})</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionBtn} onPress={() => onReport(post)} accessibilityLabel="Report post">
          <Feather name="flag" size={14} color={COLORS.textLight} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: 12,
    ...Platform.select({
      ios: { shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.05, shadowRadius: 10 },
      android: { elevation: 2 },
      default: { boxShadow: '0px 3px 10px rgba(0,0,0,0.05)' } as any,
    }),
  },
  officialCard: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  officialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    marginBottom: 10,
  },
  officialBannerText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  authorInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  authorName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  body: { fontSize: 14, color: COLORS.textSecondary, lineHeight: 20 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  actionBtnActive: { backgroundColor: COLORS.primaryLight },
  actionText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
});
