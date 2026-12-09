/** Gives a component spec a deterministic initial locale and restores browser state afterwards. */
export function isolateTestLanguage(language: 'fr' | 'en'): void {
  let previousPreference: string | null = null;
  let previousDocumentLanguage = '';

  beforeEach(() => {
    previousPreference = localStorage.getItem('portfolio-language');
    previousDocumentLanguage = document.documentElement.lang;
    localStorage.setItem('portfolio-language', language);
    document.documentElement.lang = language;
  });

  afterEach(() => {
    if (previousPreference === null) localStorage.removeItem('portfolio-language');
    else localStorage.setItem('portfolio-language', previousPreference);
    document.documentElement.lang = previousDocumentLanguage;
  });
}
