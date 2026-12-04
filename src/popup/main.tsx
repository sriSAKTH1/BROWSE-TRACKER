import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowUpRight, Pause, Play, ShieldCheck } from 'lucide-react';
import '../styles/index.css';
import { WebsiteIdentity } from '../components/website-identity';
import { database } from '../database/database';
import { getDashboardOverview, type DashboardOverview } from '../services/dashboard-service';
import type { LiveStatus } from '../types/models';
import type { RuntimeResponse } from '../types/messages';
import { formatDuration } from '../utils/time';
import { resolveTheme, type ResolvedTheme } from '../utils/theme';

async function sendMessage(message: { type: 'GET_LIVE_STATUS' } | { type: 'SET_MANUAL_PAUSE'; paused: boolean } | { type: 'OPEN_DASHBOARD' }): Promise<RuntimeResponse> {
  return chrome.runtime.sendMessage(message) as Promise<RuntimeResponse>;
}

function Popup() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [theme, setTheme] = useState<ResolvedTheme>('dark');

  const refresh = useCallback(async () => {
    const [nextOverview, response, settings] = await Promise.all([getDashboardOverview(), sendMessage({ type: 'GET_LIVE_STATUS' }), database.getSettings()]);
    setOverview(nextOverview);
    setStatus(response.ok ? response.status ?? null : null);
    setTheme(resolveTheme(settings.theme));
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const togglePause = async () => {
    const response = await sendMessage({ type: 'SET_MANUAL_PAUSE', paused: !status?.paused });
    if (response.ok) setStatus(response.status ?? null);
    await refresh();
  };

  return <main data-theme={theme} className="popup-shell w-[360px] p-4 text-slate-100"><header className="flex items-center justify-between"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg bg-indigo-500"><Activity size={17} /></span><div><h1 className="text-sm font-semibold">BrowseTrack</h1><p className="text-[11px] text-slate-500">Private activity tracking</p></div></div><span className={`rounded-full px-2 py-1 text-[11px] ${status?.paused ? 'bg-amber-400/10 text-amber-200' : 'bg-emerald-400/10 text-emerald-300'}`}>{status?.paused ? 'Paused' : 'Tracking'}</span></header><section className="mt-4 rounded-xl border border-slate-800 bg-slate-900/80 p-4"><p className="text-xs text-slate-500">Today&apos;s browser usage</p><p className="mt-1 text-3xl font-semibold tracking-tight">{formatDuration(overview?.totalSeconds ?? 0)}</p><div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-800 pt-3 text-xs"><span className="shrink-0 text-slate-500">Current website</span>{status?.currentDomain ? <WebsiteIdentity domain={status.currentDomain} title={status.currentTitle} faviconUrl={status.currentFaviconUrl} size="sm" showDomain={false} className="max-w-44" /> : <span className="max-w-44 truncate font-medium text-slate-300">No active website</span>}</div><div className="mt-2 flex items-center justify-between text-xs"><span className="text-slate-500">This session</span><span className="font-medium text-slate-300">{formatDuration(status?.currentSessionSeconds ?? 0)}</span></div></section><section className="mt-4"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-medium">Top websites</h2><ShieldCheck size={15} className="text-emerald-300" /></div><div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/55">{overview?.topWebsites.length ? overview.topWebsites.map((website, index) => <div key={website.domain} className="flex items-center gap-2 border-b border-slate-800 px-3 py-2 last:border-0"><span className="w-4 shrink-0 text-xs text-slate-500">{index + 1}</span><WebsiteIdentity domain={website.domain} title={website.title} faviconUrl={website.faviconUrl} size="sm" className="flex-1" /><span className="shrink-0 text-xs text-slate-500">{formatDuration(website.seconds)}</span></div>) : <p className="px-3 py-4 text-center text-xs text-slate-500">No tracked browsing yet.</p>}</div></section><div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => void togglePause()} className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${status?.paused ? 'bg-emerald-400 text-emerald-950' : 'bg-amber-300 text-amber-950'}`}>{status?.paused ? <Play size={15} fill="currentColor" /> : <Pause size={15} fill="currentColor" />}{status?.paused ? 'Resume' : 'Pause'}</button><button onClick={() => void sendMessage({ type: 'OPEN_DASHBOARD' })} className="flex items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800">Dashboard <ArrowUpRight size={15} /></button></div></main>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Popup /></StrictMode>);
