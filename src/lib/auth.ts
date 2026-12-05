import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { AppTab, StaffUser } from '../types/database';

export const STAFF_PROFILES: Array<{
  username: 'zack' | 'medelin';
  displayName: string;
  defaultView: AppTab;
}> = [
  {
    username: 'zack',
    displayName: 'Zack',
    defaultView: 'menu',
  },
  {
    username: 'medelin',
    displayName: 'Medelin',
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

export async function updateStaffPin(newPin: string): Promise<{ error: string | null }> {
  const clean = newPin.trim();
  if (!/^\d{4}$/.test(clean)) {
    return { error: 'La clave debe tener exactamente 4 números.' };
  }
  if (!supabase) {
    return { error: 'Supabase no está configurado.' };
  }
  const { error } = await supabase.auth.updateUser({
    password: toStaffPassword(clean),
  });
  if (error) {
    return { error: error.message };
  }
  return { error: null };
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
