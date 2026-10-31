import {
  Bell,
  Check,
  CircleAlert,
  Layers,
  MessageSquare,
  Plus,
  TriangleAlert,
  ArrowUp,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { ProblemError } from '@/api/problem';
import { Avatar, AvatarStack, PersonLabel } from '@/components/Avatar';
import { CopyField, CodeSnippet } from '@/components/CopyField';
import { EmptyState } from '@/components/EmptyState';
import { FilterChips, SelectFilterChip } from '@/components/FilterChips';
import { Kbd } from '@/components/Kbd';
import { Markdown } from '@/components/Markdown';
import { OneTimeSecret } from '@/components/OneTimeSecret';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, NotFoundPanel, ProblemPanel } from '@/components/ProblemPanel';
import { Countdown, RelativeTime } from '@/components/RelativeTime';
import { SeverityBadge, type Severity } from '@/components/SeverityBadge';
import { ComponentStatusPill, StatusPill } from '@/components/StatusPill';
import {
  Timeline,
  TimelineItem,
  TimelineNote,
  TimelineSub,
  TimelineText,
} from '@/components/Timeline';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog, Dialog, DialogContent, DialogTrigger, Sheet } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Checkbox, Segmented, Select, Switch } from '@/components/ui/form-controls';
import { Input, Textarea } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from '@/components/ui/menu';
import { PanelSkeleton, TableSkeleton, TimelineSkeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { setTheme, useTheme } from '@/lib/theme';

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();
const inFuture = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

const people = [
  { id: 'p', name: 'Priya Nair', avatarColor: '#7A4FD0' },
  { id: 'a', name: 'Arjun Mehta', avatarColor: '#1F7A8C' },
  { id: 'r', name: 'Rohan Kulkarni', avatarColor: '#B5532A' },
  { id: 'k', name: 'Kavya Shah', avatarColor: '#3F6E2A' },
  { id: 'm', name: 'Meera Iyer' },
];

type Row = { id: string; name: string; team: string; open: number };
const rows: Row[] = [
  { id: '1', name: 'Checkout API', team: 'Payments', open: 1 },
  { id: '2', name: 'Search API', team: 'Discovery', open: 2 },
  { id: '3', name: 'Orders DB', team: 'Platform', open: 0 },
];
const columns: Column<Row>[] = [
  { id: 'name', header: 'Name', cell: (r) => r.name, primary: true },
  { id: 'team', header: 'Team', cell: (r) => r.team },
  {
    id: 'open',
    header: 'Open',
    align: 'right',
    cell: (r) => <span className="mono">{r.open}</span>,
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 rounded-md border border-line bg-surface p-4">
      <h2 className="label-caps">{title}</h2>
      <div className="flex min-w-0 flex-wrap items-center gap-3">{children}</div>
    </section>
  );
}

const problem = new ProblemError({
  type: 'internal',
  title: "Couldn't load incidents",
  status: 500,
  detail: 'The server returned an unexpected error. Retry, or send support this request ID.',
  requestId: 'req_7f3a91c2d4',
});

export default function UiGallery() {
  const theme = useTheme();
  const [sev, setSev] = useState<Severity>('SEV1');
  const [combo, setCombo] = useState<string>('checkout');
  const [select, setSelect] = useState<string>('off');
  const [filter, setFilter] = useState<string[]>(['SEV1', 'SEV2']);
  const [filter2, setFilter2] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [tick, setTick] = useState<boolean | 'indeterminate'>('indeterminate');

  return (
    <main className="mx-auto grid max-w-[1100px] grid-cols-[minmax(0,1fr)] gap-4 p-6 max-md:p-4">
      <PageHeader
        title="UI gallery"
        description="Dev-only. Every shared component in every state. Switch the theme to check both."
        actions={
          <Segmented
            aria-label="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
          />
        }
      />

      <Section title="Buttons">
        <Button variant="primary" icon={<Check />} kbd="A">
          Acknowledge
        </Button>
        <Button kbd="R">Resolve</Button>
        <Button icon={<ArrowUp />} kbd="E">
          Escalate now
        </Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Delete service</Button>
        <Button variant="primary" loading>
          Saving
        </Button>
        <Button disabled>Disabled</Button>
        <Button size="compact" icon={<Plus />}>
          Compact
        </Button>
        <Button size="touch" variant="primary" icon={<Check />}>
          Touch 44px
        </Button>
      </Section>

      <Section title="Severity">
        {(['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const).map((s) => (
          <SeverityBadge key={s} severity={s} />
        ))}
      </Section>

      <Section title="Status">
        <StatusPill status="triggered" />
        <StatusPill status="acknowledged" />
        <StatusPill status="resolved" />
        {(
          ['operational', 'degraded', 'partial_outage', 'major_outage', 'maintenance'] as const
        ).map((s) => (
          <ComponentStatusPill key={s} status={s} />
        ))}
      </Section>

      <Section title="Time">
        <span>
          Age <RelativeTime iso={ago(312)} live />
        </span>
        <span>
          Duration <RelativeTime iso={ago(312)} live variant="duration" />
        </span>
        <span>
          Old <RelativeTime iso={ago(7800)} live />
        </span>
        <span>
          Days <RelativeTime iso={ago(273600)} live variant="duration" />
        </span>
        <span>
          Ago <RelativeTime iso={ago(600)} variant="ago" />
        </span>
        <span>
          Countdown <Countdown iso={inFuture(588)} className="text-brand-ink" />
        </span>
      </Section>

      <Section title="Avatar">
        {people.map((p) => (
          <Avatar key={p.id} user={p} />
        ))}
        <Avatar user={people[0]!} size="sm" />
        <Avatar user={people[0]!} size="lg" />
        <AvatarStack users={people} max={3} />
        <PersonLabel user={people[1]} />
        <PersonLabel user={null} />
      </Section>

      <Section title="Kbd">
        <Kbd>⌘K</Kbd>
        <Kbd>A</Kbd>
        <Kbd>?</Kbd>
      </Section>

      <Section title="Filter chips">
        <FilterChips>
          <SelectFilterChip
            multi
            label="Severity"
            value={filter}
            onChange={setFilter}
            options={['SEV1', 'SEV2', 'SEV3', 'SEV4'].map((v) => ({ value: v, label: v }))}
          />
          <SelectFilterChip
            label="Service"
            value={filter2}
            onChange={setFilter2}
            options={rows.map((r) => ({ value: r.id, label: r.name }))}
          />
        </FilterChips>
      </Section>

      <Section title="Forms">
        <div className="grid w-full max-w-[760px] gap-3 sm:grid-cols-2">
          <Field label="Name" helper="Helper text in ink-3">
            <Input placeholder="Checkout API" />
          </Field>
          <Field label="Slug" error="This slug is taken">
            <Input defaultValue="acme" />
          </Field>
          <Field label="Disabled">
            <Input disabled value="Read only" readOnly />
          </Field>
          <Field label="Description">
            <Textarea placeholder="Markdown supported" />
          </Field>
          <Field label="Service (combobox)">
            <Combobox
              value={combo}
              onChange={setCombo}
              options={[
                { value: 'checkout', label: 'Checkout API', group: 'Payments' },
                { value: 'search', label: 'Search API', group: 'Discovery' },
              ]}
            />
          </Field>
          <Field label="Ack timeout (select)">
            <Select
              value={select}
              onValueChange={setSelect}
              options={[
                { value: 'off', label: 'Off' },
                { value: '30', label: '30 minutes' },
              ]}
            />
          </Field>
        </div>
        <label className="flex items-center gap-2">
          <Checkbox checked={tick} onCheckedChange={setTick} /> Checkbox
        </label>
        <label className="flex items-center gap-2">
          <Switch defaultChecked /> Switch
        </label>
        <Segmented
          aria-label="Severity"
          value={sev}
          onChange={setSev}
          options={(['SEV1', 'SEV2', 'SEV3', 'SEV4'] as const).map((s) => ({ value: s, label: s }))}
        />
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="timeline" className="w-full">
          <TabsList>
            <TabsTrigger value="timeline">Timeline</TabsTrigger>
            <TabsTrigger value="alerts" count={3}>
              Alerts
            </TabsTrigger>
            <TabsTrigger value="deliveries" count={5}>
              Deliveries
            </TabsTrigger>
          </TabsList>
          <TabsContent value="timeline" className="pt-3 text-ink-2">
            Timeline panel
          </TabsContent>
          <TabsContent value="alerts" className="pt-3 text-ink-2">
            Alerts panel
          </TabsContent>
          <TabsContent value="deliveries" className="pt-3 text-ink-2">
            Deliveries panel
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Floating layers">
        <Dialog>
          <DialogTrigger asChild>
            <Button>Dialog</Button>
          </DialogTrigger>
          <DialogContent title="Dialog title" description="One sentence of context.">
            <Field label="Name">
              <Input />
            </Field>
          </DialogContent>
        </Dialog>
        <Button onClick={() => setSheet(true)}>Sheet</Button>
        <Sheet open={sheet} onOpenChange={setSheet} title="Alert details">
          <div className="p-4 text-ink-2">Side sheet content.</div>
        </Sheet>
        <Button variant="destructive" onClick={() => setConfirm(true)}>
          Confirm
        </Button>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="Revoke integration?"
          description="Alerts sent with this key will be rejected."
          confirmLabel="Revoke"
          destructive
          onConfirm={() => setConfirm(false)}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>Menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem>Change severity</DropdownMenuItem>
            <DropdownMenuItem disabled>Disabled</DropdownMenuItem>
            <DropdownMenuItem destructive>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Popover>
          <PopoverTrigger asChild>
            <Button>Popover</Button>
          </PopoverTrigger>
          <PopoverContent>Popover content</PopoverContent>
        </Popover>
        <Tooltip content="Tooltip content">
          <Button>Tooltip</Button>
        </Tooltip>
        <Button
          onClick={() =>
            toast.success('INC-482 acknowledged', {
              action: { label: 'Undo', onClick: () => undefined },
            })
          }
        >
          Toast
        </Button>
      </Section>

      <Section title="Timeline">
        <Timeline className="w-full px-0">
          <TimelineItem time="02:19:08" icon={<ArrowUp />} tone="warn">
            <TimelineText>
              <b>Escalated to level 2</b>: no acknowledgement after 5 min
            </TimelineText>
            <TimelineSub>Paged Arjun Mehta (Payments secondary) via push · Slack</TimelineSub>
          </TimelineItem>
          <TimelineItem time="02:16:40" icon={<MessageSquare />}>
            <TimelineText>
              <b>Priya Nair</b> added a note
            </TimelineText>
            <TimelineNote
              markdown={
                'Looking. Spike lines up with deploy `2026.10.12-3` at 02:10. **Rolling back.**'
              }
            />
          </TimelineItem>
          <TimelineItem time="02:14:30" icon={<Layers />}>
            <TimelineText>
              <b>2 more alerts grouped</b> from Prod Alertmanager
            </TimelineText>
          </TimelineItem>
          <TimelineItem time="02:14:08" icon={<Bell />} tone="ok">
            <TimelineText>
              <b>Paged Priya Nair</b> (Payments primary)
            </TimelineText>
          </TimelineItem>
          <TimelineItem time="02:14:07" icon={<TriangleAlert />} tone="red">
            <TimelineText>
              <b>Incident triggered</b> by Prod Alertmanager
            </TimelineText>
          </TimelineItem>
        </Timeline>
      </Section>

      <Section title="Data table">
        <div className="w-full">
          <DataTable
            ariaLabel="Example services"
            columns={columns}
            data={rows}
            getRowId={(r) => r.id}
            getRowHref={() => '#'}
          />
        </div>
      </Section>

      <Section title="Copy and secrets">
        <div className="grid w-full max-w-[760px] grid-cols-[minmax(0,1fr)] gap-3">
          <CopyField label="Ingest URL" value="https://api.firebell.dev/v1/ingest/ab12cd34" />
          <CodeSnippet
            code={
              'receivers:\n  - name: firebell\n    webhook_configs:\n      - url: https://api.firebell.dev/v1/ingest/ab12cd34'
            }
          />
          <OneTimeSecret onDone={() => toast('Closed')}>
            <CopyField label="Signing secret" value="whsec_6f1d29c7a0b84e13" />
          </OneTimeSecret>
        </div>
      </Section>

      <Section title="Empty, error, loading">
        <div className="grid w-full gap-3">
          <EmptyState action={<Button variant="primary">Send a test alert</Button>}>
            No open incidents. Alerts from your integrations will appear here.
          </EmptyState>
          <ProblemPanel error={problem} onRetry={() => toast('Retry')} />
          <NotFoundPanel />
          <NoPermissionPanel />
          <TableSkeleton rows={3} />
          <div className="rounded-md border border-line bg-surface">
            <TimelineSkeleton items={2} />
          </div>
          <PanelSkeleton lines={3} />
        </div>
      </Section>

      <Section title="Markdown (sanitized)">
        <Markdown>
          {
            '**Bold**, `code`, [link](https://example.com)\n\n- list item\n\n<script>alert(1)</script>'
          }
        </Markdown>
      </Section>

      <Section title="Icons">
        <CircleAlert />
        <Bell />
        <Layers />
        <Check />
      </Section>
    </main>
  );
}
