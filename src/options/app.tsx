import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, BarChart3, Clock3, Compass, Download, Flag, Globe2, Layers3, Menu, Moon, RefreshCw, Settings2, ShieldCheck, Sun, TimerReset, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MetricCard } from '../components/metric-card';
import { WebsiteIdentity } from '../components/website-identity';
import { getWorkspaceData, type WorkspaceData } from '../services/dashboard-service';
import type { LiveStatus } from '../types/models';
import { formatClock, formatDuration } from '../utils/time';
import type { RuntimeResponse } from '../types/messages';
import { ManagementPages } from './management-pages';
import { resolveTheme } from '../utils/theme';

const navigation = [
  { label: 'Overview', icon: Compass },
  { label: 'Websites', icon: Globe2 },
  { label: 'Timeline', icon: Clock3 },
  { label: 'Analytics', icon: BarChart3 },
  { label: 'Categories', icon: Layers3 },
  { label: 'Goals', icon: Flag },
  { label: 'Reports', icon: Download },
  { label: 'Settings', icon: Settings2 },
] as const;

type DashboardPage = typeof navigation[number]['label'];

async function getLiveStatus(): Promise<LiveStatus | null> {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_LIVE_STATUS' }) as RuntimeResponse;
    return response.ok ? response.status ?? null : null;
  } catch {
    return null;
  }
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [page, setPage] = useState<DashboardPage>('Overview');

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [nextWorkspace, nextStatus] = await Promise.all([getWorkspaceData(), getLiveStatus()]);
      setWorkspace(nextWorkspace);
      setLiveStatus(nextStatus);
      setError(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Unable to read local BrowseTrack data.');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  const dateLabel = useMemo(
    () => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()),
    [],
  );
  const overview = workspace?.overview ?? null;
  const resolvedTheme = workspace ? resolveTheme(workspace.settings.theme) : 'dark';
  const toggleTheme = async () => {
    if (!workspace) return;
    await chrome.runtime.sendMessage({ type: 'UPDATE_SETTINGS', patch: { theme: resolvedTheme === 'dark' ? 'light' : 'dark' } });
    await refresh();
  };

  const sidebar = (
    <aside className="app-sidebar flex h-full w-64 shrink-0 flex-col border-r border-slate-800 p-4">
      <div className="flex items-center gap-3 px-2 py-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-950/50"><Activity size={19} /></span>
        <div><p className="font-semibold tracking-tight text-slate-50">BrowseTrack</p><p className="text-xs text-slate-500">Local-first activity</p></div>
        <button className="ml-auto text-slate-400 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={18} /></button>
      </div>
      <nav className="mt-7 space-y-1">
        {navigation.map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => { setPage(label); setSidebarOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${page === label ? 'bg-indigo-500/15 text-indigo-300' : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'}`}>
            <Icon size={17} strokeWidth={page === label ? 2.4 : 2} />{label}
          </button>
        ))}
      </nav>
      <div className="mt-auto rounded-xl border border-emerald-400/15 bg-emerald-400/5 p-3">
        <div className="flex items-center gap-2 text-sm font-medium text-emerald-300"><ShieldCheck size={16} /> Private by design</div>
        <p className="mt-1.5 text-xs leading-5 text-slate-400">Your activity stays in this browser unless you export it.</p>
      </div>
    </aside>
  );

  if (error) {
    return <main data-theme={resolvedTheme} className="app-shell grid min-h-screen place-items-center p-6 text-slate-100"><section className="max-w-md rounded-2xl border border-rose-500/25 bg-slate-900 p-6"><h1 className="text-lg font-semibold">BrowseTrack could not load</h1><p className="mt-2 text-sm text-slate-400">{error}</p><button onClick={() => void refresh()} className="mt-5 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium">Try again</button></section></main>;
  }

  const maxCategorySeconds = Math.max(...(overview?.categoryBreakdown.map((category) => category.seconds) ?? []), 1);
  return (
    <main data-theme={resolvedTheme} className="app-shell min-h-screen text-slate-100">
      <div className="hidden min-h-screen lg:fixed lg:inset-y-0 lg:left-0 lg:flex">{sidebar}</div>
      {sidebarOpen && <div className="fixed inset-0 z-40 flex lg:hidden"><button className="absolute inset-0 bg-slate-950/80" onClick={() => setSidebarOpen(false)} aria-label="Close navigation overlay" /> <div className="relative z-10">{sidebar}</div></div>}
      <div className="lg:pl-64">
        <header className="app-header sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/80 px-5 py-4 backdrop-blur lg:px-9">
          <div className="flex items-center gap-3"><button className="text-slate-300 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu /></button><div><h1 className="text-lg font-semibold">{page}</h1><p className="text-xs text-slate-500">{dateLabel}</p></div></div>
          <div className="flex items-center gap-3"><span className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs sm:flex ${liveStatus?.paused ? 'border-amber-400/25 bg-amber-400/10 text-amber-200' : 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300'}`}><i className={`h-1.5 w-1.5 rounded-full ${liveStatus?.paused ? 'bg-amber-300' : 'bg-emerald-300'}`} />{liveStatus?.paused ? 'Tracking paused' : 'Tracking active'}</span><button onClick={() => void toggleTheme()} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800" aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`} title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}><Sun size={16} /></button><button onClick={() => void refresh()} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800" aria-label="Refresh dashboard"><RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} /></button></div>
        </header>
        {page === 'Overview' ? <div className="mx-auto max-w-7xl p-5 lg:p-9">
          <section className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm font-medium text-indigo-300">Your browsing, clearly understood.</p><h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Today at a glance</h2></div><div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-sm text-slate-400"><span className="mb-1 block text-slate-500">Current site</span>{liveStatus?.currentDomain ? <WebsiteIdentity domain={liveStatus.currentDomain} title={liveStatus.currentTitle} faviconUrl={liveStatus.currentFaviconUrl} size="sm" showDomain={false} /> : <span className="font-medium text-slate-200">{liveStatus?.paused ? 'Paused' : 'No active website'}</span>}</div></section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Browser usage" value={formatDuration(overview?.totalSeconds ?? 0)} detail="Recorded active browsing today" accent="bg-indigo-500/15 text-indigo-300" icon={<TimerReset size={19} />} />
            <MetricCard label="Active time" value={formatDuration(overview?.activeSeconds ?? 0)} detail={`${overview?.websiteCount ?? 0} websites visited`} accent="bg-sky-400/15 text-sky-300" icon={<Activity size={19} />} />
            <MetricCard label="Productive time" value={formatDuration(overview?.productiveSeconds ?? 0)} detail="Categorised productive activity" accent="bg-emerald-400/15 text-emerald-300" icon={<ShieldCheck size={19} />} />
            <MetricCard label="Distracting time" value={formatDuration(overview?.distractingSeconds ?? 0)} detail={`${formatDuration(overview?.idleSeconds ?? 0)} idle time`} accent="bg-rose-400/15 text-rose-300" icon={<Moon size={19} />} />
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-5">
            <article className="min-h-80 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-3"><div className="mb-5 flex items-center justify-between"><div><h3 className="font-semibold">Daily activity</h3><p className="mt-1 text-sm text-slate-500">Active browsing time over the last 7 days</p></div><span className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-400">7 days</span></div><div className="h-56"><ResponsiveContainer width="100%" height="100%"><AreaChart data={overview?.dailyUsage ?? []} margin={{ left: -16, right: 8, top: 12 }}><defs><linearGradient id="usageGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7186ff" stopOpacity={0.42} /><stop offset="100%" stopColor="#7186ff" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#243047" strokeDasharray="3 3" /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} /><YAxis axisLine={false} tickLine={false} width={42} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(value: number) => `${Math.round(value / 3600)}h`} /><Tooltip contentStyle={{ background: '#111a2b', border: '1px solid #26334b', borderRadius: 10 }} labelStyle={{ color: '#cbd5e1' }} formatter={(value) => [formatDuration(Number(Array.isArray(value) ? value[0] : value ?? 0)), 'Usage']} /><Area type="monotone" dataKey="seconds" stroke="#7c8cff" strokeWidth={2.5} fill="url(#usageGradient)" /></AreaChart></ResponsiveContainer></div></article>
            <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 xl:col-span-2"><h3 className="font-semibold">Category distribution</h3><p className="mt-1 text-sm text-slate-500">Time by assigned category</p><div className="mt-7 space-y-4">{overview?.categoryBreakdown.length ? overview.categoryBreakdown.map((category) => <div key={category.id}><div className="mb-1.5 flex justify-between text-sm"><span className="flex items-center gap-2 text-slate-300"><i className="h-2 w-2 rounded-full" style={{ background: category.color }} />{category.name}</span><span className="text-slate-400">{formatDuration(category.seconds)}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full" style={{ width: `${(category.seconds / maxCategorySeconds) * 100}%`, background: category.color }} /></div></div>) : <EmptyState message="Categories will appear as you browse." />}</div></article>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-2">
            <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Most-used websites</h3><p className="mt-1 text-sm text-slate-500">Active time recorded today</p></div><Globe2 size={18} className="text-indigo-300" /></div><div className="mt-5 divide-y divide-slate-800">{overview?.topWebsites.length ? overview.topWebsites.map((website, index) => <div className="flex items-center gap-3 py-3" key={website.domain}><span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-800 text-xs font-semibold text-slate-400">{index + 1}</span><WebsiteIdentity domain={website.domain} title={website.title} faviconUrl={website.faviconUrl} size="sm" className="flex-1" /><span className="text-sm text-slate-400">{formatDuration(website.seconds)}</span></div>) : <EmptyState message="Start browsing to see your usage." />}</div></article>
            <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Recent sessions</h3><p className="mt-1 text-sm text-slate-500">Your latest tracked activity</p></div><Clock3 size={18} className="text-indigo-300" /></div><div className="mt-5 divide-y divide-slate-800">{overview?.recentSessions.length ? overview.recentSessions.map((session) => <div className="flex items-center gap-3 py-3" key={session.id}><WebsiteIdentity domain={session.domain} title={session.title} faviconUrl={session.faviconUrl} size="sm" className="flex-1" /><div className="shrink-0 text-right"><p className="text-sm text-slate-400">{formatDuration(session.durationSeconds)}</p><p className="mt-0.5 text-xs text-slate-500">{formatClock(session.startTime)}</p></div></div>) : <EmptyState message="Tracked sessions will show up here." />}</div></article>
          </section>
        </div> : workspace ? <ManagementPages page={page} data={workspace} onChanged={refresh} /> : <div className="grid min-h-72 place-items-center text-sm text-slate-500">Loading local activity data…</div>}
      </div>
    </main>
  );
}

function EmptyState({ message }: { message: string }) {
  return <p className="py-6 text-center text-sm text-slate-500">{message}</p>;
}
