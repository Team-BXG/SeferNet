import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import ImagePickerField from './ImagePickerField';
import { Button, Chip, ErrorBanner, InputField, ModalShell } from './ui';

const INCIDENT_TYPES = [
  { key: 'HAZARD', label: 'Road / Hazard' },
  { key: 'UTILITY_DANGER', label: 'Power / Water Danger' },
  { key: 'SECURITY_INCIDENT', label: 'Security Incident' },
  { key: 'FIRE', label: 'Fire' },
  { key: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious Activity' },
  { key: 'OTHER', label: 'Other' },
];

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function SafetyAlertModal({
  visible,
  onClose,
  onSubmitted,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
}) {
  const [incidentType, setIncidentType] = useState('HAZARD');
  const [severity, setSeverity] = useState('MEDIUM');
  const [title, setTitle] = useState('');
  const [areaText, setAreaText] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [anonymousPublic, setAnonymousPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    if (title.trim().length < 4) {
      setError('Please enter a short alert title (at least 4 characters).');
      return;
    }
    if (areaText.trim().length < 2) {
      setError('Please enter an approximate neighborhood area or landmark.');
      return;
    }
    if (description.trim().length < 12) {
      setError('Please describe the hazard or incident (at least 12 characters).');
      return;
    }

    setSubmitting(true);
    try {
      await api.submitSafetyAlert({
        incident_type: incidentType,
        severity,
        title: title.trim(),
        area_text: areaText.trim(),
        description: description.trim(),
        image_url: imageUrl,
        is_anonymous_public: anonymousPublic,
      });
      setTitle('');
      setAreaText('');
      setDescription('');
      setImageUrl(null);
      setAnonymousPublic(false);
      if (onSubmitted) onSubmitted();
      onClose();
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Failed to submit safety report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell visible={visible} title="Report Neighborhood Safety Issue" onClose={onClose}>
      <View style={styles.noticeBox}>
        <Feather name="info" size={16} color={COLORS.warning} style={{ marginRight: 8, marginTop: 2 }} />
        <Text style={styles.noticeText}>
          SeferNet safety reports notify neighbors and moderators for local awareness. They do NOT automatically call
          police, fire, or ambulance services. Avoid naming private individuals or posting home addresses (BR-013).
        </Text>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      <Text style={styles.sectionLabel}>Incident Category</Text>
      <View style={styles.chipWrap}>
        {INCIDENT_TYPES.map((item) => (
          <Chip
            key={item.key}
            label={item.label}
            active={incidentType === item.key}
            onPress={() => setIncidentType(item.key)}
          />
        ))}
      </View>

      <Text style={styles.sectionLabel}>Severity Level</Text>
      <View style={styles.chipWrap}>
        {SEVERITIES.map((sev) => (
          <Chip key={sev} label={sev} active={severity === sev} onPress={() => setSeverity(sev)} />
        ))}
      </View>

      <InputField
        label="Alert Title *"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g., Open drainage cover near Block 2 pharmacy"
        maxLength={180}
      />
      <InputField
        label="Approximate Area / Landmark *"
        value={areaText}
        onChangeText={setAreaText}
        placeholder="e.g., Near Kebele 14 Elementary School Gate"
        maxLength={180}
      />
      <InputField
        label="Description *"
        value={description}
        onChangeText={setDescription}
        placeholder="Describe what neighbors should watch out for..."
        multiline
        maxLength={3000}
      />

      <ImagePickerField
        label="Optional Incident Photo"
        value={imageUrl}
        onChange={setImageUrl}
        entityType="SAFETY"
      />

      <View style={styles.anonRow}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={styles.anonTitle}>Hide my name from public feed</Text>
          <Text style={styles.anonSub}>Moderators still retain accountability internally.</Text>
        </View>
        <Switch value={anonymousPublic} onValueChange={setAnonymousPublic} trackColor={{ true: COLORS.primary }} />
      </View>

      <View style={styles.actionsRow}>
        <Button title="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button
          title="Submit Alert (Unverified)"
          variant="danger"
          onPress={handleSubmit}
          loading={submitting}
          icon="alert-triangle"
          style={{ flex: 2 }}
        />
      </View>
    </ModalShell>
  );
}

const styles = StyleSheet.create({
  noticeBox: {
    flexDirection: 'row',
    backgroundColor: COLORS.warningBg,
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 14,
  },
  noticeText: { flex: 1, fontSize: 12, color: COLORS.warning, lineHeight: 17, fontWeight: '600' },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  anonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceMuted,
    padding: 12,
    borderRadius: RADII.md,
    marginBottom: 16,
  },
  anonTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  anonSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
  actionsRow: { flexDirection: 'row', gap: 10 },
});
