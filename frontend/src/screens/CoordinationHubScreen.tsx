import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../components/Header';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  InputField,
  LoadingState,
  ModalShell,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { CoordinationCategory, CoordinationNotice, ParticipationResponseItem } from '../types';

const COORD_CATEGORIES: { key: CoordinationCategory | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'EDIR', label: 'Edir (እድር)' },
  { key: 'EKUB', label: 'Ekub (እቁብ)' },
  { key: 'FUNERAL', label: 'Funeral & Bereavement' },
  { key: 'CULTURAL_GATHERING', label: 'Cultural' },
  { key: 'VOLUNTEER', label: 'Volunteer' },
  { key: 'MUTUAL_AID', label: 'Mutual Aid' },
];

export default function CoordinationHubScreen({ navigation }: any) {
  const { user, role } = useAuth();
  const isCoordinatorOrAdmin =
    role === 'COORDINATOR' || role === 'NEIGHBORHOOD_ADMIN' || role === 'SYSTEM_ADMIN';

  const [workspaceView, setWorkspaceView] = useState<'browse' | 'coordinator'>('browse');
  const [categoryFilter, setCategoryFilter] = useState<CoordinationCategory | 'ALL'>('ALL');
  const [notices, setNotices] = useState<CoordinationNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Coordinator create/edit modal
  const [createOpen, setCreateOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState<CoordinationNotice | null>(null);
  const [formCategory, setFormCategory] = useState<CoordinationCategory>('EDIR');
  const [title, setTitle] = useState('');
  const [organizerName, setOrganizerName] = useState('');
  const [venueArea, setVenueArea] = useState('');
  const [supportNeeded, setSupportNeeded] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Responses modal
  const [responsesNotice, setResponsesNotice] = useState<CoordinationNotice | null>(null);
  const [responsesList, setResponsesList] = useState<ParticipationResponseItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCoordination({
        category: categoryFilter === 'ALL' ? undefined : categoryFilter,
        mine_only: workspaceView === 'coordinator',
      });
      setNotices(res.items);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to load cultural coordination notices.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, workspaceView]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreateModal = (cat: CoordinationCategory) => {
    setEditingNotice(null);
    setFormCategory(cat);
    setTitle('');
    setOrganizerName(user?.full_name || '');
    setVenueArea('');
    setSupportNeeded('');
    setContactNote('');
    setDescription('');
    setFormError(null);
    setCreateOpen(true);
  };

  const openEditModal = (n: CoordinationNotice) => {
    setEditingNotice(n);
    setFormCategory(n.category);
    setTitle(n.title);
    setOrganizerName(n.organizer_name);
    setVenueArea(n.venue_area);
    setSupportNeeded(n.support_needed || '');
    setContactNote(n.contact_note || '');
    setDescription(n.description);
    setFormError(null);
    setCreateOpen(true);
  };

  const handleSave = async () => {
    setFormError(null);
    if (title.trim().length < 3 || description.trim().length < 5 || venueArea.trim().length < 2) {
      setFormError('Title, venue/area, and description are required.');
      return;
    }
    setSubmitting(true);
    try {
      if (editingNotice) {
        await api.updateCoordination(editingNotice.id, {
          title: title.trim(),
          description: description.trim(),
          organizer_name: organizerName.trim(),
          venue_area: venueArea.trim(),
          support_needed: supportNeeded.trim() || undefined,
          contact_note: contactNote.trim() || undefined,
        });
      } else {
        await api.createCoordination({
          category: formCategory,
          title: title.trim(),
          description: description.trim(),
          organizer_name: organizerName.trim(),
          venue_area: venueArea.trim(),
          support_needed: supportNeeded.trim() || undefined,
          contact_note: contactNote.trim() || undefined,
        });
      }
      setCreateOpen(false);
      await load();
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Failed to save notice.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (noticeId: string, responseType: string) => {
    try {
      const updated = await api.respondCoordination(noticeId, responseType);
      setNotices((prev) => prev.map((n) => (n.id === noticeId ? updated : n)));
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not update response.');
    }
  };

  const handleOpenResponses = async (notice: CoordinationNotice) => {
    setResponsesNotice(notice);
    try {
      const list = await api.listCoordinationResponses(notice.id);
      setResponsesList(list);
    } catch {
      setResponsesList([]);
    }
  };

  const handleContactOrganizer = async (notice: CoordinationNotice) => {
    try {
      const conv = await api.openChat({
        recipient_id: notice.coordinator.id,
        category: 'COORDINATION',
        context_type: 'COORDINATION',
        context_id: notice.id,
        context_title: notice.title,
        initial_message: `Hello, regarding "${notice.title}" (${notice.category}):`,
      });
      navigation.navigate('Chats', { openConversationId: conv.id, initialCategory: 'COORDINATION' });
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not contact organizer.');
    }
  };

  const fieldHintByCategory =
    formCategory === 'FUNERAL'
      ? 'Respectful bereavement & dinkuan tent hospitality details (no financial ledger)'
      : formCategory === 'EKUB'
      ? 'Gathering schedule & informational coordination only (contributions remain offline)'
      : formCategory === 'VOLUNTEER'
      ? 'Tasks, tools needed, and meeting point'
      : 'Purpose, date/time, and community participation details';

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header onOpenProfile={() => navigation.navigate('Me')} />

      <ScrollView contentContainerStyle={styles.container}>
        <Card style={styles.bannerCard}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>Edir, Ekub & Cultural Coordination Hub</Text>
              <Text style={styles.bannerSub}>
                Supporting traditional Ethiopian neighborhood solidarity, bereavement notices, cultural gatherings, and
                volunteer mutual aid—strictly without financial custody (BR-010 / BR-011).
              </Text>
            </View>
          </View>
          {isCoordinatorOrAdmin ? (
            <View style={styles.workspaceSwitch}>
              <Chip
                label="Community Notices"
                active={workspaceView === 'browse'}
                onPress={() => setWorkspaceView('browse')}
              />
              <Chip
                label="Coordinator Workspace"
                active={workspaceView === 'coordinator'}
                onPress={() => setWorkspaceView('coordinator')}
              />
            </View>
          ) : null}
        </Card>

        {isCoordinatorOrAdmin && workspaceView === 'coordinator' ? (
          <Card style={styles.coordBox}>
            <Text style={styles.coordHeading}>Coordinator Operations — Create Specific Notice</Text>
            <View style={styles.coordBtnGrid}>
              <Button title="+ Edir Notice" variant="secondary" onPress={() => openCreateModal('EDIR')} />
              <Button title="+ Ekub Info" variant="secondary" onPress={() => openCreateModal('EKUB')} />
              <Button title="+ Funeral Calling" variant="secondary" onPress={() => openCreateModal('FUNERAL')} />
              <Button title="+ Cultural Event" variant="secondary" onPress={() => openCreateModal('CULTURAL_GATHERING')} />
              <Button title="+ Volunteer Drive" onPress={() => openCreateModal('VOLUNTEER')} />
            </View>
          </Card>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {COORD_CATEGORIES.map((c) => (
            <Chip
              key={c.key}
              label={c.label}
              active={categoryFilter === c.key}
              onPress={() => setCategoryFilter(c.key)}
            />
          ))}
        </ScrollView>

        {error ? <ErrorBanner message={error} onRetry={load} /> : null}

        {loading ? (
          <LoadingState />
        ) : notices.length === 0 ? (
          <EmptyState
            icon="users"
            title="No coordination notices yet"
            subtitle="Edir, Ekub, funeral, cultural, and volunteer announcements appear here."
          />
        ) : (
          <View style={{ gap: 12 }}>
            {notices.map((n) => (
              <Card key={n.id}>
                <View style={styles.rowBetween}>
                  <StatusBadge status="ACTIVE" labelOverride={n.category.replace(/_/g, ' ')} />
                  <StatusBadge status={n.status} />
                </View>
                <Text style={styles.noticeTitle}>{n.title}</Text>
                <Text style={styles.noticeMeta}>
                  Organizer: {n.organizer_name} • Venue: {n.venue_area}
                </Text>
                {n.event_datetime ? (
                  <Text style={styles.noticeMeta}>
                    Scheduled: {new Date(n.event_datetime).toLocaleString()}
                  </Text>
                ) : null}
                <Text style={styles.noticeDesc}>{n.description}</Text>
                {n.support_needed ? (
                  <View style={styles.supportBox}>
                    <Feather name="heart" size={14} color={COLORS.primary} style={{ marginRight: 6 }} />
                    <Text style={styles.supportText}>Mutual-Aid Support Needed: {n.support_needed}</Text>
                  </View>
                ) : null}

                <Text style={styles.countsText}>
                  Participating: {n.participating_count} • Volunteering: {n.volunteering_count} • Interested:{' '}
                  {n.interested_count}
                </Text>

                <View style={styles.actionsRow}>
                  {n.status !== 'CLOSED' && n.status !== 'CANCELED' ? (
                    <>
                      <Button
                        title={n.my_response === 'PARTICIPATING' ? 'Participating ✓' : 'Participate'}
                        variant={n.my_response === 'PARTICIPATING' ? 'primary' : 'secondary'}
                        onPress={() => handleRespond(n.id, 'PARTICIPATING')}
                      />
                      <Button
                        title={n.my_response === 'VOLUNTEERING' ? 'Volunteering ✓' : 'Volunteer'}
                        variant={n.my_response === 'VOLUNTEERING' ? 'primary' : 'ghost'}
                        onPress={() => handleRespond(n.id, 'VOLUNTEERING')}
                      />
                    </>
                  ) : null}

                  {n.coordinator.id !== user?.id ? (
                    <Button
                      title="Message Organizer"
                      variant="ghost"
                      icon="message-square"
                      onPress={() => handleContactOrganizer(n)}
                    />
                  ) : null}

                  {isCoordinatorOrAdmin && (n.coordinator.id === user?.id || role === 'NEIGHBORHOOD_ADMIN') ? (
                    <>
                      <Button title="Responses" variant="secondary" onPress={() => handleOpenResponses(n)} />
                      <Button title="Edit" variant="ghost" onPress={() => openEditModal(n)} />
                      {n.status !== 'CLOSED' ? (
                        <Button
                          title="Close Notice"
                          variant="danger"
                          onPress={() => api.updateCoordination(n.id, { status: 'CLOSED' }).then(load)}
                        />
                      ) : null}
                    </>
                  ) : null}
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Coordinator Create / Edit Modal */}
      <ModalShell
        visible={createOpen}
        title={editingNotice ? 'Update Coordination Notice' : `Create ${formCategory.replace(/_/g, ' ')} Notice`}
        onClose={() => setCreateOpen(false)}
      >
        <Text style={styles.helperHint}>{fieldHintByCategory}</Text>
        {formError ? <ErrorBanner message={formError} /> : null}
        <InputField label="Title *" value={title} onChangeText={setTitle} placeholder="Clear community notice title" />
        <InputField label="Organizer / Edir / Committee Name *" value={organizerName} onChangeText={setOrganizerName} />
        <InputField label="Venue / Area *" value={venueArea} onChangeText={setVenueArea} placeholder="e.g., Block 5 Compound / Edir Hall" />
        <InputField
          label="Non-Financial Support Needed (Optional)"
          value={supportNeeded}
          onChangeText={setSupportNeeded}
          placeholder="e.g., 10 chairs, afternoon tea volunteers"
        />
        <InputField
          label="Contact Note (Optional)"
          value={contactNote}
          onChangeText={setContactNote}
          placeholder="e.g., Message coordinator via SeferNet"
        />
        <InputField
          label="Description *"
          value={description}
          onChangeText={setDescription}
          placeholder="Share respectful, accurate details..."
          multiline
        />
        <Button title={editingNotice ? 'Save Updates' : 'Publish Notice'} onPress={handleSave} loading={submitting} />
      </ModalShell>

      {/* Participation Responses Modal */}
      <ModalShell
        visible={Boolean(responsesNotice)}
        title={`Participation Responses — ${responsesNotice?.title || ''}`}
        onClose={() => setResponsesNotice(null)}
      >
        {responsesList.length === 0 ? (
          <EmptyState icon="users" title="No responses yet" subtitle="Neighbor participation responses will appear here." />
        ) : (
          <View style={{ gap: 10 }}>
            {responsesList.map((r) => (
              <Card key={r.id} style={{ padding: 12 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.respName}>{r.user_name}</Text>
                  <StatusBadge status="ACTIVE" labelOverride={r.response_type} />
                </View>
                {r.note ? <Text style={styles.respNote}>{r.note}</Text> : null}
              </Card>
            ))}
          </View>
        )}
      </ModalShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 16, paddingBottom: 40, maxWidth: 960, width: '100%', alignSelf: 'center' },
  bannerCard: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primaryMint, marginBottom: 14 },
  bannerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.primaryDark },
  bannerSub: { fontSize: 12, color: COLORS.primaryDark, lineHeight: 18, marginTop: 4 },
  workspaceSwitch: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  coordBox: { marginBottom: 14 },
  coordHeading: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  coordBtnGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterRow: { gap: 8, paddingBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noticeTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  noticeMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  noticeDesc: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19, marginTop: 8 },
  supportBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    padding: 8,
    borderRadius: RADII.sm,
    marginTop: 8,
  },
  supportText: { flex: 1, fontSize: 12, color: COLORS.primaryDark, fontWeight: '600' },
  countsText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  helperHint: { fontSize: 12, color: COLORS.primaryDark, backgroundColor: COLORS.primaryLight, padding: 10, borderRadius: RADII.sm, marginBottom: 12 },
  respName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  respNote: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
});
