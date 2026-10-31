import { type ComponentType } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';

import { NotFoundScreen, RouteError } from './ErrorBoundary';
import { OrgGuard, RedirectIfSignedIn, RequireAuth, RootRedirect } from './guards';

function page(load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, 'lazy'> {
  return { lazy: async () => ({ Component: (await load()).default }) };
}

const orgRoutes: RouteObject[] = [
  { index: true, element: <Navigate to="incidents" replace /> },
  { path: 'incidents', ...page(() => import('@/features/incidents/IncidentListPage')) },
  { path: 'incidents/:id', ...page(() => import('@/features/incidents/IncidentDetailPage')) },
  { path: 'oncall', ...page(() => import('@/features/oncall/OnCallPage')) },
  { path: 'services', ...page(() => import('@/features/services/ServiceListPage')) },
  { path: 'services/:id', ...page(() => import('@/features/services/ServiceDetailPage')) },
  { path: 'escalation-policies', ...page(() => import('@/features/escalation/PolicyListPage')) },
  {
    path: 'escalation-policies/:id',
    ...page(() => import('@/features/escalation/PolicyEditorPage')),
  },
  { path: 'schedules', ...page(() => import('@/features/schedules/ScheduleListPage')) },
  { path: 'schedules/:id', ...page(() => import('@/features/schedules/ScheduleDetailPage')) },
  { path: 'postmortems', ...page(() => import('@/features/postmortems/PostmortemListPage')) },
  { path: 'postmortems/:id', ...page(() => import('@/features/postmortems/PostmortemEditorPage')) },
  { path: 'analytics', ...page(() => import('@/features/analytics/AnalyticsPage')) },
  { path: 'status-pages', ...page(() => import('@/features/status-pages/StatusPageListPage')) },
  {
    path: 'status-pages/:id',
    ...page(() => import('@/features/status-pages/StatusPageEditorPage')),
  },
  { path: 'members', ...page(() => import('@/features/members/MembersPage')) },
  { path: 'teams', ...page(() => import('@/features/members/MembersPage')) },
  { path: 'webhooks', ...page(() => import('@/features/webhooks/WebhookListPage')) },
  { path: 'webhooks/:id', ...page(() => import('@/features/webhooks/WebhookDetailPage')) },
  { path: 'audit-log', ...page(() => import('@/features/audit/AuditLogPage')) },
  { path: 'settings', ...page(() => import('@/features/settings/OrgSettingsPage')) },
];

const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    HydrateFallback: () => null,
    children: [
      // Public
      {
        element: <RedirectIfSignedIn />,
        children: [
          { path: 'login', ...page(() => import('@/features/auth/LoginPage')) },
          { path: 'signup', ...page(() => import('@/features/auth/SignupPage')) },
        ],
      },
      { path: 'verify-email', ...page(() => import('@/features/auth/VerifyEmailPage')) },
      { path: 'forgot-password', ...page(() => import('@/features/auth/ForgotPasswordPage')) },
      { path: 'reset-password', ...page(() => import('@/features/auth/ResetPasswordPage')) },
      { path: 'invite/:token', ...page(() => import('@/features/auth/InvitePage')) },
      { path: 'status/:slug', ...page(() => import('@/features/public-status/PublicStatusPage')) },
      {
        path: 'status/:slug/confirm',
        ...page(() => import('@/features/public-status/SubscriptionConfirmPage')),
      },
      {
        path: 'status/:slug/unsubscribe',
        ...page(() => import('@/features/public-status/SubscriptionUnsubscribePage')),
      },
      { path: '404', element: <NotFoundScreen /> },
      // Signed in
      {
        element: <RequireAuth />,
        children: [
          { index: true, element: <RootRedirect /> },
          { path: 'orgs/new', ...page(() => import('@/features/auth/NewOrgPage')) },
          {
            ...page(() => import('./AppShell/AppShell').then((m) => ({ default: m.AppShell }))),
            children: [
              { path: 'me', ...page(() => import('@/features/profile/ProfilePage')) },
              { path: 'orgs/:orgId', element: <OrgGuard />, children: orgRoutes },
            ],
          },
        ],
      },
      ...(import.meta.env.DEV
        ? [{ path: '_dev/ui', ...page(() => import('@/features/dev/UiGallery')) }]
        : []),
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];

export const router = createBrowserRouter(routes);
