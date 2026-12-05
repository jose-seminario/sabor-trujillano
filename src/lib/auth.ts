import type { User } from '@supabase/supabase-js';
import type { AppTab, StaffUser } from '../types/database';

export const STAFF_PROFILES: Array<{
  username: 'zack' | 'medelin';
  displayName: string;
  subtitle: string;
  defaultView: AppTab;
}> = [
  {
    username: 'zack',
    displayName: 'Zack',
    subtitle: 'Pedidos, entregas y cobros',
    defaultView: 'menu',
  },
  {
    username: 'medelin',
    displayName: 'Medelin',
    subtitle: 'Cocina en vivo y preparación',
    defaultView: 'cocina',
  },
];

export function toStaffEmail(username: string): string {
  const clean = username.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  return `${clean}@zackmedelin.app`;
}

export function toStaffPassword(pin: string): string {
  const clean = pin.trim();
  return `zm-${clean}`;
}

export function extractStaffUser(user: User | null): StaffUser | null {
  if (!user) return null;
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  if (appMeta.app_role !== 'staff') return null;

  const rawUsername = typeof appMeta.username === 'string' ? appMeta.username.toLowerCase() : '';
  const username: 'zack' | 'medelin' = rawUsername === 'medelin' ? 'medelin' : 'zack';
  const displayName =
    typeof appMeta.display_name === 'string' && appMeta.display_name.trim()
      ? appMeta.display_name
      : username === 'medelin'
        ? 'Medelin'
        : 'Zack';
  const defaultView: AppTab =
    appMeta.default_view === 'cocina' ? 'cocina' : 'menu';

  return {
    id: user.id,
    username,
    displayName,
    defaultView,
  };
}
