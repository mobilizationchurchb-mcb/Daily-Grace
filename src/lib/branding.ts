export const DEFAULT_APP_NAME = 'Daily Grace Devotional';
export const DEFAULT_CHURCH_NAME = 'Daily Grace Christian Fellowship';
export const DEFAULT_APP_LOGO = '/src/assets/images/app_icon_logo_1798253480776.jpg';
export const DEFAULT_CHURCH_LOGO = '/src/assets/images/church_emblem_logo_1798253480925.jpg';

export function resolveAppLogo(src?: string | null): string {
  return src && src.trim() ? src : DEFAULT_APP_LOGO;
}

export function resolveChurchLogo(src?: string | null): string {
  return src && src.trim() ? src : DEFAULT_CHURCH_LOGO;
}

export function syncBrowserBranding(appName?: string | null, appLogo?: string | null): void {
  if (typeof document === 'undefined') return;
  if (appName && appName.trim()) {
    document.title = appName.trim();
  }
  const href = resolveAppLogo(appLogo);
  const iconLink = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
  if (iconLink) {
    iconLink.href = href;
  }
  const appleLink = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
  if (appleLink) {
    appleLink.href = href;
  }
}
