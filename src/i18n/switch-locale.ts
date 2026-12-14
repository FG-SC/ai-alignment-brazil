import {routing, type AppLocale} from './routing';

type PathnameEntry = string | Partial<Record<AppLocale, string>>;

function templateFor(entry: PathnameEntry, locale: AppLocale) {
  if (typeof entry === 'string') return entry;
  return entry[locale] ?? entry[routing.defaultLocale] ?? '/';
}

function templateMatches(template: string, path: string) {
  const templateSegments = template.split('/').filter(Boolean);
  const pathSegments = path.split('/').filter(Boolean);
  if (templateSegments.length !== pathSegments.length) return null;

  const params: Record<string, string> = {};
  for (let index = 0; index < templateSegments.length; index += 1) {
    const templateSegment = templateSegments[index];
    const pathSegment = pathSegments[index];
    const dynamic = templateSegment.match(/^\[([^.[\]]+)\]$/);
    if (dynamic) {
      try {
        params[dynamic[1]] = decodeURIComponent(pathSegment);
      } catch {
        params[dynamic[1]] = pathSegment;
      }
    } else if (templateSegment !== pathSegment) {
      return null;
    }
  }
  return params;
}

function fillTemplate(template: string, params: Record<string, string>) {
  return template.replace(/\[([^.[\]]+)\]/g, (_match, name: string) => {
    return encodeURIComponent(params[name] ?? '');
  });
}

/**
 * Given a localized public pathname, find the equivalent pathname in another
 * locale. Used by the header language switch so readers stay on the same page.
 */
export function switchLocalePath(
  rawPathname: string,
  fromLocale: AppLocale,
  toLocale: AppLocale,
) {
  const pathname = (rawPathname.split(/[?#]/)[0] || '/').replace(/\/+$/, '') || '/';
  let base = pathname;

  // localePrefix: 'as-needed' means only non-default locales carry a prefix,
  // but handle every configured locale defensively.
  for (const locale of routing.locales) {
    if (base === `/${locale}`) {
      base = '/';
      break;
    }
    if (base.startsWith(`/${locale}/`)) {
      base = `/${base.slice(locale.length + 2)}`;
      break;
    }
  }

  const pathnames = routing.pathnames as Record<string, PathnameEntry>;
  const entries = Object.values(pathnames).sort((a, b) => {
    const aTemplate = templateFor(a, fromLocale);
    const bTemplate = templateFor(b, fromLocale);
    const aDynamic = aTemplate.includes('[');
    const bDynamic = bTemplate.includes('[');
    if (aDynamic !== bDynamic) return aDynamic ? 1 : -1;
    return bTemplate.split('/').length - aTemplate.split('/').length;
  });

  for (const entry of entries) {
    const fromTemplate = templateFor(entry, fromLocale);
    const params = templateMatches(fromTemplate, base);
    if (!params) continue;

    const toTemplate = templateFor(entry, toLocale);
    const localized = fillTemplate(toTemplate, params);
    if (toLocale === routing.defaultLocale) return localized || '/';
    return localized === '/' ? `/${toLocale}` : `/${toLocale}${localized}`;
  }

  // Unknown paths (e.g. a future route missing from the routing map) fall back
  // to the localized home page instead of producing a mixed-language URL.
  return toLocale === routing.defaultLocale ? '/' : `/${toLocale}`;
}
