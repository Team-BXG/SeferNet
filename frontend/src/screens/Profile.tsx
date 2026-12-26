import React, { useState } from 'react';
import { Image, Modal, Platform, SafeAreaView, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../components/Header';
import ImagePickerField from '../components/ImagePickerField';
import { Button, Card, Chip, ErrorBanner, InputField, ModalShell, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { api, ApiError, resolveMediaUrl } from '../services/api';
import { removeStoredItem } from '../services/storage';
import { COLORS, RADII } from '../theme/tokens';
import { AuthorSummary } from '../types';
import AdminScreen from './AdminScreen';
import ModerationScreen from './ModerationScreen';

export default function Profile({ navigation }: any) {
  const { user, activeMembership, role, language, refreshUser, logout } = useAuth();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Role dashboards
  const [modConsoleOpen, setModConsoleOpen] = useState(false);
  const [adminConsoleOpen, setAdminConsoleOpen] = useState(false);

  // Settings modals
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(user?.avatar_url || null);

  const [notifPrefsOpen, setNotifPrefsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [blocksOpen, setBlocksOpen] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<AuthorSummary[]>([]);

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confPw, setConfPw] = useState('');

  if (!user) return <SafeAreaView style={styles.safeArea} />;

  const isModerator = role === 'MODERATOR' || role === 'NEIGHBORHOOD_ADMIN' || role === 'SYSTEM_ADMIN';
  const isAdmin = role === 'NEIGHBORHOOD_ADMIN' || role === 'SYSTEM_ADMIN';
  const isCoordinator = role === 'COORDINATOR' || isAdmin;

  const initials = user.full_name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleSaveProfile = async () => {
    setErrorMsg(null);
    try {
      await api.updateProfile({ full_name: fullName.trim(), bio: bio.trim(), avatar_url: avatarUrl });
      await refreshUser();
      setEditProfileOpen(false);
      setStatusMsg('Profile updated.');
    } catch (e: any) {
      setErrorMsg(e instanceof ApiError ? e.message : 'Profile update failed.');
    }
  };

  const handleToggleLanguage = async (lang: 'en' | 'am') => {
    setErrorMsg(null);
    try {
      await api.updatePreferences({ language: lang });
      await refreshUser();
      setStatusMsg(`Language switched to ${lang === 'am' ? 'አማርኛ (Amharic)' : 'English'}.`);
    } catch (e: any) {
      setErrorMsg(e instanceof ApiError ? e.message : 'Language update failed.');
    }
  };

  const handleUpdatePref = async (patch: Record<string, boolean>) => {
    try {
      await api.updatePreferences(patch);
      await refreshUser();
    } catch (e: any) {
      setErrorMsg(e instanceof ApiError ? e.message : 'Preference update failed.');
    }
  };

  const handleChangePassword = async () => {
    setErrorMsg(null);
    if (newPw.length < 8 || newPw !== confPw) {
      setErrorMsg('New password must be at least 8 characters and match confirmation.');
      return;
    }
    try {
      const res = await api.changePassword({
        current_password: currPw,
        new_password: newPw,
        confirm_password: confPw,
      });
      setPasswordOpen(false);
      setCurrPw('');
      setNewPw('');
      setConfPw('');
      setStatusMsg(res.message);
    } catch (e: any) {
      setErrorMsg(e instanceof ApiError ? e.message : 'Password change failed.');
    }
  };

  const openBlockedModal = async () => {
    setBlocksOpen(true);
    try {
      const list = await api.listBlockedUsers();
      setBlockedUsers(list);
    } catch {
      setBlockedUsers([]);
    }
  };

  const handleClearCache = async () => {
    await removeStoredItem('sefernet_ui_cache');
    await refreshUser();
    setStatusMsg('Local application cache refreshed from PostgreSQL.');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header />
      <ScrollView contentContainerStyle={styles.container}>
        {statusMsg ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusMsg}</Text>
          </View>
        ) : null}
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        <Card style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            {resolveMediaUrl(user.avatar_url) ? (
              <Image source={{ uri: resolveMediaUrl(user.avatar_url)! }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarText}>{initials}</Text>
            )}
            {activeMembership?.verification_status === 'APPROVED' ? (
              <View style={styles.verifiedBadge}>
                <Feather name="shield" size={12} color="#FFFFFF" />
              </View>
            ) : null}
          </View>

          <Text style={styles.name}>{user.full_name}</Text>
          <Text style={styles.contactSub}>{user.email || user.phone_number}</Text>
          <View style={styles.badgeRow}>
            <StatusBadge
              status={activeMembership?.verification_status || 'PENDING'}
              labelOverride={`${role ? role.replace(/_/g, ' ') : 'Unverified'} • ${activeMembership?.neighborhood_name || 'No Kebele'}`}
            />
          </View>
          {user.bio ? <Text style={styles.bioText}>{user.bio}</Text> : null}

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>POSTS</Text>
              <Text style={styles.statValue}>{user.post_count}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>REPUTATION</Text>
              <Text style={[styles.statValue, { color: COLORS.primary }]}>{user.reputation_score}</Text>
            </View>
          </View>

          <Button
            title="Edit Profile"
            variant="secondary"
            icon="edit-2"
            onPress={() => {
              setFullName(user.full_name);
              setBio(user.bio || '');
              setAvatarUrl(user.avatar_url || null);
              setEditProfileOpen(true);
            }}
            style={{ marginTop: 14, width: '100%' }}
          />
        </Card>

        {/* Dedicated Role Workspaces */}
        {(isCoordinator || isModerator || isAdmin) ? (
          <Card style={styles.workspaceCard}>
            <Text style={styles.cardHeading}>Authorized Role Workspaces</Text>
            <View style={{ gap: 8 }}>
              {isCoordinator ? (
                <Button
                  title="Open Community Coordinator Workspace"
                  variant="secondary"
                  icon="users"
                  onPress={() => navigation.navigate('Coordination')}
                />
              ) : null}
              {isModerator ? (
                <Button
                  title="Open Moderator Console"
                  variant="secondary"
                  icon="shield"
                  onPress={() => setModConsoleOpen(true)}
                />
              ) : null}
              {isAdmin ? (
                <Button
                  title="Open Neighborhood Admin Console"
                  icon="settings"
                  onPress={() => setAdminConsoleOpen(true)}
                />
              ) : null}
            </View>
          </Card>
        ) : null}

        {/* Settings Card */}
        <Card style={styles.settingsCard}>
          <View style={styles.langRow}>
            <View style={styles.settingLeft}>
              <Feather name="type" size={19} color={COLORS.text} style={styles.settingIcon} />
              <Text style={styles.settingTitle}>{t(language, 'language')}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Chip label="English" active={language === 'en'} onPress={() => handleToggleLanguage('en')} />
              <Chip label="አማርኛ" active={language === 'am'} onPress={() => handleToggleLanguage('am')} />
            </View>
          </View>

          <SettingItem
            icon="bell"
            title={t(language, 'notifications')}
            value="Configure"
            onPress={() => setNotifPrefsOpen(true)}
          />
          <SettingItem
            icon="shield"
            title={t(language, 'privacySecurity')}
            value="Configure"
            onPress={() => setPrivacyOpen(true)}
          />
          <SettingItem
            icon="slash"
            title="Blocked Users"
            onPress={openBlockedModal}
          />
          <SettingItem
            icon="lock"
            title="Change Password"
            onPress={() => {
              setErrorMsg(null);
              setPasswordOpen(true);
            }}
          />
          <SettingItem
            icon="refresh-cw"
            title="Clear Local Cache"
            onPress={handleClearCache}
          />
          <SettingItem
            icon="log-out"
            title={t(language, 'logout')}
            color={COLORS.danger}
            isLast
            onPress={logout}
          />
        </Card>
      </ScrollView>

      {/* Role Consoles */}
      {modConsoleOpen ? (
        Platform.OS === 'web' ? (
          <View style={styles.webFullOverlay}>
            <ModerationScreen onClose={() => setModConsoleOpen(false)} />
          </View>
        ) : (
          <Modal visible={modConsoleOpen} animationType="slide" onRequestClose={() => setModConsoleOpen(false)}>
            <ModerationScreen onClose={() => setModConsoleOpen(false)} />
          </Modal>
        )
      ) : null}
      {adminConsoleOpen ? (
        Platform.OS === 'web' ? (
          <View style={styles.webFullOverlay}>
            <AdminScreen onClose={() => setAdminConsoleOpen(false)} />
          </View>
        ) : (
          <Modal visible={adminConsoleOpen} animationType="slide" onRequestClose={() => setAdminConsoleOpen(false)}>
            <AdminScreen onClose={() => setAdminConsoleOpen(false)} />
          </Modal>
        )
      ) : null}

      {/* Edit Profile Modal */}
      <ModalShell visible={editProfileOpen} title="Edit Profile" onClose={() => setEditProfileOpen(false)}>
        <InputField label="Full Name" value={fullName} onChangeText={setFullName} />
        <InputField label="Bio (Optional)" value={bio} onChangeText={setBio} placeholder="Short neighbor intro..." multiline />
        <ImagePickerField label="Profile Photo (Optional)" value={avatarUrl} onChange={setAvatarUrl} entityType="PROFILE" />
        <Button title="Save Profile" onPress={handleSaveProfile} />
      </ModalShell>

      {/* Notification Preferences Modal */}
      <ModalShell visible={notifPrefsOpen} title="Notification Preferences" onClose={() => setNotifPrefsOpen(false)}>
        {[
          { key: 'notify_safety', label: 'Neighborhood Safety Alerts (Critical alerts always deliver)' },
          { key: 'notify_messages', label: 'Direct & Marketplace Messages' },
          { key: 'notify_coordination', label: 'Edir, Ekub & Mutual-Aid Notices' },
          { key: 'notify_events', label: 'Community Events & Reminders' },
          { key: 'notify_comments', label: 'Comments on My Updates' },
        ].map((item) => (
          <View key={item.key} style={styles.switchRow}>
            <Text style={styles.switchLabel}>{item.label}</Text>
            <Switch
              value={Boolean((user.preferences as any)?.[item.key] ?? true)}
              onValueChange={(v) => handleUpdatePref({ [item.key]: v })}
              trackColor={{ true: COLORS.primary }}
            />
          </View>
        ))}
      </ModalShell>

      {/* Privacy Modal */}
      <ModalShell visible={privacyOpen} title="Privacy & Directory Settings" onClose={() => setPrivacyOpen(false)}>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Appear in verified neighbor directory for messaging</Text>
          <Switch
            value={Boolean(user.preferences?.directory_visible ?? true)}
            onValueChange={(v) => handleUpdatePref({ directory_visible: v })}
            trackColor={{ true: COLORS.primary }}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Show phone number to verified neighbors</Text>
          <Switch
            value={Boolean(user.preferences?.show_phone_to_neighbors ?? false)}
            onValueChange={(v) => handleUpdatePref({ show_phone_to_neighbors: v })}
            trackColor={{ true: COLORS.primary }}
          />
        </View>
      </ModalShell>

      {/* Change Password Modal */}
      <ModalShell visible={passwordOpen} title="Change Password" onClose={() => setPasswordOpen(false)}>
        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}
        <InputField label="Current Password" value={currPw} onChangeText={setCurrPw} secureTextEntry />
        <InputField label="New Password (min 8 chars)" value={newPw} onChangeText={setNewPw} secureTextEntry />
        <InputField label="Confirm New Password" value={confPw} onChangeText={setConfPw} secureTextEntry />
        <Button title="Update Password" onPress={handleChangePassword} />
      </ModalShell>

      {/* Blocked Users Modal */}
      <ModalShell visible={blocksOpen} title="Blocked Users" onClose={() => setBlocksOpen(false)}>
        {blockedUsers.length === 0 ? (
          <Text style={{ fontSize: 13, color: COLORS.textMuted }}>You have not blocked any neighbors.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {blockedUsers.map((b) => (
              <View key={b.id} style={styles.switchRow}>
                <Text style={styles.switchLabel}>{b.full_name}</Text>
                <Button
                  title="Unblock"
                  variant="secondary"
                  onPress={async () => {
                    await api.unblockUser(b.id);
                    setBlockedUsers((prev) => prev.filter((x) => x.id !== b.id));
                  }}
                />
              </View>
            ))}
          </View>
        )}
      </ModalShell>
    </SafeAreaView>
  );
}

function SettingItem({ icon, title, value, color, isLast, onPress }: any) {
  const itemColor = color || COLORS.text;
  return (
    <TouchableOpacity style={[styles.settingItem, isLast && { borderBottomWidth: 0 }]} onPress={onPress}>
      <View style={styles.settingLeft}>
        <Feather name={icon} size={19} color={itemColor} style={styles.settingIcon} />
        <Text style={[styles.settingTitle, { color: itemColor }]}>{title}</Text>
      </View>
      <View style={styles.settingRight}>
        {value ? <Text style={styles.settingValue}>{value}</Text> : null}
        <Feather name="chevron-right" size={18} color={COLORS.textLight} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  container: { padding: 16, backgroundColor: COLORS.bg, flexGrow: 1, maxWidth: 820, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  statusBanner: { backgroundColor: COLORS.successBg, padding: 12, borderRadius: RADII.md, marginBottom: 12, borderWidth: 1, borderColor: COLORS.primaryMint },
  statusBannerText: { color: COLORS.success, fontSize: 13, fontWeight: '700' },
  profileCard: { alignItems: 'center', padding: 22, marginBottom: 16 },
  avatarCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.primaryMint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  avatarImg: { width: 78, height: 78, borderRadius: 39 },
  avatarText: { fontSize: 26, fontWeight: '800', color: COLORS.primaryDark },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: COLORS.primary,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  name: { fontSize: 21, fontWeight: '800', color: COLORS.text },
  contactSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2, marginBottom: 8 },
  badgeRow: { marginBottom: 10 },
  bioText: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 12 },
  statsRow: { flexDirection: 'row', gap: 36, marginTop: 6 },
  statBox: { alignItems: 'center' },
  statLabel: { fontSize: 10, color: COLORS.textLight, fontWeight: '800', marginBottom: 2, letterSpacing: 1 },
  statValue: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  workspaceCard: { marginBottom: 16 },
  cardHeading: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  settingsCard: { paddingHorizontal: 16, paddingVertical: 4 },
  langRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    flexWrap: 'wrap',
    gap: 8,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  settingLeft: { flexDirection: 'row', alignItems: 'center' },
  settingIcon: { marginRight: 12 },
  settingTitle: { fontSize: 14, fontWeight: '600' },
  settingRight: { flexDirection: 'row', alignItems: 'center' },
  settingValue: { fontSize: 12, color: COLORS.textLight, marginRight: 6 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  switchLabel: { flex: 1, fontSize: 13, color: COLORS.text, fontWeight: '600', marginRight: 12 },
  webFullOverlay: {
    position: 'fixed' as any,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    backgroundColor: COLORS.bg,
  },
});
