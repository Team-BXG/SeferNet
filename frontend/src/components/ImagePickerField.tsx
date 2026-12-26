import React, { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import { api, ApiError, resolveMediaUrl } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';

export default function ImagePickerField({
  label = 'Optional Photo (JPEG, PNG, WebP • max 5 MB)',
  value,
  onChange,
  entityType,
}: {
  label?: string;
  value: string | null;
  onChange: (url: string | null) => void;
  entityType?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePick = async () => {
    setError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Media library permission is required to choose a photo.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.85,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      setUploading(true);
      const uploaded = await api.uploadImage(
        {
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          file: (asset as any).file,
          fileSize: asset.fileSize,
        },
        entityType
      );
      onChange(uploaded.url);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const previewUri = resolveMediaUrl(value);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      {previewUri ? (
        <View style={styles.previewCard}>
          <Image source={{ uri: previewUri }} style={styles.previewImg} resizeMode="cover" />
          <View style={styles.previewActions}>
            <TouchableOpacity style={styles.smallBtn} onPress={handlePick} disabled={uploading}>
              <Feather name="refresh-cw" size={14} color={COLORS.primary} />
              <Text style={styles.smallBtnText}>Replace</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.smallBtn, { backgroundColor: COLORS.dangerBg }]} onPress={() => onChange(null)}>
              <Feather name="trash-2" size={14} color={COLORS.danger} />
              <Text style={[styles.smallBtnText, { color: COLORS.danger }]}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity style={styles.pickBtn} onPress={handlePick} disabled={uploading}>
          {uploading ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <>
              <Feather name="image" size={18} color={COLORS.primary} />
              <Text style={styles.pickText}>Select & Upload Photo</Text>
            </>
          )}
        </TouchableOpacity>
      )}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  pickText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryDark },
  previewCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
  },
  previewImg: { width: '100%', height: 150 },
  previewActions: { flexDirection: 'row', gap: 10, padding: 10, justifyContent: 'flex-end' },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.primaryLight,
  },
  smallBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDark },
  errorText: { fontSize: 12, color: COLORS.danger, marginTop: 6, fontWeight: '600' },
});
