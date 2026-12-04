import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import { Download, FileJson2, FileSpreadsheet, Goal, Plus, Search, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { database } from '../database/database';
import { WebsiteIdentity } from '../components/website-identity';
import { getUsageSeries, type WorkspaceData } from '../services/dashboard-service';
import type { Category, CategoryKind, Goal as GoalRecord, Settings } from '../types/models';
import { formatClock, formatDuration } from '../utils/time';
import type { RuntimeMessage, RuntimeResponse } from '../types/messages';

type Page = 'Websites' | 'Timeline' | 'Analytics' | 'Categories' | 'Goals' | 'Reports' | 'Settings';

interface PageProps {
  page: Page;
  data: WorkspaceData;
  onChanged: () => Promise<void>;
}

const fieldClass = 'w-full rounded-lg border border-slate-700 bg-slate-950/45 px-3 py-2 text-sm text-slate-200 outline-none transition focus:border-indigo-400';
const actionClass = 'rounded-lg bg-indigo-500 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-50';
const softButton = 'rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800';

async function message(input: RuntimeMessage): Promise<RuntimeResponse> {
  return chrome.runtime.sendMessage(input) as Promise<RuntimeResponse>;
}

export function ManagementPages({ page, data, onChanged }: PageProps) {
  const pages: Record<Page, ReactNode> = {
    Websites: <WebsitesPage data={data} onChanged={onChanged} />,
    Timeline: <TimelinePage data={data} />,
    Analytics: <AnalyticsPage data={data} />,
    Categories: <CategoriesPage data={data} onChanged={onChanged} />,
    Goals: <GoalsPage data={data} onChanged={onChanged} />,
    Reports: <ReportsPage data={data} />,
    Settings: <SettingsPage data={data} onChanged={onChanged} />,
  };
  return <div className="mx-auto max-w-7xl p-5 lg:p-9">{pages[page]}</div>;
}

function PageTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return <section className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-indigo-300">{eyebrow}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2></div>{children}</section>;
}

function WebsitesPage({ data, onChanged }: Omit<PageProps, 'page'>) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState<'time' | 'visits' | 'recent'>('time');
  const usage = useMemo(() => {
    const totals = new Map<string, { seconds: number; visits: number; latest: number }>();
    for (const session of data.sessions) {
      const aggregate = totals.get(session.domain) ?? { seconds: 0, visits: 0, latest: 0 };
      aggregate.seconds += session.durationSeconds;
      aggregate.visits += 1;
      aggregate.latest = Math.max(aggregate.latest, session.endTime ?? session.startTime);
      totals.set(session.domain, aggregate);
    }
    return totals;
  }, [data.sessions]);
  const categoryMap = new Map(data.categories.map((category) => [category.id, category]));
  const websites = data.websites
    .filter((website) => website.domain.includes(query.trim().toLowerCase()) && (filter === 'all' || website.categoryId === filter))
    .sort((left, right) => {
      const a = usage.get(left.domain) ?? { seconds: 0, visits: 0, latest: 0 };
      const b = usage.get(right.domain) ?? { seconds: 0, visits: 0, latest: 0 };
      if (sort === 'visits') return b.visits - a.visits;
      if (sort === 'recent') return b.latest - a.latest;
      return b.seconds - a.seconds;
    });

  const assignCategory = async (domain: string, categoryId: string) => {
    await database.updateWebsiteCategory(domain, categoryId);
    await onChanged();
  };
  const remove = async (domain: string) => {
    if (!window.confirm(`Delete all activity stored for ${domain}?`)) return;
    await database.deleteWebsiteActivity(domain);
    await message({ type: 'RESET_TRACKER' });
    await onChanged();
  };
  return <>
    <PageTitle eyebrow="Tracked domains" title="Websites">
      <div className="flex gap-2"><div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} className="w-56 rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400" placeholder="Search domains" /></div><select value={filter} onChange={(event) => setFilter(event.target.value)} className={softButton}><option value="all">All categories</option>{data.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></div>
    </PageTitle>
    <article className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4"><p className="text-sm text-slate-400">{websites.length} tracked {websites.length === 1 ? 'website' : 'websites'}</p><label className="flex items-center gap-2 text-sm text-slate-400"><SlidersHorizontal size={15} /><span className="sr-only">Sort websites</span><select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="bg-transparent text-sm text-slate-300 outline-none"><option value="time">Most time</option><option value="visits">Most visits</option><option value="recent">Recently visited</option></select></label></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-950/30 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3 font-medium">Website</th><th className="px-5 py-3 font-medium">Time spent</th><th className="px-5 py-3 font-medium">Visits</th><th className="px-5 py-3 font-medium">Last visited</th><th className="px-5 py-3 font-medium">Category</th><th className="px-5 py-3" /></tr></thead><tbody className="divide-y divide-slate-800">{websites.map((website) => { const stats = usage.get(website.domain) ?? { seconds: 0, visits: 0, latest: website.lastVisited }; const category = categoryMap.get(website.categoryId); return <tr key={website.domain} className="hover:bg-slate-800/30"><td className="px-5 py-3.5"><WebsiteIdentity domain={website.domain} title={website.title} faviconUrl={website.faviconUrl} /></td><td className="px-5 py-3.5 text-slate-300">{formatDuration(stats.seconds)}</td><td className="px-5 py-3.5 text-slate-400">{stats.visits}</td><td className="px-5 py-3.5 text-slate-400">{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(stats.latest)}</td><td className="px-5 py-3.5"><select value={website.categoryId} onChange={(event) => void assignCategory(website.domain, event.target.value)} className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300">{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{category && <i className="ml-2 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />}</td><td className="px-5 py-3.5"><button className="text-slate-500 hover:text-rose-300" onClick={() => void remove(website.domain)} aria-label={`Delete ${website.domain}`}><Trash2 size={16} /></button></td></tr>; })}</tbody></table></div>
      {websites.length === 0 && <Empty label="No matching websites yet." />}
    </article>
  </>;
}

function TimelinePage({ data }: Omit<PageProps, 'page' | 'onChanged'>) {
  const [filter, setFilter] = useState('all');
  const categoryMap = new Map(data.categories.map((category) => [category.id, category]));
  const sessions = [...data.sessions].filter((session) => filter === 'all' || session.categoryId === filter).sort((a, b) => b.startTime - a.startTime).slice(0, 250);
  return <>
    <PageTitle eyebrow="Chronological activity" title="Timeline"><select value={filter} onChange={(event) => setFilter(event.target.value)} className={softButton}><option value="all">All categories</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></PageTitle>
    <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><div className="relative space-y-1 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-slate-800">{sessions.map((session) => { const category = categoryMap.get(session.categoryId); return <div key={session.id} className="relative flex gap-4 py-3 pl-8"><i className="absolute left-0 top-5 h-[23px] w-[23px] rounded-full border-4 border-[#111827]" style={{ background: category?.color ?? '#94A3B8' }} /><WebsiteIdentity domain={session.domain} title={session.title} faviconUrl={session.faviconUrl} className="flex-1" /><div className="shrink-0 text-right"><span className="text-xs text-slate-500">{category?.name ?? 'Other'}</span><p className="mt-1 text-xs text-slate-500">{formatClock(session.startTime)} — {session.endTime ? formatClock(session.endTime) : 'Active now'}</p></div><span className="shrink-0 text-sm text-slate-400">{formatDuration(session.durationSeconds)}</span></div>; })}</div>{sessions.length === 0 && <Empty label="Your tracked browsing sessions will appear here." />}</article>
  </>;
}

function AnalyticsPage({ data }: Omit<PageProps, 'page' | 'onChanged'>) {
  const [days, setDays] = useState(7);
  const [series, setSeries] = useState<{ label: string; seconds: number }[]>([]);
  useEffect(() => { void getUsageSeries(days).then(setSeries); }, [days]);
  const hourly = Array.from({ length: 24 }, (_, hour) => data.sessions.filter((session) => new Date(session.startTime).getHours() === hour).reduce((total, session) => total + session.durationSeconds, 0));
  const maxHourly = Math.max(...hourly, 1);
  const comparisons = [...data.overview.topWebsites].slice(0, 5);
  const maxWebsite = Math.max(...comparisons.map((site) => site.seconds), 1);
  return <>
    <PageTitle eyebrow="Patterns and trends" title="Analytics"><div className="flex rounded-lg border border-slate-700 p-1">{[7, 30, 90].map((value) => <button key={value} onClick={() => setDays(value)} className={`rounded-md px-3 py-1.5 text-sm ${days === value ? 'bg-indigo-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}>{value}d</button>)}</div></PageTitle>
    <section className="grid gap-5 xl:grid-cols-5">
      <article className="min-h-80 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-3"><h3 className="font-semibold">Usage trend</h3><p className="mt-1 text-sm text-slate-500">Recorded active browsing time</p><div className="mt-4 h-56"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ left: -16, right: 8, top: 12 }}><defs><linearGradient id="analyticsGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity={0.42} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#243047" strokeDasharray="3 3" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} minTickGap={25} /><YAxis axisLine={false} tickLine={false} width={42} tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(value: number) => `${Math.round(value / 3600)}h`} /><Tooltip contentStyle={{ background: '#111a2b', border: '1px solid #26334b', borderRadius: 10 }} formatter={(value) => [formatDuration(Number(Array.isArray(value) ? value[0] : value ?? 0)), 'Usage']} /><Area type="monotone" dataKey="seconds" stroke="#38bdf8" strokeWidth={2.5} fill="url(#analyticsGradient)" /></AreaChart></ResponsiveContainer></div></article>
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-2"><h3 className="font-semibold">Website comparison</h3><p className="mt-1 text-sm text-slate-500">Top websites today</p><div className="mt-6 space-y-4">{comparisons.length ? comparisons.map((site) => <div key={site.domain}><div className="mb-1.5 flex items-center justify-between gap-4"><WebsiteIdentity domain={site.domain} title={site.title} faviconUrl={site.faviconUrl} size="sm" className="flex-1" /><span className="shrink-0 text-sm text-slate-400">{formatDuration(site.seconds)}</span></div><div className="h-2 rounded-full bg-slate-800"><div className="h-full rounded-full bg-indigo-400" style={{ width: `${site.seconds / maxWebsite * 100}%` }} /></div></div>) : <Empty label="Comparisons need recorded browsing data." />}</div></article>
    </section>
    <article className="mt-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><h3 className="font-semibold">Hourly activity heatmap</h3><p className="mt-1 text-sm text-slate-500">Activity is grouped by the hour each session started.</p><div className="mt-6 grid grid-cols-6 gap-2 sm:grid-cols-12 lg:grid-cols-24">{hourly.map((seconds, hour) => <div key={hour} className="group"><div className="h-9 rounded-md border border-slate-800" style={{ backgroundColor: `rgba(99, 102, 241, ${0.08 + 0.92 * seconds / maxHourly})` }} title={`${hour}:00 — ${formatDuration(seconds)}`} /><p className="mt-1 text-center text-[10px] text-slate-500">{hour}</p></div>)}</div></article>
  </>;
}

function CategoriesPage({ data, onChanged }: Omit<PageProps, 'page'>) {
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<CategoryKind>('productive');
  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    await database.saveCategory({ id: `custom-${crypto.randomUUID()}`, name, color: '#818CF8', type: newKind, isDefault: false });
    setNewName('');
    await onChanged();
  };
  const save = async (category: Category, patch: Partial<Category>) => {
    await database.saveCategory({ ...category, ...patch });
    await onChanged();
  };
  const remove = async (category: Category) => {
    if (!window.confirm(`Delete ${category.name}? Websites in it will move to Other.`)) return;
    await database.deleteCustomCategory(category.id, 'other');
    await onChanged();
  };
  return <><PageTitle eyebrow="Organisation" title="Categories"><div className="flex gap-2"><input value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void add(); }} className="w-44 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-indigo-400" placeholder="New category" /><select value={newKind} onChange={(event) => setNewKind(event.target.value as CategoryKind)} className={softButton}><option value="productive">Productive</option><option value="distracting">Distracting</option><option value="neutral">Neutral</option></select><button onClick={() => void add()} className={actionClass}><Plus size={16} /></button></div></PageTitle><div className="grid gap-3 md:grid-cols-2">{data.categories.map((category) => <article key={category.id} className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"><input value={category.color} onChange={(event) => void save(category, { color: event.target.value })} className="h-9 w-9 cursor-pointer rounded-md border-0 bg-transparent p-0" type="color" aria-label={`${category.name} color`} /><div className="min-w-0 flex-1"><input defaultValue={category.name} onBlur={(event) => { if (event.target.value.trim() && event.target.value !== category.name) void save(category, { name: event.target.value.trim() }); }} className="w-full bg-transparent text-sm font-medium text-slate-200 outline-none focus:text-white" /><select value={category.type} onChange={(event) => void save(category, { type: event.target.value as CategoryKind })} className="mt-1 bg-transparent text-xs text-slate-500 outline-none"><option value="productive">Productive</option><option value="distracting">Distracting</option><option value="neutral">Neutral</option></select></div>{category.isDefault ? <span className="rounded-full bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-wide text-slate-500">Default</span> : <button onClick={() => void remove(category)} className="text-slate-500 hover:text-rose-300" aria-label={`Delete ${category.name}`}><Trash2 size={16} /></button>}</article>)}</div></>;
}

function GoalsPage({ data, onChanged }: Omit<PageProps, 'page'>) {
  const [type, setType] = useState<GoalRecord['goalType']>('daily_usage');
  const [minutes, setMinutes] = useState('120');
  const [target, setTarget] = useState('');
  const create = async () => {
    const targetSeconds = Math.round(Number(minutes) * 60);
    if (!Number.isFinite(targetSeconds) || targetSeconds < 60) return;
    const goal: GoalRecord = { id: crypto.randomUUID(), goalType: type, targetSeconds, enabled: true, createdAt: Date.now(), ...(type === 'focus_session' ? { startedAt: Date.now() } : {}) };
    if (type === 'website_limit') goal.domain = target;
    if (type === 'category_limit') goal.categoryId = target;
    if ((type === 'website_limit' || type === 'category_limit') && !target) return;
    await database.saveGoal(goal);
    setTarget('');
    await onChanged();
  };
  const currentFor = (goal: GoalRecord): number => {
    if (goal.goalType === 'daily_usage') return data.overview.totalSeconds;
    if (goal.goalType === 'website_limit') return data.overview.topWebsites.find((site) => site.domain === goal.domain)?.seconds ?? 0;
    if (goal.goalType === 'category_limit') return data.overview.categoryBreakdown.find((category) => category.id === goal.categoryId)?.seconds ?? 0;
    const startedAt = goal.startedAt ?? goal.createdAt;
    return data.sessions.filter((session) => (session.endTime ?? Date.now()) > startedAt).reduce((total, session) => total + Math.min(session.durationSeconds, Math.max(0, Math.floor(((session.endTime ?? Date.now()) - Math.max(session.startTime, startedAt)) / 1000))), 0);
  };
  return <>
    <PageTitle eyebrow="Intentional browsing" title="Goals"><div className="flex items-center gap-2 text-sm text-slate-400"><Goal size={17} /> {data.goals.filter((goal) => goal.enabled).length} active</div></PageTitle>
    <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><h3 className="font-semibold">Create a goal</h3><div className="mt-4 grid gap-3 md:grid-cols-4"><select value={type} onChange={(event) => { setType(event.target.value as GoalRecord['goalType']); setTarget(''); }} className={fieldClass}><option value="daily_usage">Daily browser limit</option><option value="website_limit">Website limit</option><option value="category_limit">Category limit</option><option value="focus_session">Focus session</option></select>{type === 'website_limit' && <select value={target} onChange={(event) => setTarget(event.target.value)} className={fieldClass}><option value="">Choose website</option>{data.websites.map((site) => <option key={site.domain} value={site.domain}>{site.title || site.domain}</option>)}</select>}{type === 'category_limit' && <select value={target} onChange={(event) => setTarget(event.target.value)} className={fieldClass}><option value="">Choose category</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>}{type !== 'website_limit' && type !== 'category_limit' && <div className="hidden md:block" />}<label className="relative"><input value={minutes} onChange={(event) => setMinutes(event.target.value)} type="number" min="1" className={fieldClass} /><span className="pointer-events-none absolute right-3 top-2.5 text-sm text-slate-500">min</span></label><button onClick={() => void create()} className={actionClass}>Add goal</button></div></article>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">{data.goals.map((goal) => { const current = currentFor(goal); const pct = Math.min(100, current / goal.targetSeconds * 100); const website = goal.goalType === 'website_limit' ? data.websites.find((site) => site.domain === goal.domain) : undefined; const label = goal.goalType === 'daily_usage' ? 'Daily browser limit' : goal.goalType === 'category_limit' ? data.categories.find((category) => category.id === goal.categoryId)?.name : 'Focus session'; return <article key={goal.id} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><div className="flex items-start justify-between"><div>{website ? <WebsiteIdentity domain={website.domain} title={website.title} faviconUrl={website.faviconUrl} size="sm" /> : <p className="text-sm font-medium text-slate-200">{label}</p>}<p className="mt-1 text-xs text-slate-500">{formatDuration(current)} of {formatDuration(goal.targetSeconds)}</p></div><button onClick={() => void database.deleteGoal(goal.id).then(onChanged)} className="text-slate-500 hover:text-rose-300" aria-label="Delete goal"><Trash2 size={16} /></button></div><div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-800"><div className={pct >= 100 ? 'h-full bg-rose-400' : 'h-full bg-indigo-400'} style={{ width: `${pct}%` }} /></div><p className="mt-2 text-xs text-slate-500">{pct >= 100 ? 'Limit reached' : `${Math.round(100 - pct)}% remaining`}</p></article>; })}</div>
    {data.goals.length === 0 && <Empty label="Set a limit or focus goal to see progress here." />}
  </>;
}

function ReportsPage({ data }: Omit<PageProps, 'page' | 'onChanged'>) {
  const download = async (type: 'json' | 'csv') => {
    const backup = await database.exportBackup();
    const payload = type === 'json' ? JSON.stringify(backup, null, 2) : toCsv(data);
    const blob = new Blob([payload], { type: type === 'json' ? 'application/json' : 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `browsetrack-${new Date().toISOString().slice(0, 10)}.${type}`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  return <><PageTitle eyebrow="Portable local data" title="Reports"><span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-300">No data leaves your browser</span></PageTitle><section className="grid gap-5 lg:grid-cols-2"><article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6"><FileSpreadsheet className="text-emerald-300" /><h3 className="mt-5 text-lg font-semibold">CSV usage report</h3><p className="mt-2 text-sm leading-6 text-slate-400">Export each recorded browsing session for spreadsheets or your own analysis.</p><button onClick={() => void download('csv')} className={`mt-6 inline-flex items-center gap-2 ${softButton}`}><Download size={16} /> Export CSV</button></article><article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6"><FileJson2 className="text-indigo-300" /><h3 className="mt-5 text-lg font-semibold">Complete JSON backup</h3><p className="mt-2 text-sm leading-6 text-slate-400">Export activity, settings, categories, and goals for a complete local backup.</p><button onClick={() => void download('json')} className={`mt-6 inline-flex items-center gap-2 ${softButton}`}><Download size={16} /> Export JSON</button></article></section><article className="mt-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><h3 className="font-semibold">Today&apos;s summary</h3><div className="mt-4 grid gap-4 sm:grid-cols-4"><ReportMetric label="Active time" value={formatDuration(data.overview.activeSeconds)} /><ReportMetric label="Websites" value={String(data.overview.websiteCount)} /><ReportMetric label="Productive" value={formatDuration(data.overview.productiveSeconds)} /><ReportMetric label="Distracting" value={formatDuration(data.overview.distractingSeconds)} /></div></article></>;
}

function SettingsPage({ data, onChanged }: Omit<PageProps, 'page'>) {
  const [settings, setSettings] = useState(data.settings);
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => setSettings(data.settings), [data.settings]);
  const save = async (patch: Partial<Omit<Settings, 'id'>>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    const response = await message({ type: 'UPDATE_SETTINGS', patch });
    setStatus(response.ok ? 'Saved' : response.error);
    await onChanged();
  };
  const clear = async () => {
    if (!window.confirm('Clear every stored website, session, and activity log? Categories, goals, and settings will remain.')) return;
    await message({ type: 'CLEAR_ACTIVITY_DATA' });
    setStatus('Activity data cleared');
    await onChanged();
  };
  const reset = async () => {
    if (!window.confirm('Reset BrowseTrack settings to their privacy-first defaults?')) return;
    const next = await database.resetSettings();
    setSettings(next);
    await message({ type: 'UPDATE_SETTINGS', patch: next });
    setStatus('Settings reset');
    await onChanged();
  };
  const importBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      await database.importBackup(JSON.parse(await file.text()));
      await message({ type: 'RESET_TRACKER' });
      setStatus('Backup imported');
      await onChanged();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not import this backup.');
    } finally { event.target.value = ''; }
  };
  return <><PageTitle eyebrow="Control and privacy" title="Settings">{status && <span className="rounded-full bg-slate-800 px-3 py-1.5 text-xs text-slate-300">{status}</span>}</PageTitle><div className="space-y-5"><SettingCard title="Tracking" description="Only the active tab in the focused browser window contributes to usage."><Toggle checked={settings.trackingEnabled} onChange={(checked) => void save({ trackingEnabled: checked })} label="Enable activity tracking" /><label className="mt-4 block text-sm text-slate-300">Idle threshold<input className={`${fieldClass} mt-2 max-w-xs`} type="number" min="15" value={settings.idleThresholdSeconds} onChange={(event) => setSettings({ ...settings, idleThresholdSeconds: Number(event.target.value) })} onBlur={() => void save({ idleThresholdSeconds: Math.max(15, settings.idleThresholdSeconds) })} /><span className="ml-2 text-xs text-slate-500">seconds</span></label></SettingCard><SettingCard title="Privacy" description="Exclude domains you do not want BrowseTrack to store. Add one per line; use *.example.com for subdomains."><textarea value={settings.excludedDomains.join('\n')} onChange={(event) => setSettings({ ...settings, excludedDomains: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} onBlur={() => void save({ excludedDomains: settings.excludedDomains })} className={`${fieldClass} mt-3 min-h-28`} placeholder={'bank.example\n*.private.example'} /></SettingCard><SettingCard title="Data and notifications" description="Local records are retained until the configured period expires; notification delivery remains opt-in."><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm text-slate-300">Retention period<select value={settings.dataRetentionDays} onChange={(event) => void save({ dataRetentionDays: Number(event.target.value) })} className={`${fieldClass} mt-2`}><option value={30}>30 days</option><option value={90}>90 days</option><option value={365}>1 year</option><option value={0}>Keep indefinitely</option></select></label><div className="pt-7"><Toggle checked={settings.notificationsEnabled} onChange={(checked) => void save({ notificationsEnabled: checked })} label="Usage notifications" /></div></div></SettingCard><SettingCard title="Backup and deletion" description="Exports stay local to your device. Importing a backup replaces the current stored data."><div className="flex flex-wrap gap-3"><label className={softButton}><Upload className="mr-2 inline" size={16} /> Import backup<input type="file" accept="application/json" onChange={(event) => void importBackup(event)} className="sr-only" /></label><button onClick={() => void clear()} className="inline-flex items-center gap-2 rounded-lg border border-rose-400/30 px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-400/10"><Trash2 size={16} /> Clear activity data</button><button onClick={() => void reset()} className={softButton}>Reset settings</button></div></SettingCard></div></>;
}

function SettingCard({ title, description, children }: { title: string; description: string; children: ReactNode }) { return <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-slate-500">{description}</p><div className="mt-4">{children}</div></article>; }
function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) { return <label className="inline-flex cursor-pointer items-center gap-3"><button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-indigo-500' : 'bg-slate-700'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${checked ? 'left-6' : 'left-1'}`} /></button><span className="text-sm text-slate-300">{label}</span></label>; }
function ReportMetric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-slate-950/35 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>; }
function Empty({ label }: { label: string }) { return <p className="py-8 text-center text-sm text-slate-500">{label}</p>; }

function toCsv(data: WorkspaceData): string {
  const escape = (value: string | number | null) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [
    ['domain', 'title', 'start_time', 'end_time', 'duration_seconds', 'category_id'],
    ...data.sessions.map((session) => [session.domain, session.title, new Date(session.startTime).toISOString(), session.endTime ? new Date(session.endTime).toISOString() : '', session.durationSeconds, session.categoryId]),
  ].map((row) => row.map(escape).join(',')).join('\n');
}
