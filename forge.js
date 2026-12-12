import { ART_COST, ART_MAX, DEPTHS, SUITS, ICONS, STUB_ROMAN } from './constants.js';
import {
    settings, ui, rt, hooks, T, clip, isJunkText, pick, toast, genLang,
    profileKey, cardText, profile, artById, heroById,
    castRule, castNotesRule, fixAge, fixGender, saveSettings,
} from './state.js';
import { Sound } from './icons.js';
import { callAI, isCancel } from './api.js';
import { afterForge } from './images.js';

export async function forgeWorld() {
    const p = profile();
    if (!p || ui.busy) return;
    const card = cardText();
    if (!card) { toast('info', T('Открой чат с персонажем — мир куётся из его карточки.')); return; }
    const myKey = profileKey();

    ui.busy = true; hooks.render();
    const sys = `You design a personal roguelike for ONE character, drawn strictly from their card. Nothing generic-fantasy unless the card is fantasy: a modern Korean student breaks into their own school at night, an office worker descends into the building's sub-levels, a knight goes to real ruins.

Return ONLY JSON:
{"setting":"one sentence naming the flavour of this character's 'rabbit holes'",
 "artifacts":[{"id":"a1","name":"...","desc":"one short line — what it is and what it lets you do","icon":"one of: ${ICONS.join('|')}"}],
 "dungeons":[{"id":"d1","name":"...","desc":"one or two lines: the place and why they go in","icon":"one of the same list","hook":"the goal of the dive, e.g. find the lost book"}]}

EXACTLY 6 artifacts (ids a1..a6) and EXACTLY 6 dungeons (ids d1..d6).
Artifacts are OBJECTS FROM THEIR WORLD, not RPG loot — a student gets a master key, a cracked phone, a school badge; not a "Sword of Flame".
Dungeons go from mundane-but-eerie (d1) to the deepest secret of this character's life (d6). d6 may be strange or metaphysical.
Write the text in ${genLang()}. Names of places and objects stay true to the character's own world and language — transliterate them into ${genLang()}'s alphabet rather than replacing them with ${genLang()} ones.`;
    try {
        const out = await callAI(sys, `CHARACTER CARD:\n${card}\n\nForge their six artifacts and six rabbit holes.`, 2400);
        if (profileKey() !== myKey) { ui.busy = false; return; }   // switched character mid-forge
        const arts = Array.isArray(out?.artifacts) ? out.artifacts : [];
        const dngs = Array.isArray(out?.dungeons) ? out.dungeons : [];
        if (arts.length < 3 || dngs.length < 3) throw new Error('thin');

        const p2 = profile();
        p2.setting = clip(out.setting, 240);
        p2.artifacts = arts.slice(0, 6).map((a, i) => ({
            id: a.id || 'a' + (i + 1), name: !isJunkText(a.name) ? clip(a.name, 60) : T('Артефакт ') + (i + 1),
            desc: clip(a.desc, 160), icon: ICONS.includes(a.icon) ? a.icon : pick(ICONS),
            lvl: 0
        }));
        p2.dungeons = dngs.slice(0, 6).map((d, i) => ({
            id: d.id || 'd' + (i + 1), name: !isJunkText(d.name) ? clip(d.name, 60) : T('Нора ') + (i + 1),
            desc: clip(d.desc, 220), hook: clip(d.hook, 160),
            icon: ICONS.includes(d.icon) ? d.icon : pick(ICONS),
            tier: i + 1, depth: DEPTHS[i + 1] || 10
        }));
        p2.forged = true;
        saveSettings(true);
        toast('success', T('Мир выкован. Нора ждёт.'));
        ui.busy = false;
        if (settings.autoHeroes !== false) forgeHeroes();   // спутники куются вторым заходом; галка в настройках
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ (или включи его в Tavern RPG Engine).'));
        else { console.error('[Dungeons] forge', e); toast('warning', T('Кузница молчит — попробуй ещё раз.')); }
    }
    ui.busy = false; hooks.render();
}


/* ============================================================
   КТО ПОПАДАЕТ В КАСТ

   Роль спутника модель выбирает хорошо, а пол — как придётся: просила красивого
   лиса-кицунэ, получила жрицу. Функцию в сюжете она выполняет, но это не то, что
   заказывали. Теперь каст задаётся настройкой.

   Возраст снизу всегда 18, и это не переключается. Две причины, обе настоящие:
   спутники тут — романтические линии (в карточке есть «bond with {{user}}», арка
   глав ведёт к признанию), и генераторы картинок отказываются работать, когда в
   промпте стоит подростковый возраст. Настройкой задаётся только верхняя граница —
   чтобы в отоме не приходил пятидесятилетний.
   ============================================================ */

/* ---------- the cast: six companions, one per artifact ---------- */
export async function forgeHeroes() {
    const p = profile();
    if (!p || !p.forged || ui.busy) return false;
    const myKey = profileKey();
    ui.busy = true; rt.heroForgeState = 'busy'; hooks.render();
    // всё тело — под try/finally: раньше исключение до внутреннего try (например,
    // профиль без артефактов) оставляло ui.busy поднятым, и панель запиралась
    try {
    const arts = (p.artifacts || []).map(a => `${a.id}="${a.name}" — ${a.desc}`).join('; ');
    /* Главы здесь не просим: тридцать сцен по 140 слов в одном ответе — это и есть
       та самая «бесконечная ковка». Они пишутся по одному спутнику, когда его
       открывают (fillMissingChapters). Старое поведение остаётся по галке. */
    const lazy = settings.lazyChapters !== false;
    const chapterShape = lazy
        ? `"chapters":[{"t":"chapter title","at":0},{"t":"...","at":1},{"t":"...","at":2},{"t":"...","at":4},{"t":"...","at":6}]`
        : `"chapters":[{"t":"chapter title","at":0,"x":"a written SCENE, 2-3 paragraphs"},{"t":"...","at":1,"x":"..."},{"t":"...","at":2,"x":"..."},{"t":"...","at":4,"x":"..."},{"t":"...","at":6,"x":"..."}]`;
    const chapterRules = lazy
        ? `EXACTLY 5 chapter TITLES each with "at" = 0,1,2,4,6 (the awakening level that unlocks it). TITLES ONLY — do NOT write the chapter text, there is no "x" field in this request. The titles must promise an arc: at=0 first meeting, at=1 the crack in their surface, at=2 what they hide, at=4 what it costs them, at=6 the truth. Every title in ${genLang()}.`
        : `EXACTLY 5 chapters each with "at" = 0,1,2,4,6 (the awakening level that unlocks it).
CHAPTERS ARE THE MAIN EVENT — write them properly, they are what the player unlocks and reads:
- Each "x" MUST be at least 140 words — 2-3 full paragraphs separated by \n\n. Anything shorter is INVALID: rewrite it before answering.
- FORBIDDEN: one-sentence chapters and plot summaries like "Miki transfers to the academy and recognizes Ayato". That is a synopsis, not a chapter. Write the scene itself, moment by moment, with spoken dialogue.
- Write it as a SCENE: a specific place and moment, what is said out loud (use real dialogue lines), what the companion does with their hands, what {{user}} notices about them. Past tense, third person, novel prose.
- LANGUAGE: chapter titles AND prose both in ${genLang()}. An English title on a chapter written in another language is INVALID output — every "t" must be in ${genLang()}. Check each one before answering.
- Arc across the five: at=0 first meeting, at=1 the crack in their surface, at=2 what they hide, at=4 what it costs them, at=6 the truth and what they ask of {{user}}. Each one darker and closer than the last.
- ALL of it — titles, prose, dialogue — in ${genLang()}. This applies to chapters too, not only to names and lore.`;
    const sys = `You cast the supporting characters for ONE hero's personal gacha, drawn strictly from their card. Each companion is the KEEPER of one of the hero's six artifacts.

Return ONLY JSON:
{"heroes":[{"id":"h1","art":"a1","name":"...","role":"their role in 2-4 words","age":"e.g. 24 года","suit":"ЧЕРВЫ|ПИКИ|ТРЕФЫ|БУБНЫ","rar":5,
 "gender":"female|male|nonbinary","look":"appearance in 5-9 words",
 "canon":{"skin":"complexion and features, true to where this story is set","hair":"colour + style","eyes":"colour + shape","body":"build, height, marks","clothes":"their usual outfit","scent":"how they smell"},
 "lore":"2-3 sentences: who they are to the hero, with a hook of mystery",
 "skills":[{"t":T("БАЗОВЫЙ"),"n":"skill name","d":"1 sentence, what it does in a fight"},{"t":T("УМЕНИЕ"),"n":"...","d":"..."},{"t":T("УЛЬТА"),"n":"...","d":"..."}],
 "card":"a compact W++ character card, 6-8 lines: name(), role(), appearance(), personality(), speech(), bond with {{user}}(), artifact()",
 ${chapterShape}}]}

EXACTLY 6 heroes with ids h1..h6. Hero hN keeps artifact aN — weave that artifact's name into their lore, skills and card.
EXACTLY two heroes have "rar":5, the other four have "rar":4. Use all four suits at least once.
EXACTLY 3 skills each (БАЗОВЫЙ / УМЕНИЕ / УЛЬТА) — flavour them after that hero's artifact and their role.
APPEARANCE IS CANON — the "canon" object is the single source of truth for this character's looks. It must match "look", match the name, and match the gender. Everything later (portraits, full cards, story chapters) is built from it, so be specific and unambiguous: state the gender clearly, give real hair and eye colours, a real build and height.
APPEARANCE FOLLOWS THE WORLD, NOT THE OUTPUT LANGUAGE. Work out from the character card where these people actually live, and describe them as people from THERE: "skin" must name their complexion and features plainly and consistently with their name and their setting, so that a picture drawn from this description could not be mistaken for someone from a different part of the world. A companion named Сэйдзи Мидзухара in a Japanese story is described as Japanese; a companion in a Lagos story is described as Nigerian. Never leave "skin" empty or vague — a portrait is generated straight from this field, and whatever you omit the image model will invent.
NAMES COME FROM THE HERO'S WORLD, NEVER FROM THE OUTPUT LANGUAGE. Read the character card and work out where and when this story is set, then name everyone from THAT culture: a Japanese story gets Japanese names, a Korean one Korean names, a Victorian one Victorian names, a Nigerian one Nigerian names. The language you are writing in is only the SCRIPT and the prose — if the story is Japanese and you are writing in Russian, the companions are still called Ая Тэрада and Сэйдзи Мидзухара, never Дмитрий Соколов. Transliterate the real name into the output language's alphabet; do not replace it with a local one. Use ordinary, real, varied names people actually have there — including plain and unglamorous ones. Vary the shape: some short, some with surnames, some with a nickname or how people actually address them.
BANNED NAMES — these are the names a language model reaches for by reflex, and they are all forbidden, along with anything close to them:
- dark-romance stock: Silas, Thorn, Thorne, Elias, Caleb, Damien, Lucian, Lucien, Seraphina, Lilith, Raven, Ash, Asher, Blackwood, Vane, Grimm, Nyx, Kael, Draven, Ember, Wren, Sable, Marcus Grove, Dorian, Cassian, Rhys, Zephyr.
- Arthurian and pseudo-medieval: Arthur, Pendragon, Lancelot, Morgana, Merlin, Gawain, Evander, Alaric, Aldric, Theron.
- the textbook-first-page Chinese names: Li Wei, Wei Li, Chen Yu, Chen Yun, Wang Lei, Zhang Wei, Liu Yang, Xiao Long, Mei Ling, Lin Feng, Ye Chen, Wen Xiao.
- the textbook-first-page Japanese names: Hiroshi Tanaka, Yuki Tanaka, Takeshi Yamamoto, Akira Sato, Sakura Haruno, Kenji Suzuki, Ryu, Kaito Kurosawa.
- the textbook-first-page Korean names: Kim Min-jun, Lee Ji-eun, Park Ji-ho, Min-ho, Ji-woo.
A NAME MUST NOT BE THE MOST OBVIOUS NAME OF ITS CULTURE. Write a cast register, not a phrasebook: six people from the same place should sound as different from one another as six real colleagues do — different surname lengths, different generations of naming fashion, one with an unglamorous ordinary name, one who goes by a nickname or a shortened form, one whose name is slightly old-fashioned for their age. If you can imagine the name on the cover of a web novel, or as the example name in a language textbook, discard it and think of a real one.
${chapterRules}
${castRule()}${castNotesRule()}
They are people (or beings) from THIS character's world — colleagues, neighbours, strangers who keep showing up.
Write the PROSE in ${genLang()}. Names and the look of these people come from the hero's own world, not from ${genLang()} — see the NAMES and APPEARANCE rules above.`;
    let ok = false;
    try {
        const out = await callAI(sys,
            `CHARACTER CARD:\n${cardText()}\n\nTHEIR SIX ARTIFACTS: ${arts}\n\nCast the six keepers.${lazy ? ' Chapter TITLES only — no chapter text.' : ` Remember: every chapter is 2-3 real paragraphs in ${genLang()}, not a one-line summary.`}`,
            lazy ? 7000 : 26000,
            { onRetry: (n, of) => toast('info', `${T('Провайдер не ответил — повтор')} ${n}/${of}…`) });
        if (profileKey() !== myKey) { ui.busy = false; return false; }
        const raw = Array.isArray(out?.heroes) ? out.heroes : [];
        if (raw.length < 4) throw new Error('thin');
        let fives = 0;
        const p2 = profile();
        const before = {};
        for (const o of (p2.heroes || [])) before[o.id] = o;
        p2.heroes = raw.slice(0, 6).map((h, i) => {
            const old = before['h' + (i + 1)] || {};
            let rar = h.rar === 5 ? 5 : 4;
            if (rar === 5 && ++fives > 2) rar = 4;
            const suit = SUITS[h.suit] ? h.suit : pick(Object.keys(SUITS));
            return {
                id: 'h' + (i + 1),
                art: p2.artifacts[i] ? p2.artifacts[i].id : ('a' + (i + 1)),
                name: !isJunkText(h.name) ? clip(h.name, 40) : T('Незнакомец'),
                role: clip(h.role, 60), suit, rar, e: SUITS[suit],
                age: fixAge(h.age), look: clip(h.look, 120), lore: clip(h.lore, 500),
                gender: fixGender(h.gender),
                canon: {
                    skin: clip(h.canon?.skin, 90),
                    hair: clip(h.canon?.hair, 80), eyes: clip(h.canon?.eyes, 80),
                    body: clip(h.canon?.body, 120), clothes: clip(h.canon?.clothes, 160), scent: clip(h.canon?.scent, 80)
                },
                card: clip(String(h.card || ''), 900),
                skills: (Array.isArray(h.skills) ? h.skills : []).slice(0, 3)
                    .map((s, k) => ({ t: clip(s.t, 20) || [T('БАЗОВЫЙ'), T('УМЕНИЕ'), T('УЛЬТА')][k], n: clip(s.n, 50) || T('Умение'), d: clip(s.d, 220) })),
                chapters: (Array.isArray(h.chapters) ? h.chapters : []).slice(0, 5)
                    .map((c, k) => ({
                        t: clip(c.t, 70) || T('Глава'),
                        at: Number.isFinite(+c.at) ? Math.max(0, Math.min(6, +c.at)) : [0, 1, 2, 4, 6][k],
                        x: String(c.x || '').replace(/[ \t]+/g, ' ').trim().slice(0, 2200)   // абзацы сохраняем
                    })),
                unlocked: !!old.unlocked, awaken: old.awaken || 0
            };
        });
        if (fives === 0 && p2.heroes.length) p2.heroes[0].rar = 5;
        saveSettings(true);
        toast('success', T('Спутники выкованы — они ждут в Призыве.'));
        rt.heroForgeState = ''; ok = true;
        afterForge();                           // портреты, карты и лорбук — по галкам в настройках
    } catch (e) {
        /* BUG FIX: heroForgeTried was reset to false here, and renderGacha calls
           autoForgeHeroes on every single render — so one failure put the extension in
           a loop that fired a fresh 26000-token call every time the Summon tab was
           drawn. On a provider that fails often that is unbounded spend with nothing on
           screen to explain it. The flag now STAYS set; only the person pressing the
           retry button in Summon clears it. */
        if (isCancel(e)) { rt.heroForgeState = 'fail'; toast('info', T('Ковка остановлена.')); }
        else if (e && e.message === 'no-key') { rt.heroForgeState = 'nokey'; toast('warning', T('Сначала укажи API-ключ в настройках расширения.')); }
        else { rt.heroForgeState = 'fail'; console.error('[Dungeons] heroes', e); toast('warning', T('ИИ не ответил — можно повторить в Призыве.')); }
    }
    } finally { ui.busy = false; hooks.render(); }
    return ok;
}

/* ---------- запасной каст: собирается мгновенно из артефактов,
   чтобы Призыв работал ещё до того, как ИИ придумает спутникам имена ---------- */

export function autoForgeHeroes(p) {
    if (settings.autoHeroes === false) return;
    if (rt.heroForgeTried || ui.busy) return;
    if (rt.heroForgeState === 'fail' || rt.heroForgeState === 'nokey') return;  // ждём ручного повтора
    if (!p.heroes.some(h => h.stub)) return;
    rt.heroForgeTried = true;
    setTimeout(() => forgeHeroes(), 40);   // не дёргаем перерисовку изнутри перерисовки
}
// единственный путь обратно в автоковку — кнопка «повторить» в Призыве
export function retryForgeHeroes() {
    rt.heroForgeTried = false;
    rt.heroForgeState = '';
    forgeHeroes();
}
export function seedHeroes(p) {
    if (!p || !p.forged || (p.heroes && p.heroes.length)) return;
    const suits = Object.keys(SUITS);
    p.heroes = (p.artifacts.length ? p.artifacts : Array.from({ length: 6 }, (_, i) => ({ id: 'a' + (i + 1), name: T('Реликвия ') + (i + 1), desc: '' })))
        .slice(0, 6).map((a, i) => {
            const suit = suits[i % 4];
            return {
                id: 'h' + (i + 1), art: a.id, stub: true,
                name: T('Незнакомец ') + STUB_ROMAN[i],
                role: T('хранитель «') + a.name + '»', age: '—',
                suit, e: SUITS[suit], rar: i < 2 ? 5 : 4,
                look: T('лица не разглядеть'),
                lore: `${T('Кто-то ходит по норе рядом с «')}${a.name}${T('» и пока не показывает лица.')}`,
                skills: [
                    { t: T('БАЗОВЫЙ'), n: T('Пробный ход'), d: `${T('Бьёт тем, что под рукой, опираясь на «')}${a.name}».` },
                    { t: T('УМЕНИЕ'), n: T('Подсказка'), d: T('Показывает, какой путь в норе безопаснее.') },
                    { t: T('УЛЬТА'), n: T('Всё разом'), d: T('Тратит силу реликвии целиком — и вытаскивает из безнадёжного хода.') }
                ],
                chapters: [0, 1, 2, 4, 6].map((at, k) => ({ t: T('Глава ') + STUB_ROMAN[k], at, x: '' })),
                card: '', unlocked: false, awaken: 0
            };
        });
    saveSettings(true);
}

/* ---------- gacha rolls ---------- */
export function rollOne(p) {
    p.pity5 = (p.pity5 || 0) + 1; p.pity4 = (p.pity4 || 0) + 1;
    let r;
    if (p.pity5 >= 40) r = 5;
    else {
        const x = Math.random();
        if (x < .03) r = 5;
        else if (x < .03 + (p.pity4 >= 8 ? 1 : .13)) r = 4;
        else r = 3;
    }
    if (r === 5) p.pity5 = 0;
    if (r >= 4) p.pity4 = 0;
    if (r === 3) {
        return Math.random() < .55
            ? { r: 3, kind: 'shards', n: 10 + Math.floor(Math.random() * 13), nm: T('Осколки эфира'), rl: T('для прокачки артефактов') }
            : { r: 3, kind: 'mats', n: 2 + Math.floor(Math.random() * 3), nm: T('Пыль удачи'), rl: T('материалы прокачки') };
    }
    return heroDrop(p, r);
}
export function heroDrop(p, r) {
    const pool = p.heroes.filter(h => (h.rar === 5) === (r === 5));
    const locked = pool.filter(h => !h.unlocked);
    const h = (locked.length && Math.random() < .78) ? pick(locked) : pick(pool.length ? pool : p.heroes);
    return { r, hero: h.id, nm: h.name, rl: h.role || T(h.suit || ''), img: h.img || '' };
}
export function doPull(n) {
    const p = profile();
    if (!p || ui.busy || !p.heroes.length) return;
    if ((p.tickets | 0) < n) { toast('info', T('Не хватает круток — их выносят из нор.')); return; }
    p.tickets -= n;
    const res = [];
    for (let i = 0; i < n; i++) res.push(rollOne(p));
    if (n === 10 && !res.some(x => x.r >= 4)) res[9] = heroDrop(p, 4);
    for (const x of res) {
        if (x.hero) {
            const h = heroById(p, x.hero);
            if (h && !h.unlocked) { h.unlocked = true; x.isNew = true; }
            else if (h) { h.awaken = Math.min(6, (h.awaken || 0) + 1); x.dupe = true; p.shards += 15; }
        } else if (x.kind === 'shards') p.shards += x.n;
        else if (x.kind === 'mats') p.mats += x.n;
    }
    saveSettings(true);
    ui.gres = res; ui.gflip = 0; ui.gview = 'reveal';
    hooks.render();
}


/* ---------- upgrading relics ---------- */
export function upgradeArt(id) {
    const p = profile();
    if (!p) return;
    const a = artById(p, id);
    if (!a) return;
    const lvl = a.lvl || 0;
    if (lvl >= ART_MAX) return;
    const cost = ART_COST[lvl + 1];
    if (p.shards < cost) { toast('info', `${T('Не хватает осколков: нужно')} ${cost}`); return; }
    p.shards -= cost; a.lvl = lvl + 1;
    saveSettings(true);
    toast('success', `${a.name} ${T('→ ур.')} ${a.lvl}`);
    hooks.render();
}
