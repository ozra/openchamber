import type { I18nKey, I18nParams } from '@/lib/i18n/store';
import type { useConfigStore } from '@/stores/useConfigStore';
import { trackerPresentation } from '@/lib/trackers/presentation';
import type { TrackerDescriptor } from '@/lib/trackers/types';
import type { ChangeRequestTerm, SourceControlProviderDescriptor } from '@/lib/source-control/providers/descriptor';
import type { SettingsPageSlug, SettingsRuntimeContext } from './metadata';
import { getSettingsPageMeta } from './metadata';
import { GENERAL_SEARCH_ITEMS } from './search-general';
import { CHAT_AND_SESSION_SEARCH_ITEMS } from './search-chat-and-sessions';
import { FEATURE_PAGE_SEARCH_ITEMS } from './search-feature-pages';

type SettingsSearchTitle =
  | { titleKey: I18nKey; titleParams?: I18nParams; literalTitle?: never }
  | { literalTitle: string; titleKey?: never; titleParams?: never };

export type SettingsSearchItem = SettingsSearchTitle & {
  id: string;
  page: SettingsPageSlug;
  descriptionKey?: I18nKey;
  descriptionParams?: I18nParams;
  keywords?: string[];
  isAvailable?: (ctx: SettingsSearchAvailabilityContext) => boolean;
};

export type SettingsSearchResult = SettingsSearchItem & {
  title: string;
  description: string | null;
  pageTitle: string;
};

export interface SettingsSearchAvailabilityContext extends SettingsRuntimeContext {
  voiceSettings?: Pick<ReturnType<typeof useConfigStore.getState>,
    'showMessageTTSButtons' | 'autoReadAloudEnabled' | 'voiceProvider' | 'dictationEnabled' | 'sttProvider'>;
  isMobile: boolean;
  isDesktopLocalOrigin: boolean;
  isMac: boolean;
  isWindows: boolean;
  isLinux: boolean;
}

export { shortcutSearchItemId } from './search-feature-pages';

const SETTINGS_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  ...GENERAL_SEARCH_ITEMS,
  ...CHAT_AND_SESSION_SEARCH_ITEMS,
  ...FEATURE_PAGE_SEARCH_ITEMS,
];

export const SETTINGS_ANCHOR_PAGES: ReadonlyMap<string, SettingsPageSlug> = new Map(
  SETTINGS_SEARCH_ITEMS.map((item) => [item.id, item.page] as const),
);

export const getAvailableSettingsAnchorPages = (ctx: SettingsSearchAvailabilityContext): ReadonlyMap<string, SettingsPageSlug> => new Map(
  SETTINGS_SEARCH_ITEMS.filter((item) => isSettingsAnchorAvailable(item.id, ctx)).map((item) => [item.id, item.page] as const),
);

const SETTINGS_SEARCH_ITEMS_BY_ID = new Map(SETTINGS_SEARCH_ITEMS.map((item) => [item.id, item] as const));

export const isSettingsAnchorAvailable = (anchorId: string, ctx: SettingsSearchAvailabilityContext): boolean => {
  const item = SETTINGS_SEARCH_ITEMS_BY_ID.get(anchorId);
  if (!item) return false;
  const page = getSettingsPageMeta(item.page);
  return Boolean(page) && (!page?.isAvailable || page.isAvailable(ctx)) && (!item.isAvailable || item.isAvailable(ctx));
};

interface BuildSettingsSearchResultsOptions {
  query: string;
  runtimeCtx: SettingsSearchAvailabilityContext;
  visiblePageSlugs?: SettingsPageSlug[];
  t: (key: I18nKey, params?: I18nParams) => string;
  getPageTitle: (slug: SettingsPageSlug) => string;
  trackers?: readonly TrackerDescriptor[];
  sourceControlProviders?: readonly SourceControlProviderDescriptor[];
}

const CHANGE_REQUEST_SEARCH_NOUNS = {
  pullRequest: ['pull request', 'pr', 'issues'],
  mergeRequest: ['merge request', 'mr', 'issues'],
  change: ['change', 'code review', 'patchset'],
} satisfies Record<ChangeRequestTerm, string[]>;

function sourceControlSearchItems(providers: readonly SourceControlProviderDescriptor[]): SettingsSearchItem[] {
  const notInVSCode = (ctx: SettingsSearchAvailabilityContext) => !ctx.isVSCode;
  return providers.flatMap((descriptor) => {
    const term = descriptor.terminology.changeRequest;
    const id = `integrations.source-control.${descriptor.id}`;
    const params = { provider: descriptor.label };
    const keywords = [
      descriptor.id,
      descriptor.label.toLowerCase(),
      ...CHANGE_REQUEST_SEARCH_NOUNS[term],
      'account',
      'token',
      ...(descriptor.auth.cliName ? [descriptor.auth.cliName] : []),
    ];
    return [
      {
        id,
        page: 'integrations',
        literalTitle: descriptor.label,
        descriptionKey: `settings.sourceControl.provider.description.${term}`,
        descriptionParams: params,
        keywords,
        isAvailable: notInVSCode,
      },
      {
        id: `${id}.connect`,
        page: 'integrations',
        titleKey: 'settings.sourceControl.actions.connect',
        titleParams: params,
        keywords: [...keywords, 'connect', 'add account', 'instance', 'oauth', 'pat'],
        isAvailable: notInVSCode,
      },
    ];
  });
}

function trackerSearchItems(trackers: readonly TrackerDescriptor[]): SettingsSearchItem[] {
  const notInVSCode = (ctx: SettingsSearchAvailabilityContext) => !ctx.isVSCode;
  return trackers.flatMap((descriptor) => {
    const search = trackerPresentation(descriptor.id).settingsSearch;
    if (!search) return [];
    const id = `integrations.${descriptor.id}`;
    const items: SettingsSearchItem[] = [
      { id, page: 'integrations', titleKey: search.title, descriptionKey: search.description, keywords: search.keywords, isAvailable: notInVSCode },
    ];
    if (descriptor.capabilities.multipleAccounts) {
      items.push({
        id: `${id}.add-workspace`,
        page: 'integrations',
        titleKey: search.addAccount.title,
        descriptionKey: search.description,
        keywords: search.addAccount.keywords,
        isAvailable: notInVSCode,
      });
    }
    if (descriptor.capabilities.projectMapping) {
      items.push({
        id: `${id}.mapping`,
        page: 'integrations',
        titleKey: search.mapping.title,
        descriptionKey: search.mapping.description,
        keywords: search.mapping.keywords,
        isAvailable: notInVSCode,
      });
    }
    return items;
  });
}

function normalizeSearchText(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function buildSettingsSearchResults({
  query,
  runtimeCtx,
  visiblePageSlugs,
  t,
  getPageTitle,
  trackers = [],
  sourceControlProviders = [],
}: BuildSettingsSearchResultsOptions): SettingsSearchResult[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return [];
  }

  const allowedPages = visiblePageSlugs ? new Set<SettingsPageSlug>(visiblePageSlugs) : null;
  const terms = normalizedQuery.split(/\s+/).filter(Boolean);

  return [
    ...SETTINGS_SEARCH_ITEMS,
    ...sourceControlSearchItems(sourceControlProviders),
    ...trackerSearchItems(trackers),
  ].flatMap((item) => {
    if (allowedPages && !allowedPages.has(item.page)) {
      return [];
    }

    const pageMeta = getSettingsPageMeta(item.page);
    if (!pageMeta || (pageMeta.isAvailable && !pageMeta.isAvailable(runtimeCtx)) || (item.isAvailable && !item.isAvailable(runtimeCtx))) {
      return [];
    }

    const title = item.literalTitle !== undefined ? item.literalTitle : t(item.titleKey, item.titleParams);
    const description = item.descriptionKey ? t(item.descriptionKey, item.descriptionParams) : null;
    const haystack = normalizeSearchText([
      title,
      description,
      getPageTitle(item.page),
      ...(item.keywords ?? []),
    ].filter(Boolean).join(' '));

    if (!terms.every((term) => haystack.includes(term))) {
      return [];
    }

    return [{
      ...item,
      title,
      description,
      pageTitle: getPageTitle(item.page),
    }];
  });
}
