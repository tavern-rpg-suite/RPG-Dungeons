import { saveSettingsDebounced, characters, name1, setExtensionPrompt, extension_prompt_types, extension_prompt_roles } from '../../../../script.js';
import { extension_settings, getContext } from '../../../extensions.js';
import { hasLocale, resolveLang, translate } from './locales/i18n.js';
import {
    MODULE_NAME, PROMPT_KEY, IMG_DEF, defaults,
    GEN_RU, GEN_EN, AGE_BANDS, FOENAMES_RU,
} from './constants.js';

export function T(ru) { return translate(settings && settings.uiLang, ru); }
// группировка разрядов идёт за языком интерфейса, а не прибита к русской
export function numLocale() { return resolveLang(settings && settings.uiLang) === 'ru' ? 'ru-RU' : 'en-US'; }

export const settings = {};
/* ui.who — чей сон открыт сейчас. Имеет значение только в групповом чате: профили
   и так разложены по имени персонажа, но heroCard() в группе всегда брал первого
   участника, и до снов остальных было не дотянуться. Живёт в памяти, не сохраняется,
   сбрасывается на смене чата: это «куда я сейчас смотрю», а не настройка. */
export const ui = { mode: 'nora', profileKey: '', busy: false, gview: 'banner', gres: null, gflip: 0, dcur: '', dtab: 'obzor', cardMode: 'wpp', who: '', skillFor: null };
export const tokenUse = { calls: 0, prompt: 0, completion: 0, failed: 0, retried: 0 };
export const rt = {
    run: null,             // live run state (never persisted mid-step)
    imgDirty: new Map(),   // ключ -> dataURL, ждут записи в IndexedDB
    currentAbort: null,
    cancelledByUser: false,
    heroForgeTried: false,
    heroForgeState: '',    // '' | 'busy' | 'fail' | 'nokey'
    shellPos: null,        // {x,y} — держится до перезагрузки страницы
    lastScreen: '',
    stopBarEl: null,
    imgAbort: null,
    imgCancelled: false,
    comfyInfoCache: null,
    drawQueue: null,
    drawCancel: false,     // выставляется кнопкой «Остановить»: очередь завершится после текущей картинки
    splashQ: [],
    splashing: false,
    WI: null,
    F: null,               // состояние боя
};
export const hooks = {
    render: null,
    renderStopBar: null,
    paintUsage: null,
    openHub: null,
    closeHub: null,
};

/* ---------- settings ---------- */
export function loadSettings() {
    if (!extension_settings[MODULE_NAME]) extension_settings[MODULE_NAME] = {};
    const loaded = Object.assign({}, defaults, extension_settings[MODULE_NAME]);
    Object.keys(settings).forEach(k => delete settings[k]);
    Object.assign(settings, loaded);
    if (!settings.profiles || typeof settings.profiles !== 'object') settings.profiles = {};
    /* Лечим профили, сохранённые прежними версиями с застрявшим «занят»: иначе
       расширение так и осталось бы заблокированным после обновления. */
    for (const p of Object.values(settings.profiles)) {
        for (const o of [...(p.heroes || []), ...(p.artifacts || [])]) { delete o.imgBusy; delete o.imgErr; }
    }
    /* heal NaN that a cleared number field may have saved earlier.
       BUG FIX (аудит 2026-10, класс 2.4): лечилась только температура. retries и
       timeoutSec оставались как есть, а в callAI стоит `settings.retries ?? 2` —
       `??` ловит null и undefined, но НЕ NaN. С NaN число попыток само становится
       NaN, цикл запросов не выполняется ни разу, и расширение отвечает «ИИ не
       ответил» на каждую кнопку, не отправив ни одного запроса. Само не чинилось,
       потому что любое сравнение с NaN ложно. */
    for (const [k, d] of [['temperature', 0.9], ['retries', 2], ['timeoutSec', 120]]) {
        if (!Number.isFinite(settings[k])) settings[k] = d;
    }
    // один язык на всё, пока явно не попросили обратного
    if (!settings.splitLang) settings.language = hasLocale(settings.uiLang) ? settings.uiLang : 'en';
}
/* ============================================================
   КАРТИНКИ ЖИВУТ ОТДЕЛЬНО ОТ НАСТРОЕК
   Портрет — это base64 на сотни килобайт. Их до двенадцати на профиль, профиль свой
   у каждого персонажа, а SillyTavern переписывает весь объект настроек при каждом
   сохранении — то есть при каждом клике в панели. Десять персонажей с портретами
   превращали settings.json в многомегабайтный файл, который пишется заново постоянно.

   Байты уезжают в IndexedDB (localforage, он уже есть в таверне), в настройках
   остаётся только ключ. Поля h.img/a.img в памяти не меняются, поэтому ни один из
   тридцати мест отрисовки трогать не пришлось: подмена происходит на записи и
   обратная подстановка на чтении.
   ============================================================ */
export function imgStore() {
    try { return globalThis.SillyTavern?.libs?.localforage ?? globalThis.localforage ?? null; }
    catch (e) { return null; }
}
export const imgKeyFor = (pk, id) => `rdg_img:${pk}:${id}`;

/* Копия настроек, в которой вместо картинок стоят ключи. Сами объекты профиля не
   меняются — иначе портрет пропал бы с экрана в момент сохранения. */
export function settingsForDisk() {
    // Снимать транзиентные флаги надо всегда, даже когда картинки унести некуда:
    // без этого «занят» уходил на диск на любой сборке без IndexedDB — а это и есть
    // та самая вечная блокировка.
    const store = imgStore();
    const out = Object.assign({}, settings, { profiles: {} });
    for (const [pk, p] of Object.entries(settings.profiles || {})) {
        /* imgBusy — состояние текущей секунды, а не свойство героя. Но живёт оно на
           объекте, который сохраняется, поэтому любое постороннее сохранение во время
           рисования записывало «занят» на диск. После перезагрузки anyBusy() оставался
           истинным навсегда, и расширение на всё отвечало «ИИ занят этим кастом» —
           при том что не работало ничего. Транзиентные флаги на диск не уходят. */
        const strip = (arr) => (arr || []).map(o => {
            const hasImg = typeof o?.img === 'string' && o.img.startsWith('data:');
            const move = hasImg && !!store;        // без хранилища картинка остаётся на месте
            if (!move && !o?.imgBusy && !o?.imgErr) return o;
            const { imgBusy, imgErr, ...rest } = o;
            if (!move) return rest;                // флаг снят, картинка осталась в настройках
            const key = imgKeyFor(pk, o.id);
            rt.imgDirty.set(key, rest.img);
            delete rest.img;
            return { ...rest, imgKey: key };
        });
        out.profiles[pk] = Object.assign({}, p, { heroes: strip(p.heroes), artifacts: strip(p.artifacts) });
    }
    return out;
}
export async function flushImages() {
    const store = imgStore();
    if (!store || !rt.imgDirty.size) return;
    const batch = rt.imgDirty; rt.imgDirty = new Map();
    for (const [k, v] of batch) {
        try { await store.setItem(k, v); }
        catch (e) { console.warn('[Dungeons] картинка не легла в хранилище', e); }
    }
}
/* Обратная подстановка при загрузке. Асинхронная, поэтому панель сначала появляется
   без портретов и дорисовывает их — это заметно лучше, чем ждать базу перед стартом. */
export async function hydrateImages() {
    const store = imgStore();
    if (!store) return 0;
    let n = 0;
    for (const p of Object.values(settings.profiles || {})) {
        for (const o of [...(p.heroes || []), ...(p.artifacts || [])]) {
            if (o.img || !o.imgKey) continue;
            try {
                const data = await store.getItem(o.imgKey);
                if (data) { o.img = data; n++; }
            } catch (e) { /* пропала — просто нет портрета */ }
        }
    }
    return n;
}

export function saveSettings(immediate) {
    extension_settings[MODULE_NAME] = settingsForDisk();
    /* BUG FIX (аудит 2026-10, класс 2.6): settingsForDisk() выносит байты картинки в
       imgDirty и оставляет в настройках ТОЛЬКО ключ на неё. Запись блоба в IndexedDB
       асинхронная, а settings.json писался немедленно — то есть ключ уезжал на диск
       раньше самой картинки. F5 в этот зазор (несколько миллисекунд) оставлял ссылку
       на пустое место: hydrateImages ничего не находит, портрет не возвращается
       никогда. Теперь ключ уходит на диск только после блоба; когда картинок нет —
       а это почти каждое сохранение — всё остаётся синхронным, как было. */
    const pendingImgs = rt.imgDirty.size;
    const wrote = flushImages();
    if (typeof saveSettingsDebounced === 'function') saveSettingsDebounced();
    if (!immediate) return;
    // discrete, hard-won things (loot, an upgrade, a finished run) must survive an
    // instant F5 — the debounced write alone loses them inside its ~1s window
    const commit = () => { try { getContext().saveSettings?.(); } catch (e) { } };
    if (!pendingImgs) commit();
    else wrote.then(commit, commit);
}


/* ---------- helpers ---------- */
export function esc(x) {
    return String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function clip(x, n) { return String(x || '').replace(/\s+/g, ' ').trim().slice(0, n); }
// BUG FIX (opt. audit): response_format:json_object guarantees valid JSON, not
// meaningful content — a smaller/local model can return {"name": -1} or {"name":"null"}
// and it parses just fine. Used at the few identity fields (hero/artifact/dungeon
// name) where a junk value would be the most visible: a companion literally called "-1".
export function isJunkText(v) {
    if (v == null) return true;
    if (typeof v === 'number' || typeof v === 'boolean') return true;
    const s = String(v).trim();
    if (!s) return true;
    if (/^-?\d+([.,]\d+)?$/.test(s)) return true;              // "-1", "0", "42"
    if (/^(null|undefined|nan|none|n\/a|error)$/i.test(s)) return true;
    return false;
}
export function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
export function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* BUG FIX (аудит 2026-10, класс 2.5 / шпаргалка §5): имена спутников и реликвий
   приходят от модели, и экранировать их перед выводом обязательно — иначе кавычка
   или тег разъезжают вёрстку. Но toastr печатает сообщение КАК ТЕКСТ, и человек
   видел «Ключ матери» как `Ключ матери&#39;` — сущности уже никто не раскрывает.

   Раскодируем на самом выходе, непосредственно перед toastr. Угловые скобки
   (`&lt;`/`&gt;`) НЕ раскодируем намеренно: если в чьей-то сборке toastr всё-таки
   рендерит HTML, присланный моделью `<b>` не должен ожить. `&amp;` — последним,
   иначе амперсанды остальных сущностей вернулись бы обратно. */
export function unesc(v) {
    return String(v ?? '')
        .replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&#x2F;/gi, '/')
        .replace(/&amp;/g, '&');
}
export function toast(kind, msg) { try { toastr[kind](unesc(esc(msg))); } catch (e) { } }
export function genLang() { return settings.language === 'en' ? 'English' : 'Russian'; }

/* ---------- who are we playing with ---------- */
/* Все участники группового чата, в порядке самой группы. В сольном чате — один
   текущий персонаж. Из этого списка строится полоска «чей сон» в шапке. */
export function groupCast() {
    try {
        const ctx = getContext();
        if (!ctx.groupId) {
            const ch = (ctx.characterId !== undefined) ? characters[ctx.characterId] : null;
            return ch ? [ch] : [];
        }
        const g = (ctx.groups || []).find(x => String(x.id) === String(ctx.groupId));
        const out = [];
        const seen = new Set();
        for (const m of (g?.members || [])) {
            const ch = characters.find(c => c.avatar === m) || characters.find(c => c.name === m);
            if (ch && ch.name && !seen.has(ch.name)) { seen.add(ch.name); out.push(ch); }
        }
        return out;
    } catch (e) { return []; }
}
export function heroCard() {
    try {
        const ctx = getContext();
        if (ctx.groupId) {
            /* Нора — это сон ПЕРСОНАЖА, и у каждого он свой: свои норы, свои спутники,
               своя добыча. В группе раньше был доступен только сон первого участника,
               а остальные лежали в настройках и были недосягаемы. Теперь выбранный
               участник решает, в чей сон мы смотрим; ui.who пустой — по-прежнему первый. */
            const cast = groupCast();
            if (!cast.length) return null;
            return (ui.who && cast.find(c => c.name === ui.who)) || cast[0];
        }
        if (ctx.characterId !== undefined && characters[ctx.characterId]) return characters[ctx.characterId];
    } catch (e) { }
    return null;
}
/* Что сейчас мешает уйти в чужой сон: живой заход, бой, запрос к ИИ или очередь
   картинок. Молча подменять персонажа под всем этим нельзя — промах мышкой стёр бы
   заход, а ответ ИИ лёг бы уже не туда. */
export function switchBlocker() {
    if (rt.run) return T('Сначала закончи заход — из норы так не уходят.');
    if (rt.F) return T('Идёт бой — сначала он закончится.');
    if (ui.busy || rt.drawQueue) return T('ИИ сейчас занят — дождись ответа.');
    const p = settings.profiles && settings.profiles[profileKey()];
    if (p && anyBusy(p)) return T('ИИ сейчас занят этим персонажем — дождись ответа.');
    return '';
}
export function switchWho(name) {
    if (!name || name === profileKey()) return;
    const why = switchBlocker();
    if (why) { toast('info', why); return; }
    ui.who = name;
    // новый сон — новый экран: прежние вкладки, досье и результаты Призыва не его
    ui.mode = 'nora'; ui.gview = 'banner'; ui.gres = null; ui.gflip = 0;
    ui.dcur = ''; ui.dtab = 'obzor'; ui.cardMode = 'wpp'; ui.skillFor = null;
    rt.heroForgeTried = false; rt.heroForgeState = '';
    chapterTried.clear();
    ui.profileKey = profileKey();
    hooks.render();
}
export function profileKey() {
    const ch = heroCard();
    return ch && ch.name ? ch.name : '';
}
export function cardText() {
    const ch = heroCard();
    if (!ch) return '';
    return clip([ch.description, ch.personality, ch.scenario].filter(Boolean).join('\n'), 2200);
}

/* ---------- profile (per character) ---------- */
export function freshProfile() {
    return {
        v: 1, forged: false, setting: '',
        artifacts: [], dungeons: [],
        shards: 0, mats: 0, tickets: 0,
        heroes: [], team: [],           // gacha companions + chosen party
        pity5: 0, pity4: 0,             // gacha pity counters
        cleared: {},          // dungeonId -> deepest step reached
        memory: {},           // dungeonId -> что именно здесь уже случалось (см. rememberRun)
        runs: 0, log: []      // short summaries, fed back to the story AI
    };
}
export function profile() {
    const k = profileKey();
    if (!k) return null;
    if (!settings.profiles[k] || typeof settings.profiles[k] !== 'object') settings.profiles[k] = freshProfile();
    const p = settings.profiles[k];
    // shape guards — a half-written profile must never crash a render
    if (!Array.isArray(p.artifacts)) p.artifacts = [];
    if (!settings.images) settings.images = { ...IMG_DEF };
    for (const k4 in IMG_DEF) if (settings.images[k4] === undefined) settings.images[k4] = IMG_DEF[k4];
    if (!Array.isArray(p.heroes)) p.heroes = [];
    if (!Array.isArray(p.team)) p.team = [];
    for (const k3 of ['pity5', 'pity4']) if (!Number.isFinite(p[k3])) p[k3] = 0;
    if (!Array.isArray(p.dungeons)) p.dungeons = [];
    if (!Array.isArray(p.log)) p.log = [];
    if (!p.cleared || typeof p.cleared !== 'object') p.cleared = {};
    if (!p.memory || typeof p.memory !== 'object') p.memory = {};
    for (const k2 of ['shards', 'mats', 'tickets', 'runs']) if (!Number.isFinite(p[k2])) p[k2] = 0;
    return p;
}
export function artById(p, id) { return p.artifacts.find(a => a.id === id) || null; }
export function artPower(p) { return p.artifacts.reduce((s, a) => s + (a.lvl || 0), 0); }

/* ---------- companions (the gacha cast) ---------- */

export function heroById(p, id) { return (p.heroes || []).find(h => h.id === id) || null; }
/* BUG FIX (audit 2026-09): the GM debug panel's wipe/unlock/awaken/maxart buttons and
   "Перековать мир" replaced p.heroes/p.artifacts wholesale with no check at all —
   including while an AI call for one specific hero (regen chapters, draw portrait,
   full card, look) was still in flight. That call captures its hero object BEFORE
   its await and writes into it AFTER; if the array was replaced in between, the
   write lands on an orphaned object, is silently lost, and a false "success" toast
   still fires. ui.busy covers the text-generation calls; imgBusy is separate and
   per-item, so it needs checking too.
   Fix: destructive actions ask this first and refuse (with a toast) instead of
   racing an in-flight call. */
export function anyBusy(p) {
    return !!ui.busy || (p.heroes || []).some(h => h.imgBusy) || (p.artifacts || []).some(a => a.imgBusy);
}

export function canonLine(h, lang) {
    const c = h.canon || {};
    const en = lang === 'en';
    const g = en ? (GEN_EN[h.gender] || '') : (GEN_RU[h.gender] || '');
    /* c.skin стоит сразу после пола и возраста: генераторы картинок заметно сильнее
       держат то, что стоит в начале промпта. Раньше поля не было вовсе, и внешность
       человека модель придумывала сама — портрет не совпадал ни с именем, ни с лором. */
    const bits = [g, h.age ? (en ? `age ${h.age}` : `${T('возраст')} ${h.age}`) : '', c.skin, c.hair, c.eyes, c.body, c.clothes, h.look]
        .map(x => String(x || '').trim()).filter(Boolean);
    return bits.join(', ');
}
export function heroPower(h) { return (h.rar || 4) * 50 + (h.awaken || 0) * 15; }
export function teamPower(p) {
    return (p.team || []).reduce((s, id) => { const h = heroById(p, id); return h && h.unlocked ? s + (h.rar || 4) + (h.awaken || 0) : s; }, 0);
}


export function ageBand() { return AGE_BANDS[settings.ageBand] || AGE_BANDS['18-32']; }
export function castMode() { return ['mixed', 'otome', 'galge'].includes(settings.cast) ? settings.cast : 'mixed'; }
export function castRule() {
    const [lo, hi] = ageBand();
    const age = `AGE — a hard rule: every companion is an adult, between ${lo} and ${hi} years old, and the "age" field must say so in ${genLang()}. Never write a teenager, a child or a pupil below university age; if the hero's own world is a school, make them final-year students of ${lo}+, teachers, staff, graduates or outsiders. Never write anyone over ${hi} either. The "canon" body description must read as that age.`;
    const m = castMode();
    if (m === 'otome') {
        return `${age}
THE CAST — a hard rule: ALL SIX companions are MEN. Every "gender" field is "male", every name is a man's name in that culture, and every "canon" description is of a man. This is an otome cast: they are written as the romantic leads of this story — striking, distinct from one another, each handsome in his own way (the cold one, the warm one, the dangerous one, the gentle one, and so on), and each with a real inner life rather than a type. Whatever role the artifact implies, cast a MAN in it: a fox spirit becomes a male kitsune, a shrine keeper becomes a male priest, a nurse becomes a male medic. Keep the role, change who fills it.`;
    }
    if (m === 'galge') {
        return `${age}
THE CAST — a hard rule: ALL SIX companions are WOMEN. Every "gender" field is "female", every name is a woman's name in that culture, and every "canon" description is of a woman. They are written as the romantic leads of this story — striking, clearly distinct from one another, each beautiful in her own way, and each with a real inner life rather than a type. Whatever role the artifact implies, cast a WOMAN in it. Keep the role, change who fills it.`;
    }
    return `${age}
THE CAST: mix them freely — different genders, different ages inside the band above, different walks of life. Do not make them all the same kind of person.`;
}
/* Свободные пожелания автора истории. Ставятся в промпт ПОСЛЕДНИМИ и объявлены
   главнее всего остального: догадка модели о мире проигрывает тому, что человек
   написал про свой мир прямо. */
export function castNotesRule() {
    const t = String(settings.castNotes || '').trim();
    if (!t) return '';
    return `\nTHE AUTHOR'S OWN INSTRUCTIONS FOR THIS CAST. These come from the person whose story this is. They outrank every guess you would otherwise make about the setting, the look or the names of these people, and they outrank the general rules above wherever the two disagree. Follow them exactly, and make sure the "canon" fields and the names reflect them:\n${clip(t, 700)}\n`;
}
/* Страховка на случай, если модель инструкцию проигнорирует: правим сами данные.
   Возраст приходит строкой («17 лет», «—»), поэтому вытаскиваем число. */
export function fixAge(raw) {
    const [lo, hi] = ageBand();
    const s = String(raw || '').trim();
    const m = s.match(/\d{1,3}/);
    if (!m) return s.slice(0, 30);
    let n = parseInt(m[0], 10);
    if (!Number.isFinite(n)) return s.slice(0, 30);
    const fixed = Math.max(lo, Math.min(hi, n));
    return fixed === n ? s.slice(0, 30) : s.replace(m[0], String(fixed)).slice(0, 30);
}
export function fixGender(raw) {
    const g = ['female', 'male', 'nonbinary'].includes(String(raw || '').toLowerCase()) ? String(raw).toLowerCase() : '';
    const m = castMode();
    if (m === 'otome') return 'male';
    if (m === 'galge') return 'female';
    return g;
}


/* ---------- telling the story AI about the dives ---------- */
// Инъекция в промпт основного чата убрана: нора — это сон, ей незачем
// диктовать что-то модели чата. Функция осталась только чтобы стереть
// вставку, оставшуюся в настройках у тех, кто обновился с прошлых версий.
export function clearInjection() {
    try { setExtensionPrompt(PROMPT_KEY, '', extension_prompt_types.IN_CHAT, 0, false, extension_prompt_roles.SYSTEM); } catch (e) { }
}


export function inChat() {
    try { return !!getContext().chatId; } catch (e) { return false; }
}

export function foeName(i) { return T(FOENAMES_RU[i % FOENAMES_RU.length]); }

export function fillMacros(t) {
    const s = String(t || '');
    if (!s.includes('{{')) return s;
    // у таверны есть свой разборщик макросов — он знает и остальные, не только эти два
    try {
        const sp = getContext()?.substituteParams;
        if (typeof sp === 'function') return sp(s);
    } catch (e) { /* старая сборка — ниже простая замена */ }
    const me = name1 || T('Ты');
    const ch = (getContext()?.name2) || '';
    return s.replace(/\{\{user\}\}/gi, me).replace(/\{\{char\}\}/gi, ch || T('он'));
}

export function paras(t) {
    return String(fillMacros(t) || '').split(/\n{2,}|\n/).map(s => s.trim()).filter(Boolean)
        .map(s => `<p>${esc(s)}</p>`).join('');
}

export const chapterTried = new Set();
