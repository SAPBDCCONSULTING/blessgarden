import { PrismaClient } from '@prisma/client';
import { getProfile } from './config';
import { runReference } from './loaders/reference';
import { runDemo } from './loaders/demo';
import { loadAnnouncements, loadDocuments, loadContacts } from './loaders/demo-content';
import { loadCommunityContent } from './loaders/demo-community';

export { PrismaClient };

/**
 * Seed orchestrator entry points (BRD 24). The CLI selects which of these
 * runs based on the command. All loaders are idempotent.
 */
export async function runReferenceSeed(prisma: PrismaClient): Promise<void> {
  await runReference(prisma);
}

export async function runDemoSeed(prisma: PrismaClient): Promise<void> {
  if (getProfile() !== 'demo') return;
  await runDemo(prisma);
  await loadCommunityContent(prisma);
}

export async function resetDemoSeed(prisma: PrismaClient): Promise<void> {
  // Wipe all table content and reload reference + demo (development only).
  const tables = [
    'ComplaintLink', 'ComplaintFollow', 'ComplaintAssignment', 'ComplaintComment', 'ComplaintUpdate',
    'Complaint', 'AnnouncementAcknowledgement', 'AnnouncementRead', 'AnnouncementAudience', 'AnnouncementVersion', 'Announcement',
    'PollVote', 'PollParticipation', 'PollOption', 'Poll', 'ContentReport', 'ModerationAction', 'Bookmark', 'Reaction', 'Comment', 'PostChunk', 'CommunityPost',
    'ActivityVolunteer', 'ActivityRegistration', 'ParkSlotRequest', 'ActivitySuggestion', 'Activity', 'VolunteerSlot',
    'ListingResponse', 'ListingSave', 'MarketplaceListing',
    'DocumentChunk', 'DocumentVersion', 'Document', 'FileBlob', 'FileObject',
    'Notification', 'NotificationPreference', 'PushSubscription', 'DigestRun',
    'ApprovalHistory', 'RegistrationRequest', 'InviteCode', 'ResidentListEntry',
    'HouseholdMembershipHistory', 'EmergencyContact', 'HouseholdMember', 'Household',
    'UserRestriction', 'ConsentRecord', 'ResidentProfile', 'Session', 'OtpChallenge', 'User',
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(', ')} CASCADE`);
  await runReference(prisma);
  await runDemo(prisma);
}

export async function verifySeed(prisma: PrismaClient): Promise<boolean> {
  const [roles, perms, households, cats] = await Promise.all([
    prisma.role.count(), prisma.permission.count(), prisma.household.count(), prisma.complaintCategory.count(),
  ]);
  const ok = roles >= 4 && perms >= 20 && households >= 1 && cats >= 1;
  console.log(`[seed:verify] roles=${roles} permissions=${perms} households=${households} complaintCategories=${cats} → ${ok ? 'OK' : 'MISSING'}`);
  return ok;
}

export { loadAnnouncements, loadDocuments, loadContacts };
export { loadCommunityContent };