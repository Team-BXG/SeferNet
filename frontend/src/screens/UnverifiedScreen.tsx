import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button, Card, ErrorBanner, InputField, LoadingState, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { MembershipSummary, Neighborhood } from '../types';

export default function UnverifiedScreen() {
  const { user, refreshUser, logout } = useAuth();
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [memberships, setMemberships] = useState<MembershipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [nList, mList] = await Promise.all([api.listNeighborhoods(), api.getMyMemberships()]);
      setNeighborhoods(nList);
      setMemberships(mList);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Unable to load neighborhoods.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRequestJoin = async (neighborhoodId: string) => {
    setError(null);
    setInfoMsg(null);
    setSubmittingId(neighborhoodId);
    try {
      await api.joinNeighborhood(neighborhoodId, note.trim() || undefined);
      setNote('');
      setInfoMsg('Membership request submitted! Your Kebele Administrator will review it.');
      await load();
      await refreshUser();
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not submit request.');
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topBar}>
          <View>
            <Text style={styles.welcomeTitle}>Welcome, {user?.full_name}</Text>
            <Text style={styles.welcomeSub}>Account Status: {user?.account_status}</Text>
          </View>
          <Button title="Log Out" variant="ghost" onPress={logout} icon="log-out" />
        </View>

        <Card style={styles.noticeCard}>
          <View style={styles.noticeRow}>
            <Feather name="shield" size={22} color={COLORS.warning} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>Neighborhood Verification Required (BR-003)</Text>
              <Text style={styles.noticeBody}>
                To protect local privacy and prevent spam, resident feeds, safety reporting, marketplace listings, and
                private messaging unlock only after your Kebele membership is approved.
              </Text>
            </View>
          </View>
          <Button
            title="Check Approval Status"
            variant="secondary"
            icon="refresh-cw"
            onPress={async () => {
              await load();
              await refreshUser();
            }}
            style={{ marginTop: 12 }}
          />
        </Card>

        {error ? <ErrorBanner message={error} onRetry={load} /> : null}
        {infoMsg ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{infoMsg}</Text>
          </View>
        ) : null}

        {loading ? (
          <LoadingState message="Loading neighborhoods..." />
        ) : (
          <>
            {memberships.length > 0 ? (
              <View style={{ marginBottom: 20 }}>
                <Text style={styles.sectionTitle}>Your Membership Requests</Text>
                <View style={{ gap: 10 }}>
                  {memberships.map((m) => (
                    <Card key={m.id}>
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.nName}>
                            {m.neighborhood_name} • {m.neighborhood_city}
                          </Text>
                          <Text style={styles.nSub}>Role: {m.role.replace(/_/g, ' ')}</Text>
                        </View>
                        <StatusBadge status={m.verification_status} />
                      </View>
                      {m.decision_reason ? (
                        <Text style={styles.reasonText}>Admin Note: {m.decision_reason}</Text>
                      ) : null}
                      {m.verification_status === 'REJECTED' ? (
                        <Button
                          title="Resubmit Request"
                          variant="secondary"
                          onPress={() => handleRequestJoin(m.neighborhood_id)}
                          loading={submittingId === m.neighborhood_id}
                          style={{ marginTop: 10 }}
                        />
                      ) : null}
                    </Card>
                  ))}
                </View>
              </View>
            ) : null}

            <Text style={styles.sectionTitle}>Available Neighborhoods</Text>
            <InputField
              label="Optional Residency Note for Kebele Admin"
              value={note}
              onChangeText={setNote}
              placeholder="e.g., Block 3 resident near elementary school"
            />
            <View style={{ gap: 12 }}>
              {neighborhoods.map((n) => {
                const existing = memberships.find((m) => m.neighborhood_id === n.id);
                return (
                  <Card key={n.id}>
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.nName}>
                          {n.name}, {n.city}
                        </Text>
                        <Text style={styles.nSub}>{n.region} Region</Text>
                        {n.description ? <Text style={styles.nDesc}>{n.description}</Text> : null}
                      </View>
                      {existing ? (
                        <StatusBadge status={existing.verification_status} />
                      ) : (
                        <Button
                          title="Request Join"
                          onPress={() => handleRequestJoin(n.id)}
                          loading={submittingId === n.id}
                        />
                      )}
                    </View>
                  </Card>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  container: { padding: 18, maxWidth: 720, width: '100%', alignSelf: 'center', paddingBottom: 48 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  welcomeTitle: { fontSize: 20, fontWeight: '800', color: COLORS.text },
  welcomeSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  noticeCard: { backgroundColor: COLORS.warningBg, borderColor: '#FDE68A', marginBottom: 16 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start' },
  noticeTitle: { fontSize: 15, fontWeight: '800', color: COLORS.warning, marginBottom: 4 },
  noticeBody: { fontSize: 13, color: COLORS.warning, lineHeight: 19 },
  infoBox: {
    backgroundColor: COLORS.successBg,
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryMint,
    marginBottom: 12,
  },
  infoText: { color: COLORS.success, fontSize: 13, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nName: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  nSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  nDesc: { fontSize: 12, color: COLORS.textSecondary, marginTop: 6 },
  reasonText: { fontSize: 12, color: COLORS.textSecondary, marginTop: 8, fontStyle: 'italic' },
});
