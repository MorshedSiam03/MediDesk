import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { AnimatePresence, m as motion, useReducedMotion } from 'framer-motion';
import {
  Ban,
  CalendarDays,
  ClipboardList,
  Coins,
  FileText,
  LayoutGrid,
  List,
  Mail,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  ShieldCheck,
  Link2,
  FilePenLine,
  Trash2,
  UserRound,
  Users as UsersIcon,
} from 'lucide-react';
import api, { errMsg } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/roles';
import { fmtDate } from '../../lib/format';
import { PageHeader, AnimatedModal, Field } from '../../components/admin/ui';
import { ListSkeleton, LoadError } from '../../components/Skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Separator } from '@/components/ui/separator';

const blank = { name: '', email: '', role: 'staff', password: '', active: true, modules: null }; // modules null: all (filled in when the modal opens)

/* ---------------- Small pieces ---------------- */

// Role colours: Admin purple, Staff cyan, Blocked (account off) red
const ROLE_TONE = {
  admin: 'border-violet-500/25 bg-violet-500/12 text-violet-700 dark:text-violet-300',
  staff: 'border-cyan-500/25 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
  blocked: 'border-red-500/25 bg-red-500/12 text-red-700 dark:text-red-300',
};
const AVATAR_TONE = {
  admin: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  staff: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
};

const initials = (n = '') =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

function RoleBadges({ u }) {
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <Badge variant="outline" className={ROLE_TONE[u.role] || ROLE_TONE.staff}>
        {u.role === 'admin' ? <ShieldCheck /> : <UserRound />}
        {u.role === 'admin' ? ROLE_LABEL.admin : ROLE_LABEL.staff}
      </Badge>
      {!u.active && (
        <Badge variant="outline" className={ROLE_TONE.blocked}>
          <Ban /> Blocked
        </Badge>
      )}
    </span>
  );
}

function UserAvatar({ u, className = '' }) {
  return (
    <Avatar className={`rounded-xl ${className}`}>
      {u.avatar && <AvatarImage src={u.avatar} alt="" className="object-cover" />}
      <AvatarFallback className={`rounded-xl font-semibold ${AVATAR_TONE[u.role] || AVATAR_TONE.staff}`}>{initials(u.name)}</AvatarFallback>
    </Avatar>
  );
}

// This month's work: MiGRAMS forms, Malaysia reports, Wafid bookings (pay links)
const MONTH_ITEMS = [
  ['forms', 'Forms', ClipboardList, 'MiGRAMS forms made this month'],
  ['reports', 'Reports', FileText, 'Malaysia medical reports made this month'],
  ['bookings', 'Pay links', Link2, 'Wafid pay links made this month'],
  ['fills', 'Fills', FilePenLine, '“Fill on Wafid” used this month'],
];

function MonthTiles({ month }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {MONTH_ITEMS.map(([k, label, Icon, hint]) => (
        <div key={k} className="min-w-0 rounded-xl bg-muted/70 px-2.5 py-2" title={hint}>
          <p className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Icon className="size-3.5 shrink-0" /> <span className="truncate">{label}</span>
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums leading-tight">{month?.[k] ?? 0}</p>
        </div>
      ))}
    </div>
  );
}

function MonthInline({ month }) {
  return (
    <span className="inline-flex items-center gap-3 tabular-nums">
      {MONTH_ITEMS.map(([k, , Icon, hint]) => (
        <span key={k} className="inline-flex items-center gap-1" title={hint}>
          <Icon className="size-3.5 text-muted-foreground" />
          <b className={month?.[k] ? '' : 'font-normal text-muted-foreground'}>{month?.[k] ?? 0}</b>
        </span>
      ))}
    </span>
  );
}

function CreditsText({ u }) {
  if (u.role === 'admin') return <span className="text-muted-foreground">Not needed</span>;
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${u.credits > 0 ? 'text-success' : 'text-warning'}`}>
      <Coins className="size-3.5" /> {u.credits}
    </span>
  );
}

/** Account on/off switch (daisyUI toggle; a spinner while it changes) */
function ActiveSwitch({ u, busy, onChange }) {
  if (busy) return <span className="loading loading-spinner loading-sm" />;
  return (
    <input
      type="checkbox"
      className="toggle toggle-success toggle-sm"
      checked={u.active}
      onChange={(e) => onChange(u, e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      aria-label={`${u.name} account active`}
    />
  );
}

const FILTERS = [
  ['all', 'All', () => true],
  ['admin', 'Admin', (u) => u.role === 'admin'],
  ['staff', 'Elite Members', (u) => u.role !== 'admin'],
  ['blocked', 'Blocked', (u) => !u.active],
];

/* ---------------- Page ---------------- */

export default function Users() {
  const { user: me } = useAuth();
  const reduce = useReducedMotion();
  const [users, setUsers] = useState(null);
  const [modules, setModules] = useState([]); // [{ key, label }]: the parts a user can be given
  const [monthFrom, setMonthFrom] = useState(null); // when "this month" started (from the server)
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null); // { mode: 'add' | 'edit', id, form }
  const [credit, setCredit] = useState(null); // { user, mode: 'add' | 'remove', amount } — the "Credits" window
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(null); // id of the user being turned on/off
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState(() => localStorage.getItem('medidesk_users_view') || 'grid'); // grid | table
  const [detailId, setDetailId] = useState(null); // the user shown in the side drawer
  useEffect(() => {
    try {
      localStorage.setItem('medidesk_users_view', view);
    } catch {
      /* ignore */
    }
  }, [view]);

  const load = () => {
    setError(null);
    api
      .get('/users')
      .then((r) => {
        setUsers(r.data.users);
        setModules(r.data.modules || []);
        setMonthFrom(r.data.monthFrom || null);
      })
      .catch(setError);
  };
  useEffect(load, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const f = modal.form;
      if (modal.mode === 'add') await api.post('/users', f);
      else await api.put(`/users/${modal.id}`, { name: f.name, role: f.role, active: f.active, modules: f.modules, ...(f.password && { password: f.password }) });
      toast.success('Saved');
      setModal(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  /** Turn an account on/off straight from its card (off = cannot sign in; logged out at once) */
  const setActive = async (u, active) => {
    if (!active && !confirm(`Deactivate ${u.name}? They will be signed out and cannot sign in until you turn the account on again.`)) return;
    setSwitching(u._id);
    try {
      await api.put(`/users/${u._id}`, { active });
      toast.success(`${u.name}: ${active ? 'account active' : 'account deactivated'}`);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSwitching(null);
    }
  };

  const creditAmount = (c) => Number(c.amount);
  const creditOk = (c) => Number.isInteger(creditAmount(c)) && creditAmount(c) > 0 && (c.mode === 'add' || creditAmount(c) <= c.user.credits);

  const giveCredits = async (e) => {
    e.preventDefault();
    const n = creditAmount(credit);
    if (!Number.isInteger(n) || n <= 0) return toast.error('Enter a whole number of coins');
    if (credit.mode === 'remove' && n > credit.user.credits) return toast.error(`${credit.user.name} has only ${credit.user.credits}`);
    const amount = credit.mode === 'add' ? n : -n;
    setBusy(true);
    try {
      const { data } = await api.post(`/users/${credit.user._id}/credits`, { amount });
      toast.success(`${data.user.name} now has ${data.user.credits} coin${data.user.credits === 1 ? '' : 's'}`);
      setCredit(null);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (u) => {
    if (!confirm(`Delete ${u.name}'s account?`)) return;
    try {
      await api.delete(`/users/${u._id}`);
      toast.success('Deleted');
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const isMe = (u) => String(u._id) === String(me?.id);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([k, , test]) => [k, (users || []).filter(test).length])), [users]);
  const shown = useMemo(() => (users || []).filter(FILTERS.find(([k]) => k === filter)[2]), [users, filter]);
  const detail = users?.find((u) => u._id === detailId) || null;
  const monthName = (monthFrom ? new Date(monthFrom) : new Date()).toLocaleString('en-GB', { month: 'long', timeZone: 'Asia/Dhaka' });
  const totals = useMemo(
    () =>
      (users || []).reduce(
        (t, u) => ({ forms: t.forms + (u.month?.forms || 0), reports: t.reports + (u.month?.reports || 0), bookings: t.bookings + (u.month?.bookings || 0), fills: t.fills + (u.month?.fills || 0) }),
        { forms: 0, reports: 0, bookings: 0, fills: 0 }
      ),
    [users]
  );

  if (error) return <LoadError error={error} onRetry={load} />;
  const f = modal?.form;
  const setF = (k) => (e) => setModal({ ...modal, form: { ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value } });

  // The drawer closes before a window opens over the page (two things holding focus at once do not mix)
  const openEdit = (u) => {
    setDetailId(null);
    setModal({ mode: 'edit', id: u._id, form: { ...blank, ...u, password: '' } });
  };
  const openCredits = (u) => {
    setDetailId(null);
    setCredit({ user: u, mode: 'add', amount: '' });
  };
  const askRemove = (u) => {
    setDetailId(null);
    remove(u);
  };

  const actions = (u) => (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.name}`} onClick={(e) => e.stopPropagation()}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onSelect={() => setDetailId(u._id)}>
          <UserRound /> Details
        </DropdownMenuItem>
        {u.role !== 'admin' && (
          <DropdownMenuItem onSelect={() => openCredits(u)}>
            <Coins /> Coins
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => openEdit(u)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        {!isMe(u) && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => askRemove(u)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const item = (i) => ({
    layout: reduce ? false : 'position',
    initial: reduce ? false : { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0, transition: { duration: 0.2, delay: reduce ? 0 : Math.min(i, 12) * 0.03 } },
    exit: reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.97, transition: { duration: 0.12 } },
  });

  return (
    <div>
      <PageHeader title="Users" sub="Who can sign in to MediDesk, and what each made this month">
        <Button onClick={() => setModal({ mode: 'add', form: { ...blank, modules: modules.map((m) => m.key) } })}>
          <Plus /> Add user
        </Button>
      </PageHeader>

      {/* This month, everyone together */}
      {users && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            [UsersIcon, 'Users', `${users.filter((u) => u.active).length} active of ${users.length}`, users.length],
            [ClipboardList, 'Forms', `MiGRAMS · ${monthName}`, totals.forms],
            [FileText, 'Reports', `Malaysia · ${monthName}`, totals.reports],
            [Link2, 'Pay links', `Wafid · ${monthName}`, totals.bookings],
            [FilePenLine, 'Fills', `Fill on Wafid · ${monthName}`, totals.fills],
          ].map(([Icon, label, sub, n]) => (
            <Card key={label} className="gap-0 rounded-2xl px-4 py-3 shadow-none">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Icon className="size-4 text-primary" /> {label}
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{n}</p>
              <p className="truncate text-xs text-muted-foreground">{sub}</p>
            </Card>
          ))}
        </div>
      )}

      {/* Filter chips, and grid / table */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Show">
          {FILTERS.map(([k, label]) => {
            const on = filter === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setFilter(k)}
                className={`relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors ${
                  on ? 'border-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="users-filter-pill"
                    className="absolute inset-0 rounded-full bg-primary"
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <span className="relative">{label}</span>
                <span className={`relative rounded-full px-1.5 text-xs tabular-nums ${on ? 'bg-white/20' : 'bg-muted text-muted-foreground'}`}>{users ? counts[k] : '–'}</span>
              </button>
            );
          })}
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && setView(v)} aria-label="View">
          <ToggleGroupItem value="grid" aria-label="Grid view" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            <LayoutGrid /> <span className="hidden sm:inline">Grid</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="table" aria-label="Table view" className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
            <List /> <span className="hidden sm:inline">Table</span>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {!users ? (
        <ListSkeleton rows={3} />
      ) : !shown.length ? (
        <Card className="items-center gap-2 rounded-2xl py-12 text-center shadow-none">
          <UsersIcon className="size-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">No {filter === 'blocked' ? 'blocked' : FILTERS.find(([k]) => k === filter)[1].toLowerCase()} users</p>
        </Card>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence mode="popLayout" initial={false}>
            {shown.map((u, i) => (
              <motion.div key={u._id} {...item(i)}>
                <Card
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailId(u._id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setDetailId(u._id))}
                  className={`lift h-full cursor-pointer gap-4 rounded-2xl p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${u.active ? '' : 'opacity-70'}`}
                >
                  <div className="flex items-start gap-3">
                    <UserAvatar u={u} className="size-11" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {u.name} {isMe(u) && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                    </div>
                    {actions(u)}
                  </div>
                  <RoleBadges u={u} />
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{monthName}</p>
                    <MonthTiles month={u.month} />
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3 text-sm">
                    <span className="text-muted-foreground">
                      Coins <CreditsText u={u} />
                    </span>
                    {!isMe(u) && (
                      <label className="flex items-center gap-2 text-xs text-muted-foreground" onClick={(e) => e.stopPropagation()}>
                        {u.active ? 'Active' : 'Blocked'}
                        <ActiveSwitch u={u} busy={switching === u._id} onChange={setActive} />
                      </label>
                    )}
                  </div>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <Card className="gap-0 overflow-hidden rounded-2xl py-0 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="pl-4">User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>
                  {monthName} <span className="font-normal text-muted-foreground">(forms · reports · pay links · fills)</span>
                </TableHead>
                <TableHead>Coins</TableHead>
                <TableHead>Account</TableHead>
                <TableHead className="w-12 pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              <AnimatePresence mode="popLayout" initial={false}>
                {shown.map((u, i) => (
                  <motion.tr
                    key={u._id}
                    {...item(i)}
                    data-slot="table-row"
                    onClick={() => setDetailId(u._id)}
                    className={`cursor-pointer border-b transition-colors hover:bg-muted/50 ${u.active ? '' : 'opacity-70'}`}
                  >
                    <TableCell className="pl-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar u={u} className="size-9" />
                        <div className="min-w-0">
                          <p className="max-w-[14rem] truncate font-medium">
                            {u.name} {isMe(u) && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                          </p>
                          <p className="max-w-[14rem] truncate text-xs text-muted-foreground">{u.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <RoleBadges u={u} />
                    </TableCell>
                    <TableCell>
                      <MonthInline month={u.month} />
                    </TableCell>
                    <TableCell>
                      <CreditsText u={u} />
                    </TableCell>
                    <TableCell>{isMe(u) ? <span className="text-xs text-muted-foreground">You</span> : <ActiveSwitch u={u} busy={switching === u._id} onChange={setActive} />}</TableCell>
                    <TableCell className="pr-4 text-right">{actions(u)}</TableCell>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </TableBody>
          </Table>
        </Card>
      )}

      {/* A user's details, in a drawer from the right */}
      <Sheet open={Boolean(detail)} onOpenChange={(o) => !o && setDetailId(null)}>
        <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
          {detail && (
            <>
              <SheetHeader className="gap-3 border-b p-5">
                <div className="flex items-center gap-3 pr-6">
                  <UserAvatar u={detail} className="size-14 text-lg" />
                  <div className="min-w-0">
                    <SheetTitle className="truncate font-display text-lg">
                      {detail.name} {isMe(detail) && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                    </SheetTitle>
                    <SheetDescription className="flex items-center gap-1.5 truncate">
                      <Mail className="size-3.5 shrink-0" /> {detail.email}
                    </SheetDescription>
                  </div>
                </div>
                <RoleBadges u={detail} />
              </SheetHeader>

              <div className="grid gap-5 p-5">
                <section>
                  <h4 className="mb-2 text-sm font-semibold">This month · {monthName}</h4>
                  <MonthTiles month={detail.month} />
                </section>

                <section className="grid gap-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Coins className="size-4" /> Coins
                    </span>
                    <span className="flex items-center gap-2">
                      <CreditsText u={detail} />
                      {detail.role !== 'admin' && (
                        <Button variant="outline" size="xs" onClick={() => openCredits(detail)}>
                          Change
                        </Button>
                      )}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CalendarDays className="size-4" /> Joined
                    </span>
                    <span>{detail.createdAt ? fmtDate(detail.createdAt) : '—'}</span>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Ban className="size-4" /> Account
                    </span>
                    {isMe(detail) ? (
                      <span className="text-muted-foreground">Your own account</span>
                    ) : (
                      <label className="flex items-center gap-2">
                        <span className={detail.active ? 'text-success' : 'text-error'}>{detail.active ? 'Active — can sign in' : 'Blocked — cannot sign in'}</span>
                        <ActiveSwitch u={detail} busy={switching === detail._id} onChange={setActive} />
                      </label>
                    )}
                  </div>
                </section>

                <section>
                  <h4 className="mb-2 text-sm font-semibold">Can use</h4>
                  {detail.role === 'admin' ? (
                    <p className="rounded-xl bg-muted/70 px-3 py-2 text-sm text-muted-foreground">An admin can use every part of MediDesk.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {modules.map((m) => {
                        const on = detail.modules?.includes(m.key);
                        return (
                          <Badge key={m.key} variant="outline" className={on ? ROLE_TONE.staff : 'text-muted-foreground line-through'}>
                            {m.label}
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              <SheetFooter className="mt-auto flex-row justify-end gap-2 border-t p-4">
                {!isMe(detail) && (
                  <Button variant="ghost" className="mr-auto text-error hover:text-error" onClick={() => askRemove(detail)}>
                    <Trash2 /> Delete
                  </Button>
                )}
                <Button onClick={() => openEdit(detail)}>
                  <Pencil /> Edit user
                </Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <AnimatedModal open={Boolean(credit)} onClose={() => setCredit(null)} title={credit ? `Coins — ${credit.user.name}` : 'Coins'}>
        {credit && (
          <form onSubmit={giveCredits} className="grid gap-4">
            <p className="text-sm text-base-content/70">
              Now: <b>{credit.user.credits}</b> coin{credit.user.credits === 1 ? '' : 's'}. Each new MiGRAMS form or medical report uses 1 coin; editing a saved one is free.
            </p>
            <div className="join w-full">
              {[
                ['add', 'Add coins', Plus],
                ['remove', 'Remove coins', Minus],
              ].map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  className={`btn join-item flex-1 ${credit.mode === mode ? (mode === 'add' ? 'btn-success' : 'btn-error') : 'btn-soft'}`}
                  onClick={() => setCredit({ ...credit, mode, amount: '' })}
                >
                  <Icon /> {label}
                </button>
              ))}
            </div>
            <Field label={credit.mode === 'add' ? 'How many coins to add' : 'How many coins to remove'}>
              <input
                className="input w-full"
                type="number"
                min="1"
                max={credit.mode === 'remove' ? credit.user.credits : undefined}
                step="1"
                autoFocus
                required
                value={credit.amount}
                onChange={(e) => setCredit({ ...credit, amount: e.target.value })}
                placeholder="e.g. 50"
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {(credit.mode === 'add' ? [1, 10, 50, 100, 500] : [1, 10, 50].filter((n) => n <= credit.user.credits)).map((n) => (
                <button key={n} type="button" className="btn btn-soft btn-sm" onClick={() => setCredit({ ...credit, amount: String(n) })}>
                  {credit.mode === 'add' ? '+' : '−'}
                  {n}
                </button>
              ))}
              {credit.mode === 'remove' && credit.user.credits > 0 && (
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setCredit({ ...credit, amount: String(credit.user.credits) })}>
                  Remove all ({credit.user.credits})
                </button>
              )}
            </div>
            {credit.mode === 'remove' && !credit.user.credits ? (
              <p className="text-sm text-warning">{credit.user.name} has no coins to remove.</p>
            ) : (
              creditOk(credit) && (
                <p className="text-sm">
                  New balance: <b>{credit.user.credits + (credit.mode === 'add' ? 1 : -1) * creditAmount(credit)}</b>
                </p>
              )
            )}
            {credit.mode === 'remove' && creditAmount(credit) > credit.user.credits && <p className="text-sm text-error">Only {credit.user.credits} to remove.</p>}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setCredit(null)}>
                Cancel
              </button>
              <button className={`btn ${credit.mode === 'add' ? 'btn-primary' : 'btn-error'}`} disabled={busy || !creditOk(credit)}>
                {busy && <span className="loading loading-spinner loading-sm" />} {credit.mode === 'add' ? 'Add' : 'Remove'}
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      <AnimatedModal open={Boolean(modal)} onClose={() => setModal(null)} title={modal?.mode === 'add' ? 'Add user' : 'Edit user'}>
        {f && (
          <form onSubmit={save} className="grid gap-4">
            <Field label="Name">
              <input className="input w-full" required value={f.name} onChange={setF('name')} />
            </Field>
            <Field label="Email">
              <input className="input w-full" type="email" required disabled={modal.mode === 'edit'} value={f.email} onChange={setF('email')} />
            </Field>
            <Field label="Role">
              <select className="select w-full" value={f.role} onChange={setF('role')}>
                <option value="staff">Elite Member — books on Wafid, makes forms and reports, sees only their own (1 coin for each new one)</option>
                <option value="admin">Admin — everything: all forms and reports, users, deleting, activity log</option>
              </select>
            </Field>
            {f.role === 'admin' ? (
              <p className="rounded-2xl bg-base-200/60 px-3 py-2 text-sm text-base-content/65">An admin can use every part of MediDesk.</p>
            ) : (
              <div className="grid gap-2">
                <span className="text-sm font-medium text-base-content/75">Can use</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {modules.map((m) => {
                    const on = f.modules?.includes(m.key);
                    return (
                      <label key={m.key} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm transition-colors ${on ? 'border-primary/40 bg-primary/5' : 'border-base-300'}`}>
                        <input
                          type="checkbox"
                          className="checkbox checkbox-primary checkbox-sm"
                          checked={Boolean(on)}
                          onChange={(e) =>
                            setModal({ ...modal, form: { ...f, modules: e.target.checked ? [...(f.modules || []), m.key] : (f.modules || []).filter((k) => k !== m.key) } })
                          }
                        />
                        <span className="font-medium">{m.label}</span>
                      </label>
                    );
                  })}
                </div>
                {!f.modules?.length && <p className="text-xs text-warning">Nothing ticked: this user can sign in but cannot use any part.</p>}
              </div>
            )}
            <Field label={modal.mode === 'add' ? 'Password' : 'New password (leave empty to keep it)'}>
              <input className="input w-full" type="text" required={modal.mode === 'add'} minLength={8} value={f.password} onChange={setF('password')} placeholder="At least 8 characters" />
            </Field>
            {modal.mode === 'edit' && (
              <label className="flex cursor-pointer items-center gap-3">
                <input type="checkbox" className="toggle toggle-primary" checked={f.active} onChange={setF('active')} />
                <span className="text-sm">Account on (when off, this user cannot sign in)</span>
              </label>
            )}
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={busy}>
                {busy && <span className="loading loading-spinner loading-sm" />} Save
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>
    </div>
  );
}
