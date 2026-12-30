import { de } from './de';
import { en } from './en';
import type { TranslationKey } from './en';

export type Language = 'de' | 'en';
export type { TranslationKey } from './en';

const LANGUAGE_KEY = 'subway-runner-language';
const messages: Record<Language, Record<TranslationKey, string>> = { de, en };

/** Browser-language detection, persistent language choice, and DOM translations. */
export class I18n {
  private language: Language;

  constructor() {
    this.language = this.readStoredLanguage() ?? this.detectLanguage();
  }

  get currentLanguage(): Language {
    return this.language;
  }

  t(key: TranslationKey): string {
    return messages[this.language][key];
  }

  toggle(): void {
    this.language = this.language === 'de' ? 'en' : 'de';
    try {
      localStorage.setItem(LANGUAGE_KEY, this.language);
    } catch {
      // The selected language still works when storage is unavailable.
    }
    this.apply();
  }

  apply(): void {
    document.documentElement.lang = this.language;
    document.title = this.t('pageTitle');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', this.t('pageDescription'));

    document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((element) => {
      const key = element.dataset.i18n as TranslationKey | undefined;
      if (key) {
        element.textContent = this.t(key);
      }
    });

    document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((element) => {
      const key = element.dataset.i18nAria as TranslationKey | undefined;
      if (key) {
        element.setAttribute('aria-label', this.t(key));
      }
    });

    document.querySelectorAll<HTMLElement>('[data-language]').forEach((element) => {
      element.classList.toggle('is-active', element.dataset.language === this.language);
    });
  }

  private readStoredLanguage(): Language | null {
    try {
      const stored = localStorage.getItem(LANGUAGE_KEY);
      return stored === 'de' || stored === 'en' ? stored : null;
    } catch {
      return null;
    }
  }

  private detectLanguage(): Language {
    return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('de')
      ? 'de'
      : 'en';
  }
}
