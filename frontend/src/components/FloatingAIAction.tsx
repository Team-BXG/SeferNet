import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { Button, Chip, ErrorBanner, ModalShell } from './ui';

const SAMPLE_PROMPTS = [
  'Is there water today?',
  'When is the next cleanup event?',
  'Any safety notices near the school?',
  'Any Edir or Ekub announcements?',
];

export default function FloatingAIAction({
  onSelectQuickAction,
}: {
  onSelectQuickAction: (action: 'post' | 'safety' | 'lost_found' | 'listing' | 'event') => void;
}) {
  const { language } = useAuth();
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const runAiQuery = async (textOverride?: string) => {
    const q = (textOverride ?? query).trim();
    if (q.length < 2) return;
    setQuery(q);
    setLoading(true);
    setError(null);
    try {
      const res = await api.askAI(q);
      setAnswer(res.answer);
      setCitations(res.citations || []);
      setNotice(res.notice || null);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'SeferNet AI is currently unavailable. Try unified search.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { pointerEvents: 'box-none' }]}>
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setQuickMenuOpen(true)}
        accessibilityLabel="Create neighborhood update or report"
      >
        <Feather name="plus" size={26} color="#FFFFFF" />
      </TouchableOpacity>

      <TouchableOpacity style={styles.aiBar} onPress={() => setAiOpen(true)} activeOpacity={0.9}>
        <View style={styles.aiContent}>
          <Ionicons name="sparkles" size={18} color="#FFFFFF" style={styles.icon} />
          <View style={{ flex: 1 }}>
            <Text style={styles.aiTitle}>{t(language, 'seferNetAi')}</Text>
            <Text style={styles.aiPrompt} numberOfLines={1}>
              {t(language, 'askAiPlaceholder')}
            </Text>
          </View>
        </View>
        <View style={styles.aiArrow}>
          <Feather name="arrow-right" size={16} color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      <ModalShell visible={quickMenuOpen} title="Quick Neighborhood Action" onClose={() => setQuickMenuOpen(false)}>
        <View style={{ gap: 10 }}>
          {[
            { key: 'post', icon: 'edit-3', label: 'Publish Community Update', sub: 'Utilities, infrastructure, or neighborhood info' },
            { key: 'safety', icon: 'alert-triangle', label: 'Report Safety Hazard', sub: 'Starts unverified until moderator review' },
            { key: 'lost_found', icon: 'search', label: 'Report Lost or Found Item', sub: 'ID cards, keys, electronics, or pets' },
            { key: 'listing', icon: 'shopping-bag', label: 'Post Marketplace Goods / Service', sub: 'Local classifieds in ETB (no payment gateway)' },
            { key: 'event', icon: 'calendar', label: 'Create Community Event', sub: 'Neighborhood cleanup, meeting, or gathering' },
          ].map((item) => (
            <TouchableOpacity
              key={item.key}
              style={styles.menuRow}
              onPress={() => {
                setQuickMenuOpen(false);
                onSelectQuickAction(item.key as any);
              }}
            >
              <View style={styles.menuIcon}>
                <Feather name={item.icon as any} size={18} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuTitle}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.sub}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={COLORS.textLight} />
            </TouchableOpacity>
          ))}
        </View>
      </ModalShell>

      <ModalShell visible={aiOpen} title="SeferNet AI — Grounded Local Retrieval" onClose={() => setAiOpen(false)}>
        <Text style={styles.aiHelperText}>
          Answers strictly from verified & recent records in your active Kebele with source citations (BR-021).
        </Text>
        <View style={styles.sampleWrap}>
          {SAMPLE_PROMPTS.map((p) => (
            <Chip key={p} label={p} active={query === p} onPress={() => runAiQuery(p)} />
          ))}
        </View>

        <View style={styles.aiInputRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Ask about water, road work, events, safety..."
            placeholderTextColor={COLORS.textLight}
            style={styles.aiInput}
            onSubmitEditing={() => runAiQuery()}
          />
          <Button title="Ask" onPress={() => runAiQuery()} loading={loading} />
        </View>

        {error ? <ErrorBanner message={error} /> : null}

        {answer ? (
          <View style={styles.answerCard}>
            <Text style={styles.answerText}>{answer}</Text>
            {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
            {citations.length > 0 ? (
              <View style={styles.citationsWrap}>
                <Text style={styles.citHead}>Cited Neighborhood Records:</Text>
                {citations.map((c, idx) => (
                  <View key={`${c.source_id}-${idx}`} style={styles.citRow}>
                    <Text style={styles.citTitle}>
                      [{c.source_type}] {c.title}
                    </Text>
                    <Text style={styles.citMeta}>{c.created_at}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ModalShell>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
    alignItems: 'flex-end',
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: -22,
    marginRight: 8,
    zIndex: 10,
    ...Platform.select({
      ios: { shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8 },
      android: { elevation: 6 },
      default: { boxShadow: '0px 4px 12px rgba(0, 122, 94, 0.3)' } as any,
    }),
  },
  aiBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.primaryDark,
    borderRadius: RADII.lg,
    padding: 12,
    paddingRight: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  aiContent: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 },
  icon: { marginRight: 10 },
  aiTitle: { color: COLORS.primaryAccentText, fontSize: 11, fontWeight: '800', marginBottom: 1 },
  aiPrompt: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  aiArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  menuSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  aiHelperText: { fontSize: 12, color: COLORS.textMuted, marginBottom: 10 },
  sampleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  aiInputRow: { flexDirection: 'row', gap: 8, marginBottom: 14, alignItems: 'center' },
  aiInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  answerCard: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.primaryMint,
  },
  answerText: { fontSize: 14, color: COLORS.text, lineHeight: 21 },
  noticeText: { fontSize: 11, color: COLORS.primaryDark, marginTop: 8, fontWeight: '600' },
  citationsWrap: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.primaryMint, gap: 6 },
  citHead: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDark },
  citRow: { backgroundColor: COLORS.surface, padding: 8, borderRadius: RADII.sm },
  citTitle: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  citMeta: { fontSize: 11, color: COLORS.textMuted },
});
