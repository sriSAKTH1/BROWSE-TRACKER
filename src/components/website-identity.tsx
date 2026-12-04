import { useState } from 'react';

type WebsiteIdentitySize = 'sm' | 'md' | 'lg';

interface WebsiteIdentityProps {
  domain: string;
  title?: string | null;
  faviconUrl?: string | null;
  size?: WebsiteIdentitySize;
  showDomain?: boolean;
  className?: string;
}

const sizeClasses: Record<WebsiteIdentitySize, { logo: string; primary: string; secondary: string }> = {
  sm: { logo: 'h-6 w-6 text-[10px]', primary: 'text-xs', secondary: 'text-[10px]' },
  md: { logo: 'h-8 w-8 text-xs', primary: 'text-sm', secondary: 'text-xs' },
  lg: { logo: 'h-10 w-10 text-sm', primary: 'text-sm', secondary: 'text-xs' },
};

export function displayWebsiteName(domain: string, title?: string | null): string {
  const cleanTitle = title?.trim();
  return cleanTitle && cleanTitle.toLowerCase() !== domain.toLowerCase() ? cleanTitle : domain;
}

function isSafeFaviconUrl(url: string | null | undefined): url is string {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export function WebsiteLogo({ domain, faviconUrl, size = 'md' }: Pick<WebsiteIdentityProps, 'domain' | 'faviconUrl' | 'size'>) {
  const [failed, setFailed] = useState(false);
  const classes = sizeClasses[size].logo;
  const initial = domain.replace(/^www\./i, '').charAt(0).toUpperCase() || '?';

  if (isSafeFaviconUrl(faviconUrl) && !failed) {
    return <img src={faviconUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-slate-800/70 ${classes}`} />;
  }

  return <span aria-hidden="true" className={`site-logo-fallback grid shrink-0 place-items-center rounded-lg bg-indigo-500/15 font-semibold text-indigo-300 ${classes}`}>{initial}</span>;
}

export function WebsiteIdentity({ domain, title, faviconUrl, size = 'md', showDomain = true, className = '' }: WebsiteIdentityProps) {
  const classes = sizeClasses[size];
  const name = displayWebsiteName(domain, title);

  return <div className={`flex min-w-0 items-center gap-2.5 ${className}`} title={domain}>
    <WebsiteLogo domain={domain} faviconUrl={faviconUrl} size={size} />
    <div className="min-w-0">
      <p className={`truncate font-medium text-slate-200 ${classes.primary}`}>{name}</p>
      {showDomain && name !== domain && <p className={`truncate text-slate-500 ${classes.secondary}`}>{domain}</p>}
    </div>
  </div>;
}
