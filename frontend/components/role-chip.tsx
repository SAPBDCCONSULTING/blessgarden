'use client';

import { Badge, BadgeTone } from '@/components/ui';
import type { Me } from '@/lib/types';

export function roleLabel(user: Me): string {
  if (user.isSuperAdmin) return 'Super Admin';
  if (user.isCommitteeAdmin) return user.committeeDesignation || 'Committee Admin';
  if (user.isModerator) return 'Moderator';
  return user.houseLabel ? `Resident · ${user.houseLabel}` : 'Resident';
}

export function RoleChip({ user, tone }: { user: Me; tone?: BadgeTone }) {
  const resolved: BadgeTone =
    tone ?? (user.isSuperAdmin ? 'critical' : user.isCommitteeAdmin ? 'default' : user.isModerator ? 'info' : 'muted');
  return <Badge text={roleLabel(user)} tone={resolved} />;
}
