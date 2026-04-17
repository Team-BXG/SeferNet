import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Image, ScrollView, SafeAreaView, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../components/Header';
import { getUserProfile } from '../database/mockDb';
import { User } from '../types';

export default function Profile() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    getUserProfile().then(setUser);
  }, []);

  if (!user) return <SafeAreaView style={styles.safeArea} />;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <Header />
      <ScrollView contentContainerStyle={styles.container}>
        
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
            {user.verified && (
              <View style={styles.verifiedBadge}>
                 <Feather name="shield" size={12} color="#fff" />
              </View>
            )}
          </View>
          
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.roleText}>Verified {user.role} • {user.kebele}</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>POSTS</Text>
              <Text style={styles.statValue}>{user.stats.posts}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>REPUTATION</Text>
              <Text style={[styles.statValue, { color: '#007A5E' }]}>{user.stats.reputation}</Text>
            </View>
          </View>
        </View>

        <View style={styles.settingsCard}>
          <SettingItem icon="type" title="Language" value="English" isFirst />
          <SettingItem icon="bell" title="Notifications" value="On" />
          <SettingItem icon="shield" title="Privacy & Security" />
          <SettingItem icon="trash-2" title="Clear Cache" value="24 MB" color="#EF4444" isLast />
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function SettingItem({ icon, title, value, color, isFirst, isLast }: any) {
  const itemColor = color || '#111827';
  return (
    <TouchableOpacity style={[styles.settingItem, isFirst && styles.settingItemFirst, isLast && styles.settingItemLast]}>
      <View style={styles.settingLeft}>
        <Feather name={icon} size={20} color={itemColor} style={styles.settingIcon} />
        <Text style={[styles.settingTitle, { color: itemColor }]}>{title}</Text>
      </View>
      <View style={styles.settingRight}>
        {value && <Text style={styles.settingValue}>{value}</Text>}
        <Feather name="chevron-right" size={20} color="#9CA3AF" />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  container: { padding: 16, backgroundColor: '#FAFAFA', flexGrow: 1 },
  profileCard: { backgroundColor: '#fff', borderRadius: 24, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#F3F4F6', marginBottom: 24 },
  avatarContainer: { position: 'relative', marginBottom: 16 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#E5E7EB' },
  verifiedBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#007A5E', width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  name: { fontSize: 22, fontWeight: '800', color: '#111827', marginBottom: 4 },
  roleText: { fontSize: 13, color: '#007A5E', fontWeight: '700', marginBottom: 20 },
  statsRow: { flexDirection: 'row', gap: 24 },
  statBox: { alignItems: 'center' },
  statLabel: { fontSize: 10, color: '#9CA3AF', fontWeight: 'bold', marginBottom: 4, letterSpacing: 1 },
  statValue: { fontSize: 18, fontWeight: '800', color: '#111827' },
  settingsCard: { backgroundColor: '#fff', borderRadius: 24, borderWidth: 1, borderColor: '#F3F4F6', paddingHorizontal: 16 },
  settingItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  settingItemFirst: { },
  settingItemLast: { borderBottomWidth: 0 },
  settingLeft: { flexDirection: 'row', alignItems: 'center' },
  settingIcon: { marginRight: 12 },
  settingTitle: { fontSize: 15, fontWeight: '600' },
  settingRight: { flexDirection: 'row', alignItems: 'center' },
  settingValue: { fontSize: 13, color: '#9CA3AF', marginRight: 8 }
});
