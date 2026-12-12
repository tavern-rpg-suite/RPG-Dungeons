import { I18N } from './locales/i18n.js';
import { ART_MAX, ICONS, LEG, TIER_NAME, KINDS, ROG } from './constants.js';
import {
    settings, ui, rt, hooks, T, esc, clip, isJunkText, pick, shuffle,
    toast, genLang, profileKey, cardText, profile, artById, artPower,
    heroById, heroPower, teamPower, clearInjection, saveSettings,
} from './state.js';
import { Sound } from './icons.js';
import { callAI, isCancel } from './api.js';

/* ============================================================
   A RUN
   Scenes arrive one LEG (10 steps) at a time — that is also exactly
   where the game offers to climb out, so the pacing and the API
   calls line up instead of fighting each other.
   ============================================================ */
/* Что уже произошло В ЭТОМ заходе. Раньше писателю не уходило вообще ничего: колено
   равнялось всей норе, а если нора была глубокой и колено писалось второй раз, оно
   всё равно писалось вслепую. Отсюда и ощущение сценария вместо продолжения. */
export function runBrief(p) {
    if (!rt.run || !rt.run.path || !rt.run.path.length) return '';
    const bits = [];
    bits.push('WHAT THEY HAVE DONE SO FAR IN THIS DIVE (oldest first): ' + rt.run.path.slice(-8)
        .map(x => `step ${x.step} they tried "${x.text}" and it ${x.ok ? 'worked' : 'went wrong'}`).join('; ') + '.');
    const down = (rt.run.down || []).map(id => (heroById(p, id) || {}).name).filter(Boolean);
    if (down.length) {
        bits.push(`OUT OF THE DIVE — do NOT give them anything to do and do not write choices for them, but you MAY show them hurt, spent or carried: ${down.join(', ')}.`);
    }
    const f = nerveFrac(rt.run);
    bits.push('HOW THEY ARE HOLDING UP: ' + (f > 0.75 ? 'steady, still sharp'
        : f > 0.45 ? 'worn, starting to make small mistakes'
            : f > 0.2 ? 'badly frayed — hands unsteady, hearing things'
                : 'almost finished; one more wrong turn and they are done'));
    return bits.join('\n');
}
/* Норов места — словами, не числом, и с прямым запретом называть его вслух.
   Игрок должен догадываться по происходящему, а не читать подсказку. */
export function temperBrief() {
    if (!rt.run || !rt.run.temper) return '';
    const NAME = { safe: 'caution and quiet, careful moves', risk: 'nerve, force and improvisation', art: 'leaning on an object they carry', hero: 'letting a companion handle it' };
    const hates = [], likes = [];
    for (const k of KINDS) {
        if (rt.run.temper[k] <= -ROG.temper * 0.9) hates.push(NAME[k]);
        else if (rt.run.temper[k] >= ROG.temper * 0.7) likes.push(NAME[k]);
    }
    if (!hates.length && !likes.length) return '';
    return `THE TEMPER OF THE PLACE TODAY (this is secret — NEVER state it, never hint at it in a choice's wording, never let a character say it out loud; it must only be felt through what the place physically does): `
        + (hates.length ? `it punishes ${hates.join(' and ')}. ` : '')
        + (likes.length ? `it gives way to ${likes.join(' and ')}. ` : '')
        + `Write the scene and all its choices so that NONE of them looks safer or smarter than the others on the page. The reader must not be able to tell which is right by reading. Keep every option equally plausible and equally tempting.`;
}
export async function fetchLeg(dungeon, fromStep, p) {
    const arts = p.artifacts.map(a => `${a.id}="${a.name}" (ур.${a.lvl}) — ${a.desc}`).join('; ');
    const been = (p.log || []).slice(-3).map(l => l.text).join(' | ');
    const memo = memoryBrief(p, dungeon);
    const sofar = runBrief(p);
    const temper = temperBrief();
    /* Давление глубины описывается писателю словами, а не числом: модель куда лучше
       держит «воздуха почти нет», чем «pressure = 0.41». */
    const probe = { step: fromStep, dungeon };
    const stage = ['the way in, still almost ordinary', 'something is off and they know it',
        'the place has stopped pretending', 'it is actively working against them',
        'very little light and no easy way back', 'the bottom, where the hole is most itself'][pressureStage(probe)] || '';
    const sys = `You are the dungeon master of a personal "rabbit hole" run. Return ONLY JSON:
{"scenes":[{"name":"short scene title","desc":"5-7 sentences, second person, present tense: what they see, hear and smell, what the place is doing, and the pressure that forces a decision. Name people and things. End on the moment of choice.","icon":"door|stairs|water|clock|moon|book|mask|key|lamp|mirror|crown|gem|blade|thread|eye",
 "choices":[{"text":"what the player does (max 8 words)","kind":"safe|risk|art|hero","art":"artifact id — ONLY for kind=art","hero":"companion id — ONLY for kind=hero","good":"1-2 lines: it worked out, with a concrete consequence","bad":"1-2 lines: it went wrong, with a concrete consequence"}]}]}

Rules:
- EXACTLY ${LEG} scenes, each with 3 or 4 choices — never fewer than 3.
- kind "safe": quiet progress, "good" always happens. kind "risk": may go wrong. kind "art": needs an artifact — put its id in "art". kind "hero": one of the companions in the party solves it with their own skill — put their id in "hero" and NAME them in the choice text.
- Give a kind "art" choice in roughly half the scenes and a kind "hero" choice in roughly half, never more than one of each per scene, and spread different artifacts and companions around.
- A "hero" choice must be something ONLY THAT PERSON would do — built on who they are, not on a generic rescue. A shrine maiden and a bodyguard facing the same locked door do two different things. Their "good" and "bad" lines must sound like them: their manner, their nerve, what it costs them. Name them in the choice text.
- WHAT CAME BEFORE: if the notes below say this place has been entered before, the hole REMEMBERS. Call back to it concretely — the door they forced is still hanging off its hinge, what they dropped is still lying there, the thing that watched them last time is waiting further in, and a companion who faltered here is uneasy. Do not re-describe the past as a summary; let it show up as physical traces and as the place being one step ahead of them. If there are no such notes, this is the first descent: invent no history.
- DEPTH SCALES: the deeper the step number, the darker and more dangerous the scene — more at stake, less light, fewer safe ways out. By the deepest steps a "safe" choice should feel like a small mercy, not a shrug. You are told below how far down this leg sits; write to that, and let the place close in as the numbers rise.
- The dive must TELL A STORY toward its goal: early scenes are approach, the middle is the discovery, the last scene of this leg lands on something that makes the player want to go deeper.
- Never mention levels, numbers, mechanics or the words "artifact"/"choice" inside the prose.
- Write like a novel, not like a game log: concrete detail, no filler, no summarising what just happened.
- Everything in ${genLang()}.`;
    /* Писателю нужны не только названия умений: без роли, повадки и своей реликвии
       «Кэндзиро шагает вперёд» читается одинаково, кто бы это ни был. */
    const party = (p.team || []).map(id => heroById(p, id)).filter(h => h && h.unlocked && !heroDown(rt.run, h.id))
        .map(h => {
            const rel = artById(p, h.art);
            return `${h.id}="${h.name}" — ${h.role || I18N.en[h.suit] || h.suit || ''}`
                + (h.lore ? `; who they are: ${clip(h.lore, 180)}` : '')
                + (rel ? `; keeper of "${rel.name}"` : '')
                + `; skills: ${(h.skills || []).map(sk => sk.n).join(', ') || '—'}`;
        }).join('\n');
    const usr = `CHARACTER CARD:\n${cardText()}\n\nPLACE: "${dungeon.name}" — ${dungeon.desc}\nGOAL OF THE DIVE: ${dungeon.hook || dungeon.desc}\nTHEIR ARTIFACTS: ${arts}${party ? `\nCOMPANIONS WITH THEM: ${party}` : '\nThey are ALONE — do NOT write kind="hero" choices.'}\nDEPTH: steps ${fromStep}–${fromStep + LEG - 1} of at most ${dungeon.depth}. ${fromStep > 1 ? 'They chose to go DEEPER instead of climbing out — raise the tension.' : 'This is the way in.'}${been ? `\nEARLIER DIVES ELSEWHERE: ${been}` : ''}${memo ? `\n\nWHAT HAPPENED IN THIS PLACE BEFORE (the hole remembers it; weave it in as physical traces, not as a recap):\n${memo}` : '\nThis is the FIRST time they have ever come here — the place has no history with them yet.'}
HOW FAR DOWN THIS LEG IS: ${stage}.
${sofar ? `\n${sofar}\nCarry this forward physically: what they broke stays broken, what they dropped is still there, what frightened them is closer now. Do not summarise it — show its traces.\n` : ''}${temper ? `\n${temper}\n` : ''}
Write the next ${LEG} scenes.`;
    let raw = [];
    for (let attempt = 0; attempt < 2 && !raw.length; attempt++) {           // одна тихая повторная попытка
        try {
            const out = await callAI(sys, usr, 7500);
            raw = Array.isArray(out?.scenes) ? out.scenes : [];
        } catch (e) {
            // callAI повторяет сам, поэтому внешний цикл не должен множить попытки
            // поверх него, а отмену надо пропустить наружу немедленно
            if (isCancel(e) || (e && e.message === 'no-key')) throw e;
            if (attempt) throw e;
            console.warn('[Dungeons] сцены не пришли, пробую ещё раз', e);
            await new Promise(r => setTimeout(r, 900));
        }
    }
    return raw.slice(0, LEG).map((s, i) => normScene(s, i, fromStep, dungeon, p)).filter(Boolean);
}

// Requirement level for a gated path: deeper + higher tier = a better relic needed.
export function gateLevel(step, tier) {
    return Math.max(1, Math.min(ART_MAX, Math.ceil(step / 6) + Math.floor((tier - 1) / 2)));
}
export function normScene(s, i, fromStep, dungeon, p) {
    if (!s || typeof s !== 'object') return null;
    const step = fromStep + i;
    let ch = Array.isArray(s.choices) ? s.choices.filter(c => c && c.text) : [];
    const party = (p.team || []).map(id => heroById(p, id)).filter(h => h && h.unlocked);
    ch = ch.slice(0, 4).map(c => {
        let kind = ['safe', 'risk', 'art', 'hero'].includes(c.kind) ? c.kind : 'risk';
        const o = {
            text: clip(c.text, 110), kind,
            good: clip(c.good, 300) || T('Ты проходишь дальше.'),
            bad: clip(c.bad, 300) || T('Что-то пошло не так.')
        };
        if (kind === 'art') {
            const a = artById(p, c.art) || pick(p.artifacts);
            if (!a) { o.kind = 'risk'; return o; }
            o.art = a.id; o.need = gateLevel(step, dungeon.tier);
        }
        if (kind === 'hero') {
            const h = party.find(x => x.id === c.hero) || pick(party);
            if (!h) { o.kind = 'risk'; return o; }          // отряда нет — обычный риск
            o.hero = h.id; o.heroName = h.name;
        }
        return o;
    });
    if (!ch.length) return null;
    /* Shuffled. The model tends to put the cautious option first and the reckless one
       last, so the order itself was a hint — and a player learns that faster than they
       learn the writing. */
    for (let i = ch.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [ch[i], ch[j]] = [ch[j], ch[i]];
    }
    return { name: clip(s.name, 70) || T('Глубже'), desc: clip(s.desc, 900), icon: ICONS.includes(s.icon) ? s.icon : 'door', choices: ch, step };
}

export async function startRun(dungeon) {
    const p = profile();
    if (!p || ui.busy) return;
    const myKey = profileKey();
    ui.busy = true; hooks.render();
    try {
        const scenes = await fetchLeg(dungeon, 1, p);
        if (profileKey() !== myKey) { ui.busy = false; return; }   // character changed while generating
        if (!scenes.length) throw new Error('empty');
        const nm = nerveMaxFor(dungeon.depth);
        rt.run = {
            dungeon, step: 1, scenes, ptr: 0,
            shards: 0, mats: 0, tickets: 0, echo: null, echoKind: '',
            path: [], alive: true, offered: 0,
            // рогалик: норов места, запас нервов, ульта раз за заход, выбывшие спутники
            temper: rollTemper(), nerve: nm, nerveMax: nm,
            ultUsed: false, down: [], stumble: null, seen: {}
        };
        ui.mode = 'nora';
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ (или включи его в Tavern RPG Engine).'));
        else { console.error('[Dungeons] leg', e); toast('warning', T('Нора не открылась: ') + (e && e.message ? String(e.message).slice(0, 90) : T('ИИ не ответил')) + T(' · попробуй ещё раз')); }
    }
    ui.busy = false; hooks.render();
}

export function curScene() { return rt.run && rt.run.scenes[rt.run.ptr] ? rt.run.scenes[rt.run.ptr] : null; }

// Odds tilt with how well the relics are levelled: gear is the whole point of the grind.
export function riskOdds(p) { return Math.min(0.9, 0.44 + artPower(p) * 0.028 + teamPower(p) * 0.008); }

/* Насколько тяжело прямо сейчас.

   Раньше это был просто номер хода с потолком на 0.34 — и значило это, что в норе на
   тридцать ходов вторая половина не становилась труднее вообще: с двенадцатого хода
   и до самого дна давление стояло на месте. Теперь считается доля пройденного пути
   ИМЕННО В ЭТОЙ норе плюс её тир, так что мелкая нора остаётся проходимой до конца,
   а глубокая к низу действительно душит. */

export function pressure(run) {
    if (!run) return 0;
    const depth = Math.max(1, run.dungeon.depth || 10);
    const prog = Math.min(1, Math.max(0, (run.step - 1) / Math.max(1, depth - 1)));
    const tier = Math.max(1, Math.min(6, run.dungeon.tier || 1));
    return Math.min(0.52, prog * 0.34 + (tier - 1) * 0.035);
}
// шесть ступеней — чтобы давление можно было показать на экране, а не только считать
export function pressureStage(run) { return Math.min(5, Math.floor(pressure(run) / 0.52 * 6)); }


export function rollTemper() {
    const k = shuffle(KINDS);
    const t = {};
    for (const x of KINDS) t[x] = 0;
    t[k[0]] = -ROG.temper;
    t[k[1]] = ROG.temper * 0.8;
    t[k[2]] = -ROG.temper * 0.3;
    return t;
}
export function nerveMaxFor(depth) { return ROG.nerveBase + Math.max(1, depth || 10) * ROG.nervePerStep; }

export function nerveFrac(run) {
    if (!run || !run.nerveMax) return 1;
    return Math.max(0, run.nerve) / run.nerveMax;
}
export function nervePenalty(run) {
    const f = nerveFrac(run);
    return f < 0.20 ? ROG.pen2 : f < 0.45 ? ROG.pen1 : 0;
}
// пять ступеней запаса — для полоски на экране и для подписи словами
export function nerveStage(run) { return Math.max(0, Math.min(4, Math.floor(nerveFrac(run) * 5))); }

/* Единственное место, где считается шанс хода. Игроку это число не показывается
   нигде и никогда — он видит только то, что произошло. */
export function chanceOf(c, run, p, skill) {
    const kind = c.kind;
    const t = (run.temper && run.temper[kind]) || 0;
    let o = (ROG.base[kind] ?? 0.7) - pressure(run) * (ROG.pressMul[kind] ?? 0.7) + t;
    o += (Math.random() - 0.5) * 2 * ROG.jitter;     // шум сцены: двух одинаковых ходов не бывает
    o -= nervePenalty(run);
    const ap = artPower(p), tp = teamPower(p);
    /* Потолок на вклад снаряжения. Без него при максимальных реликвиях путь через
       артефакт переставал проигрывать вообще (прогон: 81 осколок против 69 у
       осознанной игры) — то есть на эндгейме возвращалась «одна кнопка», ровно то,
       что мы и убирали. С потолком прокачка по-прежнему заметно помогает, но норов
       места (±0.24) сильнее неё и способен сделать реликвию худшим вариантом. */
    if (kind === 'art') o += Math.min(0.14, ap * 0.012);
    // риск теперь ещё и платит больше (см. commitStep), поэтому его масштабирование
    // от снаряжения урезано — иначе он выигрывал дважды
    if (kind === 'risk') o += Math.min(0.10, ap * 0.008 + tp * 0.004);
    if (kind === 'hero') {
        const h = heroById(p, c.hero);
        o += ((h && h.rar === 5) ? 0.06 : 0) + ((h && h.awaken || 0) * 0.02);
        o += ROG.skill[skill] ?? ROG.skill.base;
    }
    return Math.max(0.05, Math.min(0.95, o));
}
export function heroDown(run, id) { return !!(run && run.down && run.down.includes(id)); }
// сколько спутников ещё на ногах — ими и ограничено число ходов «через спутника»
export function partyLeft(run, p) {
    const team = (p.team || []).map(id => heroById(p, id)).filter(h => h && h.unlocked);
    return team.filter(h => !heroDown(run, h.id)).length;
}


/* The tag used to announce the outcome: "safe" meant nothing could go wrong and
   "risk · chance" meant it could. With that on screen there was no decision left to
   make — you read the labels and took the safe one.

   What a tag may show now is only what the player could work out for themselves: that
   a door needs a particular artefact, or that a companion would be the one going in.
   Whether it works is for the hole to decide. */
export function choiceTag(c) {
    if (c.kind === 'art') {
        const a = artById(profile(), c.art);
        return `<span class="rdg-tag gate">${esc(a ? a.name : T('артефакт'))} ${T('ур.')}${c.need}</span>`;
    }
    if (c.kind === 'hero') {
        return `<span class="rdg-tag hero">${esc(c.heroName || T('спутник'))} · ${T('умение')}</span>`;
    }
    return '';          // a plain path says nothing about itself
}

export async function choose(idx, skill) {
    if (!rt.run || !rt.run.alive || ui.busy || rt.run.stumble) return;
    const p = profile();
    const sc = curScene();
    if (!p || !sc) return;
    const c = sc.choices[idx];
    if (!c) return;

    if (c.kind === 'art') {
        const a = artById(p, c.art);
        if (!a || (a.lvl || 0) < c.need) {
            toast('info', `${T('Путь закрыт:')} ${a ? a.name : T('артефакт')} ${T('нужен ур.')} ${c.need}`);
            return;
        }
    }
    if (c.kind === 'hero') {
        if (heroDown(rt.run, c.hero)) { toast('info', T('Этот спутник уже выбыл из захода.')); return; }
        if (skill === 'ult' && rt.run.ultUsed) { toast('info', T('Ульту в этом заходе уже применяли.')); return; }
    }
    resolveStep(idx, c, skill || 'base', p, false);
}

/* Отдельно от choose, потому что сюда же возвращается «собраться»: перехват провала
   за нервы. Второй бросок делается тем же ходом и тем же умением. */
export function resolveStep(idx, c, skill, p, isRetry) {
    const ok = Math.random() < chanceOf(c, rt.run, p, skill);

    if (!isRetry) {
        rt.run.nerve -= ROG.stepCost;
        if (c.kind === 'hero') {
            if (skill === 'use') rt.run.nerve -= ROG.skillCost;
            if (skill === 'ult') { rt.run.nerve -= ROG.ultCost; rt.run.ultUsed = true; }
        }
    }
    // что это место уже показало — игроку не выводится, но заход это помнит и отдаёт писателю
    const seen = rt.run.seen[c.kind] || (rt.run.seen[c.kind] = { w: 0, f: 0 });
    seen[ok ? 'w' : 'f']++;

    if (!ok && !isRetry && rt.run.nerve >= ROG.steadyCost && nerveFrac(rt.run) > 0.12) {
        /* Провал ещё не окончателен: можно собраться и переиграть ход, заплатив нервами.
           Это и есть решение, а не кнопка «ладно» — цена настоящая и запас один. */
        rt.run.stumble = { idx, skill, kind: c.kind };
        rt.run.echo = c.bad;
        rt.run.echoKind = 'bad';
        hooks.render();
        return;
    }
    commitStep(idx, c, skill, p, ok);
}
export function commitStep(idx, c, skill, p, ok) {
    rt.run.stumble = null;
    rt.run.echo = ok ? c.good : c.bad;
    rt.run.echoKind = ok ? 'good' : 'bad';
    rt.run.path.push({
        step: rt.run.step, text: c.text, ok, kind: c.kind,
        hero: c.kind === 'hero' ? c.hero : null,
        skill: c.kind === 'hero' ? skill : null
    });

    if (ok) {
        /* Риск платит больше. Без этого он был чистой ловушкой: шансов на 17 пунктов
           меньше, а добыча та же — брать его не было причин никогда. Теперь это
           настоящий размен, и «всегда тихий путь» перестаёт быть лучшей игрой. */
        rt.run.shards += 3 + Math.floor(Math.random() * 4) + Math.floor(rt.run.step / 4)
            + (c.kind === 'risk' ? 4 : 0) + (c.kind === 'hero' ? 2 : 0) + (skill === 'ult' ? 8 : 0);
        if (Math.random() < (c.kind === 'risk' ? 0.55 : 0.35)) rt.run.mats += 1 + Math.floor(Math.random() * 2);
    } else {
        rt.run.shards = Math.max(0, rt.run.shards - 2);
        rt.run.nerve -= ROG.failCost;
        /* Спутник, который сорвался, выбывает до конца захода. Отряд — это три попытки,
           а не три кнопки: потому и беречь их есть смысл. Шкал симпатии тут нет,
           состояние живёт ровно один заход. */
        if (c.kind === 'hero' && c.hero && !heroDown(rt.run, c.hero)) {
            rt.run.down.push(c.hero);
            const h = heroById(p, c.hero);
            if (h) toast('info', `${esc(h.name)} ${T('выбывает из этого захода.')}`);
        }
        const doom = ROG.doom + pressure(rt.run) * ROG.doomPress - artPower(p) * ROG.doomArt;
        if (Math.random() < Math.max(0.04, doom)) { failRun(); return; }
    }
    if (rt.run.nerve <= 0) { rt.run.echo = T('Силы кончились. Нора выталкивает тебя наверх, и половина добычи остаётся в темноте.'); failRun(); return; }

    advanceStep();
}
export function steadyUp() {
    if (!rt.run || !rt.run.stumble) return;
    const p = profile();
    const sc = curScene();
    if (!p || !sc) return;
    const st = rt.run.stumble;
    const c = sc.choices[st.idx];
    if (!c) { rt.run.stumble = null; hooks.render(); return; }
    if (rt.run.nerve < ROG.steadyCost) { toast('info', T('На это уже не хватает сил.')); return; }
    rt.run.nerve -= ROG.steadyCost;
    rt.run.stumble = null;
    resolveStep(st.idx, c, st.skill, p, true);
}
export function acceptStumble() {
    if (!rt.run || !rt.run.stumble) return;
    const p = profile();
    const sc = curScene();
    const st = rt.run.stumble;
    const c = sc && sc.choices[st.idx];
    if (!p || !c) { rt.run.stumble = null; hooks.render(); return; }
    commitStep(st.idx, c, st.skill, p, false);
}
export async function advanceStep() {
    rt.run.step++; rt.run.ptr++;
    const depth = rt.run.dungeon.depth;

    if (rt.run.step > depth) { endRun('done'); return; }
    /* Главное решение рогалика — унести что есть или лезть дальше — теперь возникает
       каждые четыре хода, а не на границе колена. Раньше колено равнялось всей норе,
       и в норах на десять ходов этого выбора не было вообще. */
    if ((rt.run.step - 1) % ROG.offerEvery === 0 && rt.run.step > 1 && rt.run.offered < Math.floor((rt.run.step - 1) / ROG.offerEvery)) {
        offerExit(); return;
    }
    if (rt.run.ptr >= rt.run.scenes.length) { await extendRun(); return; }
    hooks.render();
}

export async function extendRun() {
    const p = profile();
    if (!p || !rt.run) return;
    const myKey = profileKey(), myRun = rt.run;
    ui.busy = true; hooks.render();
    try {
        const more = await fetchLeg(rt.run.dungeon, rt.run.step, p);
        if (profileKey() !== myKey || rt.run !== myRun) { ui.busy = false; return; }
        if (more.length) { rt.run.scenes = rt.run.scenes.concat(more); }
        else { toast('info', T('Дальше — темнота. Забирай что есть.')); endRun('done'); ui.busy = false; return; }
    } catch (e) {
        /* BUG FIX (аудит 2026-10, классы 2.1 и 2.11): в ветке успеха сторож стоял,
           а в ветке ошибки — нет. Переключили персонажа, пока грузилось колено, и
           провайдер упал → сюда приходил тост про сомкнувшуюся нору от захода,
           которого на экране уже нет, а endRun шёл банковать в чужой профиль
           (спасал только run = null из CHAT_CHANGED — на это полагаться нельзя).
           И «Остановить» — это ответ, а не поломка: своё сообщение, без console.error. */
        if (profileKey() !== myKey || rt.run !== myRun) { ui.busy = false; return; }
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else {
            console.error('[Dungeons] extend', e);
            toast('warning', T('Нора сомкнулась — добыча остаётся при тебе.'));
        }
        endRun('done'); ui.busy = false; return;
    }
    ui.busy = false; hooks.render();
}

export function offerExit() {
    rt.run.offered++;
    rt.run.pendingExit = true;
    hooks.render();
}
export async function goDeeper() {
    if (!rt.run) return;          // CHAT_CHANGED обнуляет заход; без этого — TypeError в обработчике кнопки
    rt.run.pendingExit = false;
    if (rt.run.ptr >= rt.run.scenes.length) { await extendRun(); return; }
    hooks.render();
}

export function failRun() {
    if (!rt.run) return;
    rt.run.alive = false; rt.run.failed = true;
    Sound.defeat();
    // half the haul is dropped on the way out, but the dive still happened
    rt.run.shards = Math.floor(rt.run.shards / 2);
    rt.run.mats = Math.floor(rt.run.mats / 2);
    rt.run.tickets = 0;
    bank('fail');
}
export function endRun(how) {
    if (!rt.run) return;
    rt.run.alive = false; rt.run.failed = false;
    const reached = rt.run.step - 1;
    rt.run.tickets = 1 + Math.floor(reached / LEG) + (reached >= rt.run.dungeon.depth ? 1 : 0);
    bank(how);
}

/* ============================================================
   ПАМЯТЬ НОРЫ
   Раньше следующий заход знал только три строчки общего журнала — «сорвался на 7-м
   ходу». Этого хватало, чтобы упомянуть факт, и не хватало ни на что больше: место
   каждый раз открывалось заново, как будто тебя тут не было.

   Теперь у каждой норы своя память: сколько раз сюда спускались, докуда дошли, чем
   кончилось, какие ходы запомнились и кто из спутников здесь уже отличился или
   оплошал. Хранится только у себя, в настройках расширения, и никуда больше не
   уходит.
   ============================================================ */
export function dungeonMemory(p, id) {
    if (!p.memory[id] || typeof p.memory[id] !== 'object') {
        p.memory[id] = { visits: 0, deepest: 0, lastHow: '', beats: [], heroes: {} };
    }
    const m = p.memory[id];
    if (!Array.isArray(m.beats)) m.beats = [];
    if (!m.heroes || typeof m.heroes !== 'object') m.heroes = {};
    return m;
}

export function rememberRun(p, how, reached) {
    const m = dungeonMemory(p, rt.run.dungeon.id);
    m.visits = (m.visits || 0) + 1;
    m.deepest = Math.max(m.deepest || 0, reached);
    m.lastHow = how;
    m.lastAt = Date.now();

    /* Запоминаем не всё подряд, а то, что стоит вспомнить: провалы (их последствия
       остаются в месте) и последний ход — на нём заход и оборвался. */
    const notable = rt.run.path.filter(x => !x.ok).slice(-3);
    const last = rt.run.path[rt.run.path.length - 1];
    if (last && !notable.includes(last)) notable.push(last);
    for (const b of notable) {
        m.beats.push({ step: b.step, text: clip(b.text, 70), ok: !!b.ok, how });
    }
    // держим короткой: место помнит последнее, а не всю свою историю
    if (m.beats.length > 6) m.beats = m.beats.slice(-6);

    // кто здесь уже справлялся, а кто подводил
    for (const b of rt.run.path) {
        if (!b.hero) continue;
        const st = m.heroes[b.hero] || (m.heroes[b.hero] = { win: 0, fail: 0 });
        if (b.ok) st.win++; else st.fail++;
    }
}

/* То же самое словами, для писателя сцен. Пусто на первом спуске — место ещё никого
   не видело, и выдумывать ему прошлое не нужно. */
export function memoryBrief(p, dungeon) {
    const m = p.memory && p.memory[dungeon.id];
    if (!m || !m.visits) return '';
    const bits = [`This place has been entered ${m.visits} time(s) before; the deepest they ever got was step ${m.deepest} of ${dungeon.depth}; last time they ${m.lastHow === 'fail' ? 'FELL and were thrown out' : 'climbed out alive'}.`];
    if (m.beats.length) {
        bits.push('What happened here, oldest first: ' + m.beats
            .map(b => `at step ${b.step} they tried "${b.text}" and it ${b.ok ? 'worked' : 'went wrong'}`).join('; ') + '.');
    }
    const names = Object.entries(m.heroes).map(([id, st]) => {
        const h = heroById(p, id);
        if (!h) return null;
        if (st.fail && !st.win) return `${h.name} faltered here before`;
        if (st.win && !st.fail) return `${h.name} has got them through this place before`;
        return `${h.name} has both saved and failed them here`;
    }).filter(Boolean);
    if (names.length) bits.push('Companions and this place: ' + names.join('; ') + '.');
    return bits.join(' ');
}

export function bank(how) {
    const p = profile();
    if (!p || !rt.run) return;
    p.shards += rt.run.shards; p.mats += rt.run.mats; p.tickets += rt.run.tickets;
    p.runs += 1;
    const reached = Math.max(0, rt.run.step - 1);
    if ((p.cleared[rt.run.dungeon.id] || 0) < reached) p.cleared[rt.run.dungeon.id] = reached;
    rememberRun(p, how, reached);

    const good = rt.run.path.filter(x => x.ok).length;
    p.log.unshift({
        ts: Date.now(), dungeon: rt.run.dungeon.name, reached, depth: rt.run.dungeon.depth, how,
        team: [...(p.team || [])],
        text: `«${rt.run.dungeon.name}»: ${how === 'fail' ? T('сорвался') : T('вышел')} ${T('на')} ${reached}${T('-м ходу из')} ${rt.run.dungeon.depth}` +
            (rt.run.path.length ? `. ${T('Ключевые решения:')} ${rt.run.path.slice(-3).map(x => x.text).join(', ')}` : '') +
            `. ${T('Удачных ходов')} ${good} ${T('из')} ${rt.run.path.length}.`
    });
    if (p.log.length > 20) p.log.length = 20;
    saveSettings(true);
    clearInjection();
    hooks.render();
}
