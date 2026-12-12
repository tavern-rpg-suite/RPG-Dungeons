import en from './en.js';
import ru from './ru.js';

export const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'ru', label: 'Русский' },
];

export const I18N = { en, ru };

export function hasLocale(code) {
    return Object.prototype.hasOwnProperty.call(I18N, code);
}

export function resolveLang(code) {
    return hasLocale(code) ? code : 'en';
}

export function langOptionsHtml(selected) {
    return LANGUAGES
        .map(({ code, label }) => `<option value="${code}"${selected === code ? ' selected' : ''}>${label}</option>`)
        .join('');
}

export function translate(langCode, ruKey) {
    const code = resolveLang(langCode);
    if (code === 'ru') return ruKey;
    const loc = I18N[code] || I18N.en;
    if (loc[ruKey] !== undefined) return loc[ruKey];
    if (I18N.en[ruKey] !== undefined) return I18N.en[ruKey];
    return ruKey;
}

export function introHtmlFor(langCode) {
    const loc = I18N[resolveLang(langCode)] || I18N.en;
    return loc.__introHtml || I18N.en.__introHtml || '';
}
