import React from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n/translations';
import { COLORS, RADII } from '../theme/tokens';

export default function SearchBar({
  value,
  onChangeText,
  onSubmit,
  onClear,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  onClear?: () => void;
  placeholder?: string;
}) {
  const { language } = useAuth();
  return (
    <View style={styles.container}>
      <View style={styles.searchBox}>
        <Feather name="search" size={18} color={COLORS.textLight} style={styles.icon} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          returnKeyType="search"
          placeholder={placeholder || t(language, 'searchPlaceholder')}
          placeholderTextColor={COLORS.textLight}
          style={styles.input}
        />
        {value.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              onChangeText('');
              if (onClear) onClear();
            }}
            accessibilityLabel="Clear search"
          >
            <Feather name="x-circle" size={18} color={COLORS.textLight} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.surface },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 46,
  },
  icon: { marginRight: 8 },
  input: { flex: 1, fontSize: 14, color: COLORS.text },
});
