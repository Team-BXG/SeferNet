export const COLORS = {
  primary: '#007A5E',
  primaryDark: '#00614A',
  primaryLight: '#ECFDF5',
  primaryMint: '#D1FAE5',
  primaryAccentText: '#86EFAC',

  bg: '#FAFAFA',
  surface: '#FFFFFF',
  surfaceMuted: '#F9FAFB',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',

  text: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textLight: '#9CA3AF',

  info: '#1D4ED8',
  infoBg: '#EFF6FF',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  success: '#047857',
  successBg: '#ECFDF5',
  purple: '#6D28D9',
  purpleBg: '#F5F3FF',
};

export const RADII = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 999,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
};

export const STATUS_TONES: Record<string, { bg: string; fg: string; label: string }> = {
  ACTIVE: { bg: COLORS.successBg, fg: COLORS.success, label: 'Active' },
  AVAILABLE: { bg: COLORS.successBg, fg: COLORS.success, label: 'Available' },
  APPROVED: { bg: COLORS.successBg, fg: COLORS.success, label: 'Approved' },
  VERIFIED: { bg: COLORS.successBg, fg: COLORS.success, label: 'Verified' },
  RESOLVED: { bg: COLORS.infoBg, fg: COLORS.info, label: 'Resolved' },
  SCHEDULED: { bg: COLORS.infoBg, fg: COLORS.info, label: 'Scheduled' },
  UNVERIFIED: { bg: COLORS.warningBg, fg: COLORS.warning, label: 'Unverified' },
  PENDING: { bg: COLORS.warningBg, fg: COLORS.warning, label: 'Pending' },
  RESERVED: { bg: COLORS.warningBg, fg: COLORS.warning, label: 'Reserved' },
  CLAIMED: { bg: COLORS.warningBg, fg: COLORS.warning, label: 'Claimed' },
  UPDATED: { bg: COLORS.infoBg, fg: COLORS.info, label: 'Updated' },
  OPEN: { bg: COLORS.successBg, fg: COLORS.success, label: 'Open' },
  SOLD: { bg: '#F3F4F6', fg: '#4B5563', label: 'Sold' },
  CLOSED: { bg: '#F3F4F6', fg: '#4B5563', label: 'Closed' },
  EXPIRED: { bg: '#F3F4F6', fg: '#6B7280', label: 'Expired' },
  CANCELED: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Canceled' },
  DISMISSED: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Dismissed' },
  REJECTED: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Rejected' },
  SUSPENDED: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Suspended' },
  REMOVED: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Removed' },
  HIGH: { bg: COLORS.warningBg, fg: COLORS.warning, label: 'High' },
  CRITICAL: { bg: COLORS.dangerBg, fg: COLORS.danger, label: 'Critical' },
  MEDIUM: { bg: COLORS.infoBg, fg: COLORS.info, label: 'Medium' },
  LOW: { bg: '#F3F4F6', fg: '#4B5563', label: 'Low' },
};
