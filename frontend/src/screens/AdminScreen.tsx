import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { COLORS } from '../theme/tokens';
import { AuditLogItem, MembershipAdminItem, MembershipRole, VerificationStatus } from '../types';

const ASSIGNABLE_ROLES: MembershipRole[] = ['RESIDENT', 'COORDINATOR', 'MODERATOR', 'NEIGHBORHOOD_ADMIN'];

export default function AdminScreen({ onClose }: { onClose: () => void }) {
  const { user, activeMembership } = useAuth();
  const [tab, setTab] = useState<'members' | 'official' | 'audit'>('members');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('PENDING');
  const [memberships, setMemberships] = useState<MembershipAdminItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Membership decision modal
  const [targetMem, setTargetMem] = useState<MembershipAdminItem | null>(null);
  const [reason, setReason] = useState('');
  const [selectedRole, setSelectedRole] = useState<MembershipRole>('RESIDENT');
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Official announcement form
  const [offCategory, setOffCategory] = useState('UTILITIES_INFRASTRUCTURE');
  const [offTitle, setOffTitle] = useState('');
  const [offBody, setOffBody] = useState('');
  const [offSuccess, setOffSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'members') {
        const list = await api.listAdminMemberships(statusFilter === 'ALL' ? undefined : statusFilter);
        setMemberships(list);
      } else if (tab === 'audit') {
        const res = await api.listAuditLogs();
        setAuditLogs(res.items);
      }
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to load admin workspace.');
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecision = async (newStatus: VerificationStatus) => {
    if (!targetMem) return;
    setModalError(null);
    if (reason.trim().length < 3) {
      setModalError('Reason is required (min 3 chars).');
      return;
    }
    setSubmitting(true);
    try {
      await api.decideMembership(targetMem.id, newStatus, reason.trim());
      setTargetMem(null);
      setReason('');
      await load();
    } catch (e: any) {
      setModalError(e instanceof ApiError ? e.message : 'Membership decision failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async () => {
    if (!targetMem) return;
    setModalError(null);
    if (reason.trim().length < 3) {
      setModalError('Reason is required for role change.');
      return;
    }
    setSubmitting(true);
    try {
      await api.assignMembershipRole(targetMem.id, selectedRole, reason.trim());
      setTargetMem(null);
      setReason('');
      await load();
    } catch (e: any) {
      setModalError(e instanceof ApiError ? e.message : 'Role update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublishOfficial = async () => {
    setError(null);
    setOffSuccess(null);
    if (offTitle.trim().length < 3 || offBody.trim().length < 5) {
      setError('Official notice title and body are required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.createPost({
        category: offCategory,
        title: offTitle.trim(),
        body: offBody.trim(),
        is_official: true,
        is_pinned: true,
      });
      setOffTitle('');
      setOffBody('');
      setOffSuccess('Official Kebele announcement published and residents notified.');
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Failed to publish official announcement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.headerBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Neighborhood Admin — {activeMembership?.neighborhood_name}</Text>
          <Text style={styles.sub}>Membership verification, role assignment, official Kebele notices & audit logs</Text>
        </View>
        <Button title="Close" variant="ghost" onPress={onClose} />
      </View>

      <View style={styles.tabRow}>
        <Chip label="Memberships & Roles" active={tab === 'members'} onPress={() => setTab('members')} />
        <Chip label="Official Notice" active={tab === 'official'} onPress={() => setTab('official')} />
        <Chip label="Audit History" active={tab === 'audit'} onPress={() => setTab('audit')} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {error ? <ErrorBanner message={error} onRetry={load} /> : null}

        {tab === 'members' ? (
          <>
            <View style={styles.filterRow}>
              {(['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED', 'ALL'] as const).map((st) => (
                <Chip
                  key={st}
                  label={st}
                  active={statusFilter === st}
                  onPress={() => setStatusFilter(st)}
                />
              ))}
            </View>
            {loading ? (
              <LoadingState />
            ) : memberships.length === 0 ? (
              <EmptyState icon="users" title="No membership records match this filter" />
            ) : (
              <View style={{ gap: 10 }}>
                {memberships.map((m) => (
                  <Card key={m.id}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{m.user_name}</Text>
                        <Text style={styles.cardMeta}>
                          {m.user_email || m.user_phone} • Role: {m.role.replace(/_/g, ' ')}
                        </Text>
                      </View>
                      <StatusBadge status={m.verification_status} />
                    </View>
                    {m.request_note ? <Text style={styles.cardBody}>Request Note: {m.request_note}</Text> : null}
                    {m.decision_reason ? <Text style={styles.cardMeta}>Last Decision: {m.decision_reason}</Text> : null}
                    {m.user_id !== user?.id ? (
                      <Button
                        title="Manage Membership & Role"
                        variant="secondary"
                        onPress={() => {
                          setModalError(null);
                          setReason('');
                          setSelectedRole(m.role);
                          setTargetMem(m);
                        }}
                        style={{ marginTop: 10 }}
                      />
                    ) : null}
                  </Card>
                ))}
              </View>
            )}
          </>
        ) : null}

        {tab === 'official' ? (
          <Card>
            <Text style={styles.cardTitle}>Publish Official Kebele Announcement (BR-006)</Text>
            <Text style={[styles.cardMeta, { marginBottom: 14 }]}>
              Official announcements carry the verified Kebele badge, are pinned to the feed, and notify all residents.
            </Text>
            {offSuccess ? <Text style={styles.successText}>{offSuccess}</Text> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {[
                { key: 'UTILITIES_INFRASTRUCTURE', label: 'Utilities & Roads' },
                { key: 'GENERAL', label: 'General Civic' },
                { key: 'PUBLIC_SAFETY', label: 'Public Safety' },
                { key: 'COMMUNITY_ACTIVITIES', label: 'Cleanup / Activity' },
              ].map((c) => (
                <Chip key={c.key} label={c.label} active={offCategory === c.key} onPress={() => setOffCategory(c.key)} />
              ))}
            </View>
            <InputField
              label="Official Headline *"
              value={offTitle}
              onChangeText={setOffTitle}
              placeholder="e.g., Water Pumping Schedule — Zone A & B"
            />
            <InputField
              label="Official Notice Details *"
              value={offBody}
              onChangeText={setOffBody}
              placeholder="Write authoritative neighborhood instructions..."
              multiline
            />
            <Button title="Publish Official Notice" icon="shield" onPress={handlePublishOfficial} loading={submitting} />
          </Card>
        ) : null}

        {tab === 'audit' ? (
          loading ? (
            <LoadingState />
          ) : auditLogs.length === 0 ? (
            <EmptyState icon="list" title="No audit logs yet" />
          ) : (
            <View style={{ gap: 10 }}>
              {auditLogs.map((log) => (
                <Card key={log.id} style={{ padding: 12 }}>
                  <View style={styles.rowBetween}>
                    <StatusBadge status="RESOLVED" labelOverride={log.action_type} />
                    <Text style={styles.cardMeta}>{new Date(log.created_at).toLocaleString()}</Text>
                  </View>
                  <Text style={styles.cardMeta}>
                    Actor: {log.actor_name} • Target: {log.target_type}
                  </Text>
                  <Text style={styles.cardBody}>{log.reason}</Text>
                </Card>
              ))}
            </View>
          )
        ) : null}
      </ScrollView>

      {/* Manage Membership & Role Modal */}
      <ModalShell
        visible={Boolean(targetMem)}
        title={`Manage ${targetMem?.user_name || ''}`}
        onClose={() => setTargetMem(null)}
      >
        {targetMem ? (
          <>
            {modalError ? <ErrorBanner message={modalError} /> : null}
            <InputField
              label="Mandatory Administrative Reason *"
              value={reason}
              onChangeText={setReason}
              placeholder="e.g., Verified Kebele 14 residency / Appointed Edir coordinator"
            />
            <Text style={styles.sectionLabel}>Membership Verification Decision</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
              <Button title="Approve" onPress={() => handleDecision('APPROVED')} loading={submitting} />
              <Button title="Reject" variant="danger" onPress={() => handleDecision('REJECTED')} loading={submitting} />
              <Button title="Suspend" variant="danger" onPress={() => handleDecision('SUSPENDED')} loading={submitting} />
            </View>

            {targetMem.verification_status === 'APPROVED' ? (
              <>
                <Text style={styles.sectionLabel}>Assign Neighborhood Role</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {ASSIGNABLE_ROLES.map((r) => (
                    <Chip
                      key={r}
                      label={r.replace(/_/g, ' ')}
                      active={selectedRole === r}
                      onPress={() => setSelectedRole(r)}
                    />
                  ))}
                </View>
                <Button title="Save Role Assignment" variant="secondary" onPress={handleRoleChange} loading={submitting} />
              </>
            ) : null}
          </>
        ) : null}
      </ModalShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  container: { padding: 16, maxWidth: 960, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  cardMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  cardBody: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  successText: { fontSize: 13, fontWeight: '700', color: COLORS.success, marginBottom: 10 },
});
