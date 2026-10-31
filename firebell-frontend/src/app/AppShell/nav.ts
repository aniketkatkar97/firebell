import {
  CalendarDays,
  ChartColumn,
  FileText,
  Globe,
  List,
  Server,
  Settings,
  Smartphone,
  TriangleAlert,
  Users,
  Waypoints,
  Webhook,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: 'incidents' | 'postmortems';
  minRole?: 'admin';
};

export const MAIN_NAV: NavItem[] = [
  { label: 'Incidents', path: 'incidents', icon: TriangleAlert, badge: 'incidents' },
  { label: 'On call now', path: 'oncall', icon: Smartphone },
  { label: 'Services', path: 'services', icon: Server },
  { label: 'Escalation policies', path: 'escalation-policies', icon: Waypoints },
  { label: 'Schedules', path: 'schedules', icon: CalendarDays },
  { label: 'Postmortems', path: 'postmortems', icon: FileText, badge: 'postmortems' },
  { label: 'Analytics', path: 'analytics', icon: ChartColumn },
  { label: 'Status pages', path: 'status-pages', icon: Globe },
];

export const ORG_NAV: NavItem[] = [
  { label: 'Teams & members', path: 'members', icon: Users },
  { label: 'Webhooks', path: 'webhooks', icon: Webhook },
  { label: 'Audit log', path: 'audit-log', icon: List, minRole: 'admin' },
  { label: 'Settings', path: 'settings', icon: Settings },
];
