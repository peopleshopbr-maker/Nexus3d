import { DEFAULT_LOCALE, translate } from './translations';
import type { I18nKey, StudioLocale } from './types';

export type HonestLocale = StudioLocale;
export type HonestLabelKey = Extract<
  I18nKey,
  `badge.${string}` | `honest.${string}`
>;

export const DEFAULT_HONEST_LOCALE: HonestLocale = DEFAULT_LOCALE;

export function getHonestLabel(
  key: HonestLabelKey,
  locale: HonestLocale = DEFAULT_HONEST_LOCALE,
): string {
  return translate(key, locale);
}
