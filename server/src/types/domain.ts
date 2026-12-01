export type AuthProvider = 'google' | 'apple' | 'local';

export type FamilyRole = 'owner' | 'member';

export type ExpiryStatus = 'ok' | 'expiring_soon' | 'expired';

export type ExpiryReason = 'package' | 'opened';

export type MedicineCategory =
  | 'pain_fever'
  | 'cold'
  | 'allergy'
  | 'digestion'
  | 'first_aid'
  | 'vitamins'
  | 'other';

export interface User {
  id: string;
  email: string;
  authProvider: AuthProvider;
  providerSubject: string;
  fullName: string | null;
  birthDate: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface Family {
  id: string;
  name: string;
  inviteCode: string;
  expiringSoonDays: number;
  createdBy: string;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  userId: string;
  role: FamilyRole;
  joinedAt: string;
  fullName: string;
  email: string;
  authProvider: AuthProvider;
}

export interface Kit {
  id: string;
  familyId: string;
  name: string;
  description: string | null;
  createdBy: string;
  createdAt: string;
}

export interface KitWithStats extends Kit {
  totalMedicines: number;
  expiringSoonCount: number;
  expiredCount: number;
}

export interface Medicine {
  id: string;
  kitId: string;
  name: string;
  category: MedicineCategory;
  expiresAt: string;
  openedAt: string | null;
  paoDays: number | null;
  quantity: string | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicineWithStatus extends Medicine {
  kitName: string;
  status: ExpiryStatus;
  daysUntilExpiry: number;
  effectiveExpiresAt: string;
  expiryReason: ExpiryReason;
  addedByName: string | null;
}

export interface NotificationItem {
  id: string;
  medicineId: string;
  medicineName: string;
  kitId: string;
  kitName: string;
  expiresAt: string;
  effectiveExpiresAt: string;
  expiryReason: ExpiryReason;
  daysUntilExpiry: number;
  status: 'expiring_soon' | 'expired';
  isRead: boolean;
}

export interface ShoppingItem {
  id: string;
  familyId: string;
  medicineId: string | null;
  targetKitId: string | null;
  targetKitName: string | null;
  name: string;
  category: MedicineCategory;
  quantity: string | null;
  note: string | null;
  isBought: boolean;
  createdBy: string;
  addedByName: string | null;
  createdAt: string;
}
