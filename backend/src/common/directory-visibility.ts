import { ResidentProfile, User } from '@prisma/client';
import { UserContext } from './user-context';

/**
 * Per-field visibility resolution for the resident directory (BRD 11.1).
 * Every profile field has its own setting: Everyone (approved residents),
 * Admins only, or Hidden. Mobile numbers are hidden by default.
 * Moderators are treated as residents here — they receive no extra contact
 * visibility (BRD 3.4).
 */
type ProfileLike = ResidentProfile | null;
type HouseholdLike = { houseNumber: string; floor: string | null } | undefined;

function isAdmin(user: UserContext): boolean {
  return user.isCommitteeAdmin || user.isSuperAdmin;
}

export const audienceChecker = {
  house(membership: HouseholdLike, profile: ProfileLike, user: UserContext): string | null {
    if (!membership) return null;
    if (profile?.houseVisibility === 'HIDDEN' && !isAdmin(user) && profile.userId !== user.id) return null;
    if (profile?.houseVisibility === 'ADMINS_ONLY' && !isAdmin(user) && profile.userId !== user.id) return null;
    return membership.floor ? `${membership.houseNumber} · ${membership.floor}` : membership.houseNumber;
  },

  contact(resident: User, profile: ProfileLike, user: UserContext): string | null {
    if (resident.id === user.id || isAdmin(user)) return resident.phone;
    const visibility = profile?.phoneVisibility ?? 'HIDDEN';
    return visibility === 'EVERYONE' ? resident.phone : null;
  },

  email(resident: User, profile: ProfileLike, user: UserContext): string | null {
    if (!resident.email) return null;
    if (resident.id === user.id || isAdmin(user)) return resident.email;
    return profile?.emailVisibility === 'EVERYONE' ? resident.email : null;
  },

  photo(profile: ProfileLike, user: UserContext): string | null {
    if (!profile?.photoFileId) return null;
    if (profile.userId === user.id || isAdmin(user) || profile.photoVisibility === 'EVERYONE') return profile.photoFileId;
    return null;
  },

  intro(profile: ProfileLike, user: UserContext): string | null {
    if (!profile?.intro) return null;
    if (profile.userId === user.id || isAdmin(user) || profile.introVisibility === 'EVERYONE') return profile.intro;
    return null;
  },

  designation(resident: User, profile: ProfileLike, user: UserContext): string | null {
    if (!profile?.designation) return null;
    if (profile.userId === user.id || isAdmin(user) || profile.designationVisibility === 'EVERYONE') return profile.designation;
    return null;
  },
};