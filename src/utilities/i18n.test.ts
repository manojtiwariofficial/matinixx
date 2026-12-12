import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_LANGUAGES, getLanguageOption, resolveLanguageCode, translate } from './i18n';

test('resolveLanguageCode normalizes ISO codes, BCP-47 tags, catalog names, and native names', () => {
  assert.equal(resolveLanguageCode('en'), 'en');
  assert.equal(resolveLanguageCode('hi'), 'hi');
  assert.equal(resolveLanguageCode('hi-IN'), 'hi');
  assert.equal(resolveLanguageCode('Hindi'), 'hi');
  assert.equal(resolveLanguageCode('हिन्दी'), 'hi');
  assert.equal(resolveLanguageCode('Tamil'), 'ta');
  assert.equal(resolveLanguageCode('te-IN'), 'te');
  assert.equal(resolveLanguageCode('Español'), 'es');
  assert.equal(resolveLanguageCode('unknown-xyz'), 'en');
  assert.equal(resolveLanguageCode(null), 'en');
});

test('translate returns native translations and falls back cleanly to English when key is omitted', () => {
  assert.equal(translate('en', 'hero.watchFreeNow'), 'Watch Free Now');
  assert.equal(translate('hi', 'hero.watchFreeNow'), 'अभी मुफ़्त देखें');
  assert.equal(translate('ta', 'nav.movies'), 'திரைப்படங்கள்');
  assert.equal(translate('te', 'nav.movies'), 'సినిమాలు');
  assert.equal(translate('es', 'hero.watchFreeNow'), 'Ver Gratis Ahora');
  assert.equal(translate('fr', 'nav.home'), 'Accueil');

  // Fallback to English for keys not explicitly overridden in smaller regional dicts
  assert.equal(translate('ml', 'footer.tagline'), translate('en', 'footer.tagline'));
});

test('every language option maps to a valid catalogLanguage and unique code', () => {
  const codes = new Set(APP_LANGUAGES.map((l) => l.code));
  assert.equal(codes.size, APP_LANGUAGES.length);
  for (const lang of APP_LANGUAGES) {
    assert.ok(lang.nativeLabel.length > 0);
    assert.ok(lang.catalogLanguage.length > 0);
    assert.equal(getLanguageOption(lang.code).code, lang.code);
  }
});
