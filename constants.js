export const MODULE_NAME = 'rpg_dungeons';
/* Держится рядом с manifest.json и проверяется тестом: раньше номер в панели был
   вписан руками и отстал от манифеста на две версии. */
export const VERSION = '4.9.2';

export const PROMPT_KEY = 'RPG_DUNGEONS';

export const ART_COST = [0, 20, 45, 90, 160, 260, 400];   // shards to reach level 1..6
export const ART_MAX = 6;
/* Колено — сколько сцен пишется за один запрос. Было 10, то есть нора на десять ходов
   целиком писалась ДО первого нажатия: реагировать на твои решения было физически
   нечем. Теперь четыре — и каждое следующее колено знает, что произошло в предыдущем
   (см. fetchLeg). Запросов больше, но каждый короче, и ждать приходится не минуту
   в начале, а понемногу. */
export const LEG = 4;                                      // one AI call generates this many scenes
export const DEPTHS = { 1: 10, 2: 10, 3: 20, 4: 20, 5: 30, 6: 30 };
export const TIER_NAME = { 1: 'ЛЁГКИЙ', 2: 'ЛЁГКИЙ', 3: 'СРЕДНИЙ', 4: 'СРЕДНИЙ', 5: 'ТЯЖЁЛЫЙ', 6: 'ХАРДКОР' };

export const IMG_DEF = {
    enabled: false,
    mode: 'auto',                 // 'auto' | 'openai' | 'openrouter'
    apiUrl: '', apiKey: '', model: '',
    size: '768x1024',             // портрет 3:4
    style: 'modern anime, dramatic rim light, ornate gothic-deco accents,',
    heroTpl: 'Character portrait of {NAME}, {LOOK}. {ROLE}. Style: {STYLE}. Waist-up portrait, single character, looking at viewer, detailed face and eyes, rich fabric detail, dark ornate, A handsome and attractive character, fan service background with subtle gold filigree, {SIZE}, 3:4 aspect ratio, high quality.',
    artTpl: 'A single magical artifact: {NAME} — {DESC}. Style: {STYLE}. Object only, no people, centered on a dark velvet surface, museum lighting, gold filigree frame, intricate detail, {SIZE}, 3:4 aspect ratio.'
};
export const defaults = {
    images: { ...IMG_DEF },
    loreBook: '',
    uiLang: 'en',          // язык интерфейса: en по умолчанию
    autoHeroes: true,      // ковать спутников вместе с миром
    autoArtHeroes: true,   // рисовать портреты спутников
    autoArtRelics: false,  // карточки реликвий — по кнопке: это шесть лишних картинок
                            // на профиль, а видно их заметно реже, чем портреты
    autoCards: false,      // сразу писать полные карты
    autoLore: false,       // сразу отправлять записи в лорбук
    /* Главы пишутся не вместе со всем кастом, а когда спутника открывают. Один общий
       запрос на шесть героев с тридцатью главами — это десятки тысяч токенов за раз,
       самый долгий и самый хрупкий вызов во всём расширении. */
    lazyChapters: true,
    retries: 2,            // повторов при сбое провайдера (не считая первой попытки)
    timeoutSec: 120,
    /* Кого ковать в спутники. mixed — как было: разные люди, пол и возраст по сюжету.
       otome — каст из взрослых мужчин, galge — из взрослых женщин. Нижняя граница
       возраста 18 стоит ВСЕГДА и настройкой не отключается: спутники тут написаны
       как романтические линии (в карточке есть «bond with {{user}}», главы ведут
       к признанию), а ещё генераторы картинок отказываются рисовать по промпту,
       где стоит подростковый возраст, — отсюда и половина «Image API 500». */
    castNotes: '',         // свободные пожелания к касту: мир, эпоха, внешность, что угодно.
                            // Уходит в промпт ковки как есть и имеет приоритет над догадками модели.
    splitLang: false,      // панель и ИИ на разных языках — по галочке, по умолчанию один язык
    cast: 'mixed',         // mixed | otome | galge
    ageBand: '18-32',      // 18-25 | 18-32 | 18-45
    sound: false,          // синтезированные звуки боя/призыва — по умолчанию выключены,
                            // чтобы никого не удивить внезапным звуком посреди ролплея
    enabled: true,
    language: 'ru',
    baseUrl: '', apiKey: '', model: '', temperature: 0.9,
    profiles: {}            // charName -> profile
};


export const KEY_SOURCES = ['tavern_rpg_engine', 'rpg_status_bar', 'tavern_bonds_engine', 'rpg_phone',
    'rpg_diary', 'rpg_map_engine', 'rpg_map', 'rpg_dungeons', 'rpg_codex', 'tavern_doors'];


export const SUITS = { 'ЧЕРВЫ': '#a5382c', 'ПИКИ': '#3a3550', 'ТРЕФЫ': '#2f5236', 'БУБНЫ': '#9a6a2a' };
// stable, language-independent hook for suit-specific CSS animation shapes (see .rdg-hcard.s-* below)
export const SUIT_CLASS = { 'ЧЕРВЫ': 's-h', 'ПИКИ': 's-p', 'ТРЕФЫ': 's-t', 'БУБНЫ': 's-d' };

export const GEN_RU = { female: 'женщина', male: 'мужчина', nonbinary: 'небинарный человек' };
export const GEN_EN = { female: 'a woman, female character', male: 'a man, male character', nonbinary: 'androgynous character' };

export const ICONS = ['door', 'stairs', 'water', 'clock', 'moon', 'book', 'mask', 'key', 'lamp', 'mirror', 'crown', 'gem', 'blade', 'thread', 'eye', 'ghost', 'board', 'hole', 'stage', 'chair', 'door2'];

export const AGE_BANDS = { '18-25': [18, 25], '18-32': [18, 32], '18-45': [18, 45] };

export const STUB_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export const KINDS = ['safe', 'risk', 'art', 'hero'];
export const ROG = {
    base: { safe: 0.80, risk: 0.68, art: 0.82, hero: 0.76 },
    pressMul: { safe: 0.60, risk: 0.90, art: 0.56, hero: 0.72 },
    temper: 0.24, jitter: 0.09,
    nerveBase: 40, nervePerStep: 7,
    stepCost: 3, failCost: 14, skillCost: 5, ultCost: 10, steadyCost: 18,
    pen1: 0.10, pen2: 0.22,          // ниже 45% и ниже 20% запаса
    skill: { base: 0.04, use: 0.13, ult: 0.30 },
    doom: 0.09, doomPress: 0.20, doomArt: 0.009,
    offerEvery: 4
};
/* Норов нигде не выводится игроку и не уходит в UI: узнать его можно только через
   последствия. Писателю сцен он сообщается — но с явным запретом называть его вслух. */

export const NAV_IDS = [['nora', 'Данжи', 'nora'], ['gacha', 'Призыв', 'gacha'], ['abyss', 'Нора', 'rabbit'], ['roster', 'Досье', 'roster']];
export const SOON = {};

export const SCROLL_AREAS = ['.rdg-chaps', '.rdg-chron', '.rdg-cb'];

export const COMFY_DEF = {
    ckpt: '', lora: '', loraStrength: 0.8,
    steps: 26, cfg: 6, sampler: 'euler_ancestral', scheduler: 'normal',
    hires: false,
    negative: 'lowres, worst quality, bad anatomy, bad hands, extra fingers, missing fingers, deformed face, asymmetric eyes, blurry, jpeg artifacts, watermark, signature, text, logo, multiple people, child',
    workflow: ''
};

export const COMFY_PH = ['%prompt%', '%negative%', '%seed%', '%width%', '%height%', '%ckpt%', '%lora%', '%lora_strength%'];

export const CRC_T = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        t[n] = c >>> 0;
    }
    return t;
})();

export const FOENAMES_RU = ['Тень в проёме', 'Шёпот за спиной', 'Тот, кто считает шаги', 'Двойник', 'Смотритель витка', 'Хозяин норы'];
