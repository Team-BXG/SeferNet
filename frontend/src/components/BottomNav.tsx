import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { COLORS } from '../theme/tokens';

export default function BottomNav({ state, navigation, onPressSafetyAlert }: any) {
  const { language } = useAuth();

  const isActive = (name: string) => {
    if (!state) return false;
    return state.routes[state.index]?.name === name;
  };

  const navigateTo = (name: string) => {
    if (navigation) navigation.navigate(name);
  };

  const getColor = (name: string) => (isActive(name) ? COLORS.primary : COLORS.textLight);

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Feed')} accessibilityLabel="Home">
        <Feather name="home" size={22} color={getColor('Feed')} />
        <Text style={[styles.tabText, isActive('Feed') && styles.activeText]}>{t(language, 'feedTab')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Explore')} accessibilityLabel="Services and Search">
        <Feather name="grid" size={22} color={getColor('Explore')} />
        <Text style={[styles.tabText, isActive('Explore') && styles.activeText]}>{t(language, 'exploreTab')}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.centerAlertBtn}
        onPress={onPressSafetyAlert}
        accessibilityLabel="Submit neighborhood safety alert"
      >
        <View style={styles.alertCircle}>
          <Feather name="alert-triangle" size={20} color="#FFFFFF" />
        </View>
        <Text style={styles.alertLabel}>{t(language, 'safetyAlert')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Coordination')} accessibilityLabel="Edir and Hub">
        <Feather name="users" size={22} color={getColor('Coordination')} />
        <Text style={[styles.tabText, isActive('Coordination') && styles.activeText]}>
          {t(language, 'coordinationTab')}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Chats')} accessibilityLabel="Chats">
        <Feather name="message-square" size={22} color={getColor('Chats')} />
        <Text style={[styles.tabText, isActive('Chats') && styles.activeText]}>{t(language, 'chatsTab')}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.tab} onPress={() => navigateTo('Me')} accessibilityLabel="Profile">
        <Feather name="user" size={22} color={getColor('Me')} />
        <Text style={[styles.tabText, isActive('Me') && styles.activeText]}>{t(language, 'meTab')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    backgroundColor: COLORS.surface,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 22 : 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  tab: { alignItems: 'center', justifyContent: 'center', minWidth: 48, minHeight: 44 },
  tabText: { fontSize: 10, color: COLORS.textLight, marginTop: 3, fontWeight: '600' },
  activeText: { color: COLORS.primary, fontWeight: '800' },
  centerAlertBtn: { alignItems: 'center', justifyContent: 'center', minWidth: 58 },
  alertCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertLabel: { fontSize: 9, color: COLORS.danger, fontWeight: '800', marginTop: 2 },
});
