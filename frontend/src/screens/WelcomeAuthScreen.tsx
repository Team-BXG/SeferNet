import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Button, Card, Chip, ErrorBanner, InputField } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';

type AuthMode = 'welcome' | 'login' | 'register' | 'recovery';

export default function WelcomeAuthScreen() {
  const { setSessionFromAuth } = useAuth();
  const [mode, setMode] = useState<AuthMode>('welcome');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [prefLang, setPrefLang] = useState<'en' | 'am'>('en');

  // Recovery fields
  const [recIdentifier, setRecIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const resetMessages = () => {
    setError(null);
    setSuccessMsg(null);
  };

  const handleLogin = async () => {
    resetMessages();
    if (!identifier.trim() || !password) {
      setError('Please enter your email/phone and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(identifier.trim(), password);
      await setSessionFromAuth(res.access_token, res.refresh_token, res.user);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    resetMessages();
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError('Please provide an email address or a phone number.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.register({
        full_name: fullName.trim(),
        email: email.trim() || undefined,
        phone_number: phone.trim() || undefined,
        password: regPassword,
        confirm_password: confirmPassword,
        preferred_language: prefLang,
      });
      await setSessionFromAuth(res.access_token, res.refresh_token, res.user);
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    resetMessages();
    if (!recIdentifier.trim()) {
      setError('Enter your registered email or phone number.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.requestPasswordRecovery(recIdentifier.trim());
      setOtpSent(true);
      setSuccessMsg(
        res.dev_otp_preview
          ? `${res.message} (Dev OTP: ${res.dev_otp_preview})`
          : res.message
      );
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Recovery request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    resetMessages();
    if (otpCode.trim().length !== 6) {
      setError('Enter the 6-digit recovery code.');
      return;
    }
    if (newPassword.length < 8 || newPassword !== confirmNewPassword) {
      setError('New password must be at least 8 characters and match confirmation.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.confirmPasswordReset({
        identifier: recIdentifier.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
        confirm_password: confirmNewPassword,
      });
      setSuccessMsg(res.message);
      setOtpSent(false);
      setMode('login');
      setIdentifier(recIdentifier.trim());
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <View style={styles.logoMark}>
            <Feather name="compass" size={28} color="#FFFFFF" />
          </View>
          <Text style={styles.brandName}>SeferNet</Text>
          <Text style={styles.tagline}>
            Hyper-Local Neighborhood & Community Coordination Platform • Kebele 14, Bahir Dar
          </Text>
        </View>

        {mode === 'welcome' ? (
          <View style={styles.welcomeWrap}>
            <Card style={styles.featureCard}>
              <Text style={styles.welcomeHeading}>Your Digital Neighborhood Center</Text>
              <Text style={styles.welcomeSub}>
                Stay informed, coordinate traditional community life, and verify local updates in one trusted Kebele workspace.
              </Text>
              {[
                { icon: 'shield', title: 'Official Kebele & Utility Notices', sub: 'Water schedules, road work, and sanitation updates.' },
                { icon: 'users', title: 'Edir, Ekub & Cultural Hub', sub: 'Respectful coordination for bereavement, gatherings & volunteering.' },
                { icon: 'alert-triangle', title: 'Verified Safety & Lost-Found', sub: 'Moderator-reviewed alerts and neighborhood item recovery.' },
                { icon: 'shopping-bag', title: 'Local Services & Classifieds', sub: 'Trusted peer-to-peer goods & services in ETB.' },
              ].map((f) => (
                <View key={f.title} style={styles.featureRow}>
                  <View style={styles.featureIcon}>
                    <Feather name={f.icon as any} size={18} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>{f.title}</Text>
                    <Text style={styles.featureSub}>{f.sub}</Text>
                  </View>
                </View>
              ))}
              <View style={styles.welcomeBtns}>
                <Button title="Sign In" onPress={() => { resetMessages(); setMode('login'); }} style={{ flex: 1 }} />
                <Button
                  title="Create Account"
                  variant="secondary"
                  onPress={() => { resetMessages(); setMode('register'); }}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          </View>
        ) : null}

        {mode === 'login' ? (
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>Sign In to SeferNet</Text>
            <Text style={styles.formSub}>Use your email address or Ethiopian phone number.</Text>
            {error ? <ErrorBanner message={error} /> : null}
            {successMsg ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}
            <InputField
              label="Email or Phone Number"
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="e.g., dawit@sefernet.et or +251911000004"
            />
            <InputField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              secureTextEntry
            />
            <Button title="Sign In" onPress={handleLogin} loading={loading} style={{ marginTop: 4 }} />
            <View style={styles.linkRow}>
              <TouchableOpacity onPress={() => { resetMessages(); setMode('recovery'); }}>
                <Text style={styles.linkText}>Forgot password?</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { resetMessages(); setMode('register'); }}>
                <Text style={styles.linkText}>Create new account</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity onPress={() => setMode('welcome')} style={styles.backLink}>
              <Text style={styles.backLinkText}>Back to overview</Text>
            </TouchableOpacity>
          </Card>
        ) : null}

        {mode === 'register' ? (
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>Create Resident Account</Text>
            <Text style={styles.formSub}>
              New accounts start unverified until your Kebele administrator approves neighborhood access.
            </Text>
            {error ? <ErrorBanner message={error} /> : null}
            <InputField label="Full Name *" value={fullName} onChangeText={setFullName} placeholder="e.g., Abebe Kebede" />
            <InputField
              label="Email Address (or provide Phone below)"
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              keyboardType="email-address"
            />
            <InputField
              label="Phone Number"
              value={phone}
              onChangeText={setPhone}
              placeholder="+251911..."
              keyboardType="phone-pad"
            />
            <Text style={styles.langLabel}>Preferred Language</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              <Chip label="English" active={prefLang === 'en'} onPress={() => setPrefLang('en')} />
              <Chip label="አማርኛ (Amharic)" active={prefLang === 'am'} onPress={() => setPrefLang('am')} />
            </View>
            <InputField
              label="Password * (min 8 characters)"
              value={regPassword}
              onChangeText={setRegPassword}
              placeholder="Create a strong password"
              secureTextEntry
            />
            <InputField
              label="Confirm Password *"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat password"
              secureTextEntry
            />
            <Button title="Register Account" onPress={handleRegister} loading={loading} />
            <View style={styles.linkRow}>
              <TouchableOpacity onPress={() => { resetMessages(); setMode('login'); }}>
                <Text style={styles.linkText}>Already have an account? Sign In</Text>
              </TouchableOpacity>
            </View>
          </Card>
        ) : null}

        {mode === 'recovery' ? (
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>Password Recovery</Text>
            <Text style={styles.formSub}>Request a 6-digit recovery code and set a new password.</Text>
            {error ? <ErrorBanner message={error} /> : null}
            {successMsg ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}
            <InputField
              label="Registered Email or Phone"
              value={recIdentifier}
              onChangeText={setRecIdentifier}
              placeholder="dawit@sefernet.et"
            />
            {!otpSent ? (
              <Button title="Send Recovery Code" onPress={handleRequestOtp} loading={loading} />
            ) : (
              <>
                <InputField
                  label="6-Digit Recovery Code"
                  value={otpCode}
                  onChangeText={setOtpCode}
                  placeholder="123456"
                  keyboardType="numeric"
                  maxLength={6}
                />
                <InputField
                  label="New Password"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                />
                <InputField
                  label="Confirm New Password"
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  placeholder="Repeat new password"
                  secureTextEntry
                />
                <Button title="Reset Password" onPress={handleConfirmReset} loading={loading} />
              </>
            )}
            <TouchableOpacity onPress={() => { setOtpSent(false); setMode('login'); }} style={styles.backLink}>
              <Text style={styles.backLinkText}>Back to Sign In</Text>
            </TouchableOpacity>
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { padding: 20, alignItems: 'center', paddingBottom: 48 },
  hero: { alignItems: 'center', marginTop: 18, marginBottom: 22, maxWidth: 540 },
  logoMark: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandName: { fontSize: 30, fontWeight: '800', color: COLORS.text },
  tagline: { fontSize: 14, color: COLORS.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  welcomeWrap: { width: '100%', maxWidth: 560 },
  featureCard: { padding: 22 },
  welcomeHeading: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  welcomeSub: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19, marginBottom: 18 },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14 },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  featureTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  featureSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  welcomeBtns: { flexDirection: 'row', gap: 10, marginTop: 10 },
  formCard: { width: '100%', maxWidth: 460, padding: 22 },
  formTitle: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 4 },
  formSub: { fontSize: 13, color: COLORS.textMuted, marginBottom: 16, lineHeight: 18 },
  langLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  linkRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, flexWrap: 'wrap', gap: 8 },
  linkText: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  backLink: { alignItems: 'center', marginTop: 14 },
  backLinkText: { fontSize: 13, color: COLORS.textMuted, fontWeight: '600' },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.primaryMint,
  },
  successText: { fontSize: 13, color: COLORS.success, fontWeight: '700' },
});
