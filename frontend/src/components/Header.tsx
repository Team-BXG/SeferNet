import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { resolveMediaUrl } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import NotificationsModal from './NotificationsModal';
import { ModalShell, StatusBadge } from './ui';

export default function Header({
  onOpenProfile,
  onNavigateTarget,
}: {
  onOpenProfile?: () => void;
  onNavigateTarget?: (targetType?: string | null, targetId?: string | null) => void;
}) {
  const {
    user,
    activeMembership,
    approvedMemberships,
    unreadNotifications,
    language,
    selectNeighborhood,
    role,
  } = useAuth();
  const [notifOpen, setNotifOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const initials = (user?.full_name || 'SN')
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.leftBlock}
        onPress={() => {
          if (approvedMemberships.length > 1) setSwitcherOpen(true);
        }}
        disabled={approvedMemberships.length <= 1}
      >
        <View style={styles.brandRow}>
          <Text style={styles.subtitle}>SEFERNET • {t(language, 'neighborhoodLabel')}</Text>
          {role && role !== 'RESIDENT' ? (
            <View style={styles.rolePill}>
              <Text style={styles.rolePillText}>{role.replace(/_/g, ' ')}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.titleRow}>
          <Text style={styles.title}>{activeMembership?.neighborhood_name || 'Select Kebele'}</Text>
          <Text style={styles.location}>{activeMembership?.neighborhood_city || 'Ethiopia'}</Text>
          {approvedMemberships.length > 1 ? (
            <Feather name="chevron-down" size={16} color={COLORS.primary} style={{ marginLeft: 4 }} />
          ) : null}
        </View>
      </TouchableOpacity>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.bellButton}
          onPress={() => setNotifOpen(true)}
          accessibilityLabel="Open notifications"
        >
          <Feather name="bell" size={20} color={COLORS.text} />
          {unreadNotifications > 0 ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
            </View>
          ) : null}
        </TouchableOpacity>

        <TouchableOpacity onPress={onOpenProfile} accessibilityLabel="Open profile">
          {resolveMediaUrl(user?.avatar_url) ? (
            <Image source={{ uri: resolveMediaUrl(user?.avatar_url)! }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>{initials}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <NotificationsModal
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
        onNavigateTarget={onNavigateTarget}
      />

      <ModalShell visible={switcherOpen} title="Switch Neighborhood" onClose={() => setSwitcherOpen(false)}>
        <View style={{ gap: 10 }}>
          {approvedMemberships.map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[
                styles.switchCard,
                m.neighborhood_id === activeMembership?.neighborhood_id && styles.switchCardActive,
              ]}
              onPress={async () => {
                await selectNeighborhood(m.neighborhood_id);
                setSwitcherOpen(false);
              }}
            >
              <View>
                <Text style={styles.switchTitle}>{m.neighborhood_name}</Text>
                <Text style={styles.switchSub}>
                  {m.neighborhood_city} • {m.role.replace(/_/g, ' ')}
                </Text>
              </View>
              <StatusBadge status={m.verification_status} />
            </TouchableOpacity>
          ))}
        </View>
      </ModalShell>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  leftBlock: { flex: 1, paddingRight: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2, flexWrap: 'wrap' },
  subtitle: { color: COLORS.primary, fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  rolePill: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  rolePillText: { fontSize: 9, fontWeight: '800', color: COLORS.primary },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginRight: 6 },
  location: { fontSize: 13, color: COLORS.textMuted, fontWeight: '500' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  bellButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    backgroundColor: COLORS.surface,
  },
  unreadBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  avatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primaryMint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { color: COLORS.primaryDark, fontWeight: '800', fontSize: 14 },
  switchCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  switchCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  switchTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  switchSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
});
