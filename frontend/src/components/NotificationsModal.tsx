import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { NotificationItem } from '../types';
import { Button, EmptyState, LoadingState, ModalShell, StatusBadge } from './ui';

export default function NotificationsModal({
  visible,
  onClose,
  onNavigateTarget,
}: {
  visible: boolean;
  onClose: () => void;
  onNavigateTarget?: (targetType?: string | null, targetId?: string | null) => void;
}) {
  const { refreshUnreadCount } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listNotifications(false);
      setItems(res.items);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) load();
  }, [visible]);

  const handleMarkAll = async () => {
    await api.markNotificationsRead({ mark_all: true });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await refreshUnreadCount();
  };

  const handleTapItem = async (item: NotificationItem) => {
    if (!item.is_read) {
      await api.markNotificationsRead({ notification_ids: [item.id] });
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      await refreshUnreadCount();
    }
    onClose();
    if (onNavigateTarget) {
      onNavigateTarget(item.target_type, item.target_id);
    }
  };

  return (
    <ModalShell visible={visible} title="Notifications" onClose={onClose}>
      <View style={styles.topRow}>
        <Text style={styles.countText}>
          {items.filter((i) => !i.is_read).length} unread notification(s)
        </Text>
        {items.some((i) => !i.is_read) ? (
          <Button title="Mark all read" variant="secondary" onPress={handleMarkAll} style={{ paddingVertical: 8 }} />
        ) : null}
      </View>

      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bell-off"
          title="No notifications yet"
          subtitle="Membership updates, official Kebele notices, safety alerts, and messages appear here."
        />
      ) : (
        <View style={{ gap: 10 }}>
          {items.map((n) => (
            <TouchableOpacity
              key={n.id}
              onPress={() => handleTapItem(n)}
              style={[styles.itemCard, !n.is_read && styles.unreadCard]}
            >
              <View style={styles.itemHead}>
                <StatusBadge status={n.is_read ? 'CLOSED' : 'ACTIVE'} labelOverride={n.notification_type.replace(/_/g, ' ')} />
                <Text style={styles.dateText}>{new Date(n.created_at).toLocaleDateString()}</Text>
              </View>
              <Text style={styles.itemTitle}>{n.title}</Text>
              <Text style={styles.itemBody}>{n.body}</Text>
              {!n.is_read ? (
                <View style={styles.unreadRow}>
                  <Feather name="circle" size={8} color={COLORS.primary} />
                  <Text style={styles.unreadLabel}>Tap to open & mark read</Text>
                </View>
              ) : null}
            </TouchableOpacity>
          ))}
        </View>
      )}
    </ModalShell>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  countText: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  itemCard: {
    padding: 14,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.surface,
  },
  unreadCard: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primaryMint },
  itemHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  dateText: { fontSize: 11, color: COLORS.textLight },
  itemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  itemBody: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
  unreadRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  unreadLabel: { fontSize: 11, color: COLORS.primary, fontWeight: '700' },
});
