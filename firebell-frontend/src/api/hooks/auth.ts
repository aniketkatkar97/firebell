import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { authStore, clearSession, request, setSession } from '../client';
import { keys } from '../keys';
import {
  contactMethodSchema,
  loginResponseSchema,
  meSchema,
  notificationRulesSchema,
  recoveryCodesSchema,
  sessionSchema,
  signupResponseSchema,
  twoFactorSetupSchema,
} from '../schemas';
import type { NotificationRule } from '../types';
import { z } from 'zod';

const CHANNEL = 'firebell-auth';

/** Other tabs log out when this one does. */
export function listenForCrossTabLogout(onLogout: () => void) {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e) => {
    if (e.data === 'logout') onLogout();
  };
  return () => channel.close();
}

function broadcastLogout() {
  if (typeof BroadcastChannel === 'undefined') return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage('logout');
  channel.close();
}

export function useAuthStatus() {
  return useSyncExternalStore(authStore.subscribe, authStore.getStatus);
}

export function useMe() {
  const status = useAuthStatus();
  return useQuery({
    queryKey: keys.me,
    enabled: status === 'signedIn',
    queryFn: () => request('/v1/me', { schema: meSchema }),
  });
}

export type LoginInput = { email: string; password: string; totp?: string; recoveryCode?: string };

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginInput) =>
      request('/v1/auth/login', { method: 'POST', body, schema: loginResponseSchema }),
    onSuccess: ({ accessToken, expiresIn, user }) => {
      client.clear();
      client.setQueryData(keys.me, user);
      setSession(accessToken, expiresIn);
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request('/v1/auth/logout', { method: 'POST' }),
    onSettled: () => {
      clearSession();
      client.clear();
      broadcastLogout();
    },
  });
}

export function useSignup() {
  return useMutation({
    mutationFn: (body: { email: string; password: string; name: string }) =>
      request('/v1/auth/signup', { method: 'POST', body, schema: signupResponseSchema }),
  });
}

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (token: string) =>
      request('/v1/auth/verify-email', { method: 'POST', body: { token } }),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) =>
      request('/v1/auth/forgot-password', { method: 'POST', body: { email } }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: { token: string; password: string }) =>
      request('/v1/auth/reset-password', { method: 'POST', body }),
  });
}

export function useUpdateMe() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name?: string; timeZone?: string }) =>
      request('/v1/me', { method: 'PATCH', body, schema: meSchema }),
    onSuccess: (me) => client.setQueryData(keys.me, me),
  });
}

export function useSessions() {
  return useQuery({
    queryKey: keys.sessions,
    queryFn: () =>
      request('/v1/me/sessions', { schema: z.object({ data: z.array(sessionSchema) }) }),
    select: (r) => r.data,
  });
}

export function useRevokeSession() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/v1/me/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.sessions }),
  });
}

export function useTwoFactorSetup() {
  return useMutation({
    mutationFn: () => request('/v1/me/2fa/setup', { method: 'POST', schema: twoFactorSetupSchema }),
  });
}

export function useTwoFactorEnable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      request('/v1/me/2fa/enable', { method: 'POST', body: { code }, schema: recoveryCodesSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useTwoFactorDisable() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => request('/v1/me/2fa/disable', { method: 'POST', body: { code } }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useContactMethods() {
  return useQuery({
    queryKey: keys.contactMethods,
    queryFn: () => request('/v1/me/contact-methods', { schema: z.array(contactMethodSchema) }),
  });
}

export function useAddEmailContact() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (address: string) =>
      request('/v1/me/contact-methods', {
        method: 'POST',
        body: { type: 'email', address },
        schema: contactMethodSchema,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.contactMethods }),
  });
}

export function useDeleteContactMethod() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/v1/me/contact-methods/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.contactMethods }),
  });
}

export function useTestContactMethod() {
  return useMutation({
    mutationFn: (id: string) => request(`/v1/me/contact-methods/${id}/test`, { method: 'POST' }),
  });
}

export function useAddPushSubscription() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      endpoint: string;
      keys: { p256dh: string; auth: string };
      label: string;
    }) => request('/v1/me/push-subscriptions', { method: 'POST', body }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.contactMethods }),
  });
}

export function useNotificationRules() {
  return useQuery({
    queryKey: keys.notificationRules,
    queryFn: () => request('/v1/me/notification-rules', { schema: notificationRulesSchema }),
    select: (r) => r.rules,
  });
}

export function useUpdateNotificationRules() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (rules: NotificationRule[]) =>
      request('/v1/me/notification-rules', {
        method: 'PUT',
        body: { rules },
        schema: notificationRulesSchema,
      }),
    onSuccess: (data) => client.setQueryData(keys.notificationRules, data),
  });
}
