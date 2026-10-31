import { roleAtLeast, type Role } from '@/api/types';

export const ROLES: Role[] = ['viewer', 'responder', 'admin', 'owner'];

export const ROLE_LABEL: Record<Role, string> = {
  viewer: 'Viewer',
  responder: 'Responder',
  admin: 'Admin',
  owner: 'Owner',
};

export const ROLE_DESCRIPTION: Record<Role, string> = {
  viewer: 'Can see everything, changes nothing',
  responder: 'Can act on incidents',
  admin: 'Can manage members and settings',
  owner: 'Can also delete the organization',
};

/** Roles above your own stay in the list, disabled, so the limit is visible. */
export function roleOptions(myRole: Role | undefined) {
  return ROLES.map((role) => ({
    value: role,
    label: ROLE_LABEL[role],
    disabled: !roleAtLeast(myRole, role),
  }));
}
