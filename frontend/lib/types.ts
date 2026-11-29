export type Role = 'resident' | 'moderator' | 'committee_admin' | 'super_admin';

export interface Me {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  language: 'EN' | 'HI';
  uiLargeText: boolean;
  roles: Role[];
  roleNames: string[];
  isSuperAdmin: boolean;
  isCommitteeAdmin: boolean;
  isModerator: boolean;
  committeeDesignation: string | null;
  houseLabel: string | null;
  isPrimaryContact: boolean;
  permissions: string[];
  household?: { houseNumber: string; floor: string | null; hasEmergencyContact: boolean } | null;
}

export interface Category {
  id: string;
  key: string;
  nameEn: string;
  nameHi: string;
  sortOrder?: number;
  defaultResolutionHours?: number;
  active?: boolean;
}

export type Wrapped<T> = { items: T[]; unread?: number; nextCursor?: string } | T[];

/** Helper: handle both `{ items }` wrappers and plain arrays from the API. */
export function toItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object' && 'items' in (data as object)) {
    return (data as { items: T[] }).items;
  }
  return [];
}