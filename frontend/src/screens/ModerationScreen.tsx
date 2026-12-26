import React, { useCallback, useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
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
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { AuditLogItem, ModerationReportItem, SafetyReport } from '../types';

export default function ModerationScreen({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'safety' | 'reports' | 'audit'>('safety');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('OPEN');
  const [safetyQueue, setSafetyQueue] = useState<SafetyReport[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Decision modal state
  const [safetyTarget, setSafetyTarget] = useState<SafetyReport | null>(null);
  const [reportTarget, setReportTarget] = useState<ModerationReportItem | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'safety') {
        const res = await api.listSafetyAlerts();
        setSafetyQueue(res.items);
      } else if (tab === 'reports') {
        const res = await api.listModerationReports({
          status: statusFilter === 'ALL' ? undefined : statusFilter,
        });
        setReports(res.items);
      } else {
        const res = await api.listAuditLogs();
        setAuditLogs(res.items);
      }
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to load moderation queue.');
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSafetyDecision = async (verificationStatus?: string, lifecycleStatus?: string) => {
    if (!safetyTarget) return;
    setDecisionError(null);
    if (decisionReason.trim().length < 4) {
      setDecisionError('Mandatory decision reason required (min 4 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await api.reviewSafetyAlert(safetyTarget.id, {
        verification_status: verificationStatus,
        lifecycle_status: lifecycleStatus,
        reason: decisionReason.trim(),
      });
      setSafetyTarget(null);
      setDecisionReason('');
      await load();
    } catch (e: any) {
      setDecisionError(e instanceof ApiError ? e.message : 'Decision failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportDecision = async (action: string) => {
    if (!reportTarget) return;
    setDecisionError(null);
    if (decisionReason.trim().length < 4) {
      setDecisionError('Mandatory decision reason required (min 4 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await api.decideModerationReport(reportTarget.id, action, decisionReason.trim());
      setReportTarget(null);
      setDecisionReason('');
      await load();
    } catch (e: any) {
      setDecisionError(e instanceof ApiError ? e.message : 'Moderation decision failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.headerBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Moderator Console</Text>
          <Text style={styles.sub}>Safety verification, reported content triage & immutable audit trail</Text>
        </View>
        <Button title="Close" variant="ghost" onPress={onClose} />
      </View>

      <View style={styles.tabRow}>
        <Chip label="Safety Reports" active={tab === 'safety'} onPress={() => setTab('safety')} />
        <Chip label="Content Reports" active={tab === 'reports'} onPress={() => setTab('reports')} />
        <Chip label="Audit History" active={tab === 'audit'} onPress={() => setTab('audit')} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {error ? <ErrorBanner message={error} onRetry={load} /> : null}

        {tab === 'reports' ? (
          <View style={styles.filterRow}>
            <Chip label="Open" active={statusFilter === 'OPEN'} onPress={() => setStatusFilter('OPEN')} />
            <Chip label="Resolved" active={statusFilter === 'RESOLVED'} onPress={() => setStatusFilter('RESOLVED')} />
            <Chip label="All" active={statusFilter === 'ALL'} onPress={() => setStatusFilter('ALL')} />
          </View>
        ) : null}

        {loading ? (
          <LoadingState />
        ) : tab === 'safety' ? (
          safetyQueue.length === 0 ? (
            <EmptyState icon="shield" title="No safety reports to review" />
          ) : (
            <View style={{ gap: 12 }}>
              {safetyQueue.map((s) => (
                <Card key={s.id}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <StatusBadge status={s.verification_status} />
                      <StatusBadge status={s.severity} />
                    </View>
                    <StatusBadge status={s.lifecycle_status} />
                  </View>
                  <Text style={styles.cardTitle}>{s.title}</Text>
                  <Text style={styles.cardMeta}>
                    Area: {s.area_text} • Reporter: {s.reporter?.full_name || 'Resident'}
                  </Text>
                  <Text style={styles.cardBody}>{s.description}</Text>
                  <Button
                    title="Review / Update Status"
                    variant="secondary"
                    onPress={() => {
                      setDecisionError(null);
                      setDecisionReason('');
                      setSafetyTarget(s);
                    }}
                    style={{ marginTop: 10 }}
                  />
                </Card>
              ))}
            </View>
          )
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <EmptyState icon="check-circle" title="No moderation reports in queue" />
          ) : (
            <View style={{ gap: 12 }}>
              {reports.map((r) => (
                <Card key={r.id}>
                  <View style={styles.rowBetween}>
                    <StatusBadge status={r.status} labelOverride={`${r.target_type} • ${r.status}`} />
                    <StatusBadge status="HIGH" labelOverride={r.reason.replace(/_/g, ' ')} />
                  </View>
                  <Text style={styles.cardTitle}>{r.target_preview}</Text>
                  <Text style={styles.cardMeta}>Reported by: {r.reporter_name}</Text>
                  {r.details ? <Text style={styles.cardBody}>{r.details}</Text> : null}

                  {r.conflict_of_interest ? (
                    <View style={styles.coiBanner}>
                      <Feather name="alert-octagon" size={16} color={COLORS.danger} style={{ marginRight: 8 }} />
                      <Text style={styles.coiText}>
                        Conflict of Interest (BR-020): You authored or submitted this report. Reassignment is required.
                      </Text>
                    </View>
                  ) : null}

                  {r.status === 'OPEN' ? (
                    <Button
                      title={r.conflict_of_interest ? 'Blocked (Conflict of Interest)' : 'Adjudicate Report'}
                      variant={r.conflict_of_interest ? 'ghost' : 'primary'}
                      onPress={() => {
                        setDecisionError(null);
                        setDecisionReason('');
                        setReportTarget(r);
                      }}
                      style={{ marginTop: 10 }}
                    />
                  ) : (
                    <Text style={styles.resolvedNote}>
                      Decision: {r.decision_action} — {r.decision_reason}
                    </Text>
                  )}
                </Card>
              ))}
            </View>
          )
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
        )}
      </ScrollView>

      {/* Safety Review Modal */}
      <ModalShell visible={Boolean(safetyTarget)} title="Adjudicate Safety Report" onClose={() => setSafetyTarget(null)}>
        {safetyTarget ? (
          <>
            <Text style={styles.cardTitle}>{safetyTarget.title}</Text>
            <Text style={[styles.cardBody, { marginBottom: 12 }]}>{safetyTarget.description}</Text>
            {decisionError ? <ErrorBanner message={decisionError} /> : null}
            <InputField
              label="Mandatory Decision Reason *"
              value={decisionReason}
              onChangeText={setDecisionReason}
              placeholder="Document verification findings or resolution note..."
              multiline
            />
            <View style={{ gap: 8 }}>
              <Button
                title="Verify Alert (VERIFIED)"
                onPress={() => handleSafetyDecision('VERIFIED', 'ACTIVE')}
                loading={submitting}
              />
              <Button
                title="Mark Resolved (RESOLVED)"
                variant="secondary"
                onPress={() => handleSafetyDecision('VERIFIED', 'RESOLVED')}
                loading={submitting}
              />
              <Button
                title="Dismiss False / Invalid Alert"
                variant="danger"
                onPress={() => handleSafetyDecision('DISMISSED', 'DISMISSED')}
                loading={submitting}
              />
            </View>
          </>
        ) : null}
      </ModalShell>

      {/* Moderation Report Decision Modal */}
      <ModalShell visible={Boolean(reportTarget)} title="Adjudicate Content Report" onClose={() => setReportTarget(null)}>
        {reportTarget ? (
          <>
            <Text style={styles.cardTitle}>{reportTarget.target_preview}</Text>
            <Text style={[styles.cardMeta, { marginBottom: 12 }]}>Reason: {reportTarget.reason}</Text>
            {decisionError ? <ErrorBanner message={decisionError} /> : null}
            <InputField
              label="Mandatory Decision Reason *"
              value={decisionReason}
              onChangeText={setDecisionReason}
              placeholder="Explain why this decision is taken..."
              multiline
            />
            <View style={{ gap: 8 }}>
              <Button title="Dismiss Report" variant="secondary" onPress={() => handleReportDecision('DISMISS')} loading={submitting} />
              <Button title="Hide Violating Content" variant="danger" onPress={() => handleReportDecision('HIDE_CONTENT')} loading={submitting} />
              <Button title="Restrict Author Account (Warn)" variant="danger" onPress={() => handleReportDecision('WARN_USER')} loading={submitting} />
            </View>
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
  title: { fontSize: 19, fontWeight: '800', color: COLORS.text },
  sub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  container: { padding: 16, maxWidth: 960, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  cardMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  cardBody: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, lineHeight: 19 },
  coiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.dangerBg,
    padding: 10,
    borderRadius: RADII.md,
    marginTop: 10,
  },
  coiText: { flex: 1, fontSize: 12, color: COLORS.danger, fontWeight: '700' },
  resolvedNote: { fontSize: 12, color: COLORS.info, fontWeight: '600', marginTop: 8 },
});
