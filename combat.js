import { SUIT_CLASS } from './constants.js';
import {
    ui, rt, hooks, T, esc, pick, toast, profile, artPower, heroById,
    heroPower, teamPower, foeName, fillMacros, saveSettings,
} from './state.js';
import { I, G, DECOR, filiCorners, sky, Sound } from './icons.js';
import { portrait } from './images.js';

export function ocardInner(h) {
    return `<div class="rdg-oin"><span class="rdg-oaura" style="--e:${h.e || '#b8902f'}"></span>${h.img ? portrait(h, 'fit') : I(G.person, 1).replace('<svg', '<svg class="rdg-opor"')}<div class="rdg-oshine"></div></div>
        ${filiCorners()}<div class="rdg-ocrest">${I(G.seal, 0)}</div>
        <div class="rdg-oplate"><div class="rdg-onm">${esc(h.name)}</div>
        <div class="rdg-oel"><span class="rdg-dotc" style="background:${h.e || '#b8902f'}"></span>${esc(T(h.suit || ''))} · ${heroPower(h)}</div>
        <div class="rdg-ostars">${'★'.repeat(h.rar || 4)}${(h.awaken || 0) ? `<span class="aw">+${h.awaken}</span>` : ''}</div></div>`;
}

export function rnd(a, b) { return a + Math.random() * (b - a); }
export function foeIntent(f, floor) {
    const r = Math.random();
    if (r < .2) f.intent = { type: 'heavy', val: Math.round((8 + floor * 2) * 1.7) };
    else if (r < .34) f.intent = { type: 'guard', val: 0 };
    else f.intent = { type: 'hit', val: 8 + floor * 2 };
}
export function startFight(p) {
    const team = (p.team || []).map(id => heroById(p, id)).filter(h => h && h.unlocked);
    if (!team.length) { toast('info', T('Сначала выбери хотя бы одного спутника в отряд.')); return; }
    const best = Math.max(0, ...Object.values(p.cleared || {}).map(Number).filter(Number.isFinite));
    const floor = best + 1;
    const n = 2 + Math.floor(Math.random() * 3);
    const foes = [];
    for (let i = 0; i < n; i++) {
        const hp = 70 + floor * 14 + Math.floor(Math.random() * 24);
        foes.push({ name: foeName(floor + i), hpMax: hp, hp, ko: false, isBoss: false, intent: null });
    }
    const b = foes[n - 1];
    b.isBoss = true; b.hpMax = Math.round(b.hpMax * 1.7); b.hp = b.hpMax;
    foes.forEach(f => foeIntent(f, floor));
    rt.F = {
        floor, maxFloor: Math.max(20, ...p.dungeons.map(d => d.depth || 20)),
        foes, active: 0, target: 0, busy: false, guard: 0,
        heroes: team.map(h => {
            const pw = heroPower(h) + artPower(p) * 6;
            const hpMax = 140 + (h.rar || 4) * 12 + (h.awaken || 0) * 10;
            /* Три умения ИИ пишет каждому спутнику поимённо, а в бой они не попадали
               вовсе — кнопки назывались «Удар / Приём / Ульта» у всех одинаково.
               Теперь имена едут сюда и подписывают кнопки. Цифры боя не трогаю. */
            return {
                id: h.id, name: h.name, suit: h.suit, e: h.e, rar: h.rar, img: h.img || '',
                power: pw, hpMax, hp: hpMax, ult: 0, cd: 0, ko: false,
                skills: (h.skills || []).map(s => s && s.n).filter(Boolean)
            };
        })
    };
    ui.mode = 'abyss'; hooks.render();
}
export function fightAlive(a) { return a.filter(x => !x.ko); }
export function renderFight(main, p) {
    main.classList.add('rdg-dark');
    main.innerHTML = `${sky(34)}<div class="rdg-arena" id="rdg-arena">
        <div class="rdg-ftop">
            <div class="rdg-fdepth"><span class="t">${T('КРОЛИЧЬЯ НОРА')}</span><span class="floor">${T('ВИТОК')} <b>${rt.F.floor}</b> / ${rt.F.maxFloor}</span></div>
            <div class="rdg-ftk"><span class="ic">${I(G.spin)}</span><span>${p.tickets}</span></div>
        </div>
        <div class="rdg-fbar"><i style="width:${Math.min(100, rt.F.floor / rt.F.maxFloor * 100)}%"></i></div>
        <div class="rdg-flabel">${T('ПРОТИВНИКИ')}</div>
        <div class="rdg-foes" id="rdg-foes"></div>
        <div class="rdg-flabel" style="margin-top:16px">${T('ТВОЯ КОМАНДА · выбери активного')}</div>
        <div class="rdg-party" id="rdg-party"></div>
        <div class="rdg-fpow">${I(G.sword)}<span>${T('СИЛА ОТРЯДА ')}<b>${rt.F.heroes.reduce((s, h) => s + h.power, 0)}</b> · ${T('реликвии')} +${artPower(p) * 6}</span></div>
        <div class="rdg-facts2" id="rdg-facts2"></div>
        <button class="rdg-fflee" id="rdg-fflee">${I(G.back)} ${T('уйти наверх')}</button>
    </div>`;
    buildFoes(); buildParty(); renderFightActions();
    document.getElementById('rdg-fflee').onclick = () => {
        if (rt.F) clearTimeout(rt.F.watchdog);
        rt.F = null; hooks.render();
        toast('info', T('Ты выбралась наверх — виток не зачтён.'));
    };
}
export function buildFoes() {
    const el = document.getElementById('rdg-foes');
    el.innerHTML = rt.F.foes.map((f, i) => `<div class="rdg-ccard rdg-ecard ${f.isBoss ? 'boss' : ''}" data-i="${i}">
        <div class="in">${I(G.skull, 1.4).replace('<svg', '<svg class="port"')}
            <span class="role ${f.isBoss ? 'boss' : 'reg'}">${f.isBoss ? T('★ БОСС') : T('рядовой')}</span>
            <span class="intentwrap"></span>
            <div class="en">${esc(f.name)}</div>
            <div class="hp"><i></i><span class="n"></span></div>
            <div class="charlayer"></div><div class="ko-x">${I(G.x, 2.2)}</div></div>
        <div class="crest">${I(G.seal, 0)}</div><div class="fx"></div></div>`).join('');
    [...el.children].forEach((c, i) => c.onclick = () => { if (!rt.F.foes[i].ko && !rt.F.busy) { rt.F.target = i; syncFoes(); } });
    syncFoes();
}
export function buildParty() {
    const el = document.getElementById('rdg-party');
    el.innerHTML = rt.F.heroes.map((h, i) => `<div class="rdg-ccard rdg-hcard ${h.rar !== 5 ? 'r4' : ''} ${SUIT_CLASS[h.suit] || ''}" data-i="${i}" style="--e:${h.e}">
        <div class="in"><span class="aura"></span>${h.img ? `<img class="rdg-pimg fit port" src="${esc(h.img)}" alt="">` : I(G.person, 1.5).replace('<svg', '<svg class="port"')}
            <span class="ready">${T('УЛЬТА!')}</span>
            <div class="hn">${esc(h.name)}</div>
            <div class="hel"><span class="dot"></span>${esc(T(h.suit || ''))} · ${h.power}</div>
            <div class="hp"><i></i><span class="n"></span></div>
            <div class="ult"><i></i></div>
            <div class="charlayer"></div><div class="ko-x">${I(G.x, 2.2)}</div></div>
        <div class="fx"></div></div>`).join('');
    [...el.children].forEach((c, i) => c.onclick = () => { if (!rt.F.heroes[i].ko && !rt.F.busy) { rt.F.active = i; syncParty(); renderFightActions(); } });
    syncParty();
}
export function fcards(sel) { const e = document.getElementById(sel); return e ? [...e.children] : []; }
export function syncFoes() {
    const cs = fcards('rdg-foes');
    rt.F.foes.forEach((f, i) => {
        const c = cs[i]; if (!c) return;
        c.querySelector('.hp i').style.width = (Math.max(0, f.hp) / f.hpMax * 100) + '%';
        c.querySelector('.hp .n').textContent = Math.max(0, Math.round(f.hp)) + '/' + f.hpMax;
        c.querySelector('.intentwrap').innerHTML = f.ko ? '' : (f.intent.type === 'guard'
            ? `<span class="intent guard">${I(G.shield)}</span>`
            : `<span class="intent">${I(G.fist)}${f.intent.val}${f.intent.type === 'heavy' ? '⚡' : ''}</span>`);
        c.classList.toggle('sel', i === rt.F.target && !f.ko);
    });
}
export function syncParty() {
    const cs = fcards('rdg-party');
    rt.F.heroes.forEach((h, i) => {
        const c = cs[i]; if (!c) return;
        c.querySelector('.hp i').style.width = (Math.max(0, h.hp) / h.hpMax * 100) + '%';
        c.querySelector('.hp .n').textContent = Math.max(0, Math.round(h.hp)) + '/' + h.hpMax;
        c.querySelector('.ult i').style.width = h.ult + '%';
        c.classList.toggle('active', i === rt.F.active);
        c.classList.toggle('ultready', h.ult >= 100);
    });
}
export function renderFightActions() {
    const h = rt.F.heroes[rt.F.active], ready = h.ult >= 100;
    const box = document.getElementById('rdg-facts2');
    if (!box) return;
    // имя собственного умения, если ИИ его написал; иначе прежняя общая подпись
    const sk = (n, dflt) => esc(fillMacros((h.skills && h.skills[n]) || T(dflt)));
    box.innerHTML = `
        <button class="rdg-pbtn2" data-a="hit"><div class="inner"><span class="med">${I(G.fist)}</span><span class="txt"><span class="t1">${sk(0, 'Удар')}</span><span class="t2">${T('+ульта')}</span></span></div></button>
        <button class="rdg-pbtn2 skill" data-a="skill" ${h.cd > 0 ? 'disabled' : ''}><div class="inner"><span class="med">${I(G.blade)}</span><span class="txt"><span class="t1">${sk(1, 'Приём')}</span><span class="t2">${T('сильнее')}</span></span></div>${h.cd > 0 ? `<span class="cd">${h.cd}</span>` : ''}</button>
        <button class="rdg-pbtn2 guard" data-a="guard"><div class="inner"><span class="med">${I(G.shield)}</span><span class="txt"><span class="t1">${T('Защита')}</span><span class="t2">${T('−урон')}</span></span></div></button>
        <button class="rdg-pbtn2 ult ${ready ? 'ready' : ''}" data-a="ult" ${ready ? '' : 'disabled'}><div class="inner"><span class="med">${I(G.bolt)}</span><span class="txt"><span class="t1">${sk(2, 'Ульта')}</span><span class="t2">${ready ? T('по всем') : h.ult + '%'}</span></span></div></button>`;
    box.querySelectorAll('.rdg-pbtn2').forEach(b => b.onclick = () => fightAct(b.dataset.a));
}
/* --- эффекты из макета --- */
/* The number now lands the way it does in a card game: it arrives oversized and
   overshoots, snaps back, hangs long enough to be read, then drifts off. A crit gets
   its own arc — bigger, slower, and it leans as it goes. */
export function floatOn(card, txt, cls) {
    const fx = card.querySelector('.fx'); if (!fx) return;
    const d = document.createElement('div'); d.className = 'rdg-dmg ' + cls; d.textContent = txt; fx.appendChild(d);
    const crit = /crit/.test(cls);
    try {
        d.animate(crit ? [
            { transform: 'translateX(-50%) translateY(6px) scale(.3) rotate(-14deg)', opacity: 0 },
            { transform: 'translateX(-50%) translateY(-10px) scale(1.75) rotate(6deg)', opacity: 1, offset: .18 },
            { transform: 'translateX(-50%) translateY(-16px) scale(1.28) rotate(-3deg)', opacity: 1, offset: .34 },
            { transform: 'translateX(-50%) translateY(-24px) scale(1.34) rotate(0deg)', opacity: 1, offset: .62 },
            { transform: 'translateX(-50%) translateY(-64px) scale(1.1) rotate(4deg)', opacity: 0 }
        ] : [
            { transform: 'translateX(-50%) translateY(4px) scale(.45)', opacity: 0 },
            { transform: 'translateX(-50%) translateY(-14px) scale(1.4)', opacity: 1, offset: .2 },
            { transform: 'translateX(-50%) translateY(-18px) scale(1.05)', opacity: 1, offset: .36 },
            { transform: 'translateX(-50%) translateY(-24px) scale(1.1)', opacity: 1, offset: .6 },
            { transform: 'translateX(-50%) translateY(-52px) scale(.92)', opacity: 0 }
        ], { duration: crit ? 1150 : 950, easing: 'cubic-bezier(.2,.9,.3,1)' });
    } catch (e) { }
    setTimeout(() => d.remove(), crit ? 1200 : 1000);
}

/* A crit is the one moment the whole arena should notice. The struck card gets a
   shockwave ring and a hard white flash on top of its usual recoil. */
export function critFx(card) {
    try {
        if (!card) return;
        const fx = card.querySelector('.fx') || card;
        const w = document.createElement('div');
        w.className = 'rdg-critfx';
        w.innerHTML = '<span class="ring"></span><span class="ring d2"></span><span class="flash"></span>';
        fx.appendChild(w);
        card.classList.remove('card-crit');
        void card.offsetWidth;
        card.classList.add('card-crit');
        setTimeout(() => card.classList.remove('card-crit'), 620);
        setTimeout(() => w.remove(), 800);
    } catch (e) { console.warn('[Dungeons] crit fx', e); }
    Sound.crit();
}
/* The class went on the portrait alone, so a hit lit up the picture while the card
   around it sat perfectly still — the blow looked like it landed on a photograph
   rather than on the fighter. Both now react: the portrait keeps its flash, and the
   card gets the recoil. */
/* The ultimate's own moment: the caster swells and burns gold, and a wash of light
   crosses the arena behind it. Both clean themselves up, so nothing is left behind if
   the fight ends while they are still running. */
export function ultBurst(card) {
    try {
        if (card) {
            card.classList.remove('card-ult');
            void card.offsetWidth;
            card.classList.add('card-ult');
            setTimeout(() => card.classList.remove('card-ult'), 900);
        }
        const arena = document.querySelector('.rdg-arena');
        if (arena) {
            const flash = document.createElement('div');
            flash.className = 'rdg-ultflash';
            arena.appendChild(flash);
            setTimeout(() => flash.remove(), 800);
        }
    } catch (e) { console.warn('[Dungeons] ult fx', e); }
    Sound.ult();
}
/* Guarding only ever produced a floating word — the card itself gave no sign it was
   bracing. A short blue ring answers back now, so blocking reads as an action and
   not just a number. */
export function guardFx(card) {
    try {
        if (!card) return;
        card.classList.remove('card-guard');
        void card.offsetWidth;
        card.classList.add('card-guard');
        setTimeout(() => card.classList.remove('card-guard'), 620);
    } catch (e) { console.warn('[Dungeons] guard fx', e); }
    Sound.guard();
}
/* Only the target ever reacted to a blow — the one throwing it stood perfectly still.
   A quick lean-in on the attacker's own card now sells the swing; on a hero it's
   tinted with their suit (--e), so a hearts fighter and a spades fighter don't just
   deal the same damage, they visibly hit differently. */
export function strikeFx(card) {
    try {
        if (!card) return;
        card.classList.remove('card-strike');
        void card.offsetWidth;
        card.classList.add('card-strike');
        setTimeout(() => card.classList.remove('card-strike'), 400);
    } catch (e) { console.warn('[Dungeons] strike fx', e); }
    Sound.hit();
}
/* FEATURE (by request): a skill used to play the exact same lean as a plain hit —
   only the damage number told them apart. A skill costs a cooldown and charges the
   ult bar harder, so it gets its own, longer wind-up with a double flash instead of
   one, on the same suit-tinted card animation. */
export function skillFx(card) {
    try {
        if (!card) return;
        card.classList.remove('card-skill');
        void card.offsetWidth;
        card.classList.add('card-skill');
        setTimeout(() => card.classList.remove('card-skill'), 540);
    } catch (e) { console.warn('[Dungeons] skill fx', e); }
    Sound.skill();
}

export function portHit(card, kind) {
    const p2 = card.querySelector('.port');
    if (p2) { p2.classList.add(kind); setTimeout(() => p2.classList.remove(kind), 350); }
    if (card) {
        // Removed first so a second hit inside the window restarts the animation
        // instead of being swallowed by the class already being there.
        card.classList.remove('card-' + kind);
        void card.offsetWidth;
        card.classList.add('card-' + kind);
        setTimeout(() => card.classList.remove('card-' + kind), 420);
    }
}
export function embers(card, n) {
    const fx = card.querySelector('.fx'); if (!fx) return;
    for (let k = 0; k < n; k++) {
        const e = document.createElement('div'); e.className = 'rdg-ember';
        const sz = 3 + Math.random() * 4;
        e.style.width = e.style.height = sz + 'px';
        e.style.left = (25 + Math.random() * 50) + '%'; e.style.top = (45 + Math.random() * 35) + '%';
        fx.appendChild(e);
        const dx = (Math.random() - .5) * 30, dy = -(24 + Math.random() * 36);
        try { e.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 0 }], { duration: 600 + Math.random() * 500, easing: 'ease-out' }); } catch (er) { }
        setTimeout(() => e.remove(), 1150);
    }
}
export function scorch(card) {
    const inn = card.querySelector('.in'); if (!inn) return;
    const s = document.createElement('div'); s.className = 'rdg-scorch';
    const sz = 26 + Math.random() * 16;
    s.style.width = s.style.height = sz + 'px';
    s.style.left = (30 + Math.random() * 40) + '%'; s.style.top = (30 + Math.random() * 40) + '%';
    s.style.transform = 'translate(-50%,-50%)';
    inn.appendChild(s);
    try {
        s.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' },
        { opacity: .8, transform: 'translate(-50%,-50%) scale(1)', offset: .3 },
        { opacity: 0, transform: 'translate(-50%,-50%) scale(1.1)' }], { duration: 800, easing: 'ease-out' });
    } catch (e) { }
    setTimeout(() => s.remove(), 820);
}
export function burnCard(card) {
    const inn = card.querySelector('.in'); if (!inn) return;
    const b = document.createElement('div'); b.className = 'rdg-burnfx';
    b.innerHTML = '<div class="charg"></div><div class="line"></div>';
    inn.appendChild(b);
    embers(card, 12);
    setTimeout(() => card.classList.add('charred'), 600);
    setTimeout(() => b.remove(), 1000);
}
export function arenaShake() { const a = document.getElementById('rdg-arena'); if (!a) return; a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); }
/* --- ход --- */
export function fightAct(type) {
    if (!rt.F || rt.F.busy) return;
    const h = rt.F.heroes[rt.F.active];
    if (rt.F.target == null || rt.F.foes[rt.F.target].ko) { const t = rt.F.foes.findIndex(f => !f.ko); if (t < 0) return; rt.F.target = t; }
    rt.F.busy = true;
    clearTimeout(rt.F.watchdog);
    rt.F.watchdog = setTimeout(() => {
        if (rt.F && rt.F.busy) { console.warn('[Dungeons] ход завис — отпускаю'); rt.F.busy = false; endFightTurn(); }
    }, 8000);
    const fc = fcards('rdg-foes'), hc = fcards('rdg-party');
    const strike = (i, mult, critC) => {
        let dmg = Math.round(h.power * mult * rnd(.9, 1.12));
        const crit = Math.random() < critC;
        if (crit) dmg = Math.round(dmg * 1.6);
        rt.F.foes[i].hp -= dmg;
        const c = fc[i]; if (!c) return;
        portHit(c, 'hit');
        floatOn(c, (crit ? '✦ ' : '') + dmg, 'foehit' + (crit ? ' crit' : ''));
        if (crit) critFx(c);
        if (rt.F.foes[i].hp > 0) { scorch(c); embers(c, 3); }
    };
    if (type === 'hit') { strikeFx(hc[rt.F.active]); strike(rt.F.target, .16, .15); h.ult = Math.min(100, h.ult + 26); }
    else if (type === 'skill') { skillFx(hc[rt.F.active]); strike(rt.F.target, .30, .2); h.ult = Math.min(100, h.ult + 32); h.cd = 2; }
    else if (type === 'guard') { rt.F.guard = 1; h.ult = Math.min(100, h.ult + 14); if (hc[rt.F.active]) { floatOn(hc[rt.F.active], T('ЗАЩИТА'), 'block'); guardFx(hc[rt.F.active]); } }
    else if (type === 'ult') {
        /* The ultimate had nothing of its own — a shake, then the same hits as a normal
           attack. For the one move a fighter waits the whole battle to use, that is
           thin. It now announces itself: the caster flares, the arena whites out, and
           the enemies are struck one after another rather than all in the same frame,
           so the sweep is something you can watch happen. */
        ultBurst(hc[rt.F.active]);
        arenaShake();
        const alive = rt.F.foes.map((f, i) => f.ko ? -1 : i).filter(i => i >= 0);
        alive.forEach((i, k) => setTimeout(() => {
            if (!rt.F) return;                       // battle ended mid-sweep
            strike(i, .5, 1);
            const c = fc[i]; if (c) embers(c, 6);
        }, 90 + k * 110));
        h.ult = 0;
    }
    rt.F.foes.forEach((f, i) => { if (f.hp <= 0 && !f.ko) { f.ko = true; if (fc[i]) burnCard(fc[i]); } });
    syncFoes(); syncParty(); renderFightActions();
    if (!fightAlive(rt.F.foes).length) { rt.F.busy = false; setTimeout(() => fightWin(), 900); return; }
    setTimeout(enemyTurn, 820);
}
export function endFightTurn() {
    if (!rt.F) return;
    rt.F.guard = 0;
    rt.F.heroes.forEach(h => { if (h.cd > 0) h.cd--; });
    rt.F.foes.forEach(f => { if (!f.ko) foeIntent(f, rt.F.floor); });
    if (!fightAlive(rt.F.heroes).length) { rt.F.busy = false; syncParty(); setTimeout(fightLose, 500); return; }
    const act = rt.F.heroes.findIndex(h => !h.ko);
    if (!rt.F.heroes[rt.F.active] || rt.F.heroes[rt.F.active].ko) rt.F.active = act < 0 ? 0 : act;
    rt.F.busy = false; syncFoes(); syncParty(); renderFightActions();
}
export function enemyTurn() {
    if (!rt.F) return;
    const foes = fightAlive(rt.F.foes), hc = fcards('rdg-party'), fc = fcards('rdg-foes');
    let k = 0;
    const step = () => {
        try {
            if (!rt.F) return;
            // отряд мог полечь посреди хода врагов — раньше здесь бил undefined и бой замирал
            if (!fightAlive(rt.F.heroes).length) { syncParty(); rt.F.busy = false; setTimeout(fightLose, 450); return; }
            if (k >= foes.length) { endFightTurn(); return; }
            const f = foes[k]; k++;
            if (f.ko || f.intent.type === 'guard') { setTimeout(step, 260); return; }
            const alive = rt.F.heroes.map((h, i) => ({ h, i })).filter(x => !x.h.ko);
            if (!alive.length) { syncParty(); rt.F.busy = false; setTimeout(fightLose, 450); return; }
            const t = pick(alive);
            strikeFx(fc[rt.F.foes.indexOf(f)]);
            let dmg = Math.round(f.intent.val * rnd(.9, 1.15));
            if (rt.F.guard) dmg = Math.round(dmg * .45);
            t.h.hp -= dmg;
            const c = hc[t.i];
            if (c) { portHit(c, 'hurt'); floatOn(c, rt.F.guard ? dmg + ' ⛨' : String(dmg), 'herohit'); }
            if (f.intent.type === 'heavy') arenaShake();
            if (t.h.hp <= 0 && !t.h.ko) { t.h.ko = true; if (c) burnCard(c); }
            syncParty();
            setTimeout(step, 520);
        } catch (err) {
            console.error('[Dungeons] ход врагов', err);
            if (rt.F) { rt.F.busy = false; endFightTurn(); }     // что бы ни случилось — бой не замирает
        }
    };
    step();
}
export function fightOver(win) {
    const p = profile();
    if (!p || !rt.F) return;
    if (win) Sound.victory(); else Sound.defeat();
    const reward = win ? { tk: 1 + Math.floor(rt.F.floor / 4), sh: 18 + rt.F.floor * 5, mt: 2 + Math.floor(rt.F.floor / 3) } : { tk: 0, sh: Math.floor(rt.F.floor * 1.5), mt: 0 };
    p.tickets += reward.tk; p.shards += reward.sh; p.mats += reward.mt;
    p.runs += 1;
    if (win && (p.cleared.abyss || 0) < rt.F.floor) p.cleared.abyss = rt.F.floor;
    p.log.unshift({
        ts: Date.now(), dungeon: T('Кроличья нора'), reached: rt.F.floor, depth: rt.F.maxFloor,
        how: win ? 'win' : 'fail', team: [...(p.team || [])],
        text: `${T('Виток')} ${rt.F.floor}: ${win ? T('отряд выстоял') : T('отряд полёг')}${T('. Противников')} ${rt.F.foes.length}${T(', выбито')} ${rt.F.foes.filter(f => f.ko).length}.`
    });
    if (p.log.length > 20) p.log.length = 20;
    saveSettings(true);
    const host = document.getElementById('rdg-main');
    const o = document.createElement('div');
    o.className = 'rdg-fover ' + (win ? 'win' : 'lose');
    o.innerHTML = `<div class="big">${win ? T('ВИТОК ПРОЙДЕН') : T('ОТРЯД ПАЛ')}</div>
        <div class="rdg-freward"><span class="ic">${I(G.spin)}</span>+${reward.tk} ${T('круток')}
            <span class="ic">${I(G.gem)}</span>+${reward.sh} ${T('осколков')}${reward.mt ? `<span class="ic">${I(G.thread)}</span>+${reward.mt}` : ''}</div>
        <div class="rdg-fobtns"><button class="rdg-obtn gold" id="rdg-fnext">${win ? T('Глубже') : T('Ещё раз')}</button>
        <button class="rdg-obtn ghost" id="rdg-fout">${T('Наверх')}</button></div>`;
    (host || document.body).appendChild(o);
    document.getElementById('rdg-fnext').onclick = () => { o.remove(); rt.F = null; startFight(profile()); };
    document.getElementById('rdg-fout').onclick = () => { o.remove(); rt.F = null; hooks.render(); };
}
export function fightWin() { fightOver(true); }
export function fightLose() { fightOver(false); }


export function slotsHTML(p) {
    return [0, 1, 2].map(i => {
        const id = p.team[i], h = id ? heroById(p, id) : null;
        return h ? `<div class="rdg-ocard ${h.rar !== 5 ? 'r4' : ''}"><span class="rdg-orm" data-rm="${esc(h.id)}">×</span>${ocardInner(h)}</div>`
            : `<div class="rdg-oslot"><div class="rdg-osin"><div class="rdg-opl">+</div>${T('выбрать')}</div></div>`;
    }).join('');
}
export function bindSlotRemovers(p) {
    document.querySelectorAll('.rdg-oslots .rdg-orm').forEach(x => x.onclick = e => {
        e.stopPropagation();
        p.team = p.team.filter(t => t !== x.dataset.rm);
        saveSettings();
        syncTeam(p);
    });
}
export function syncTeam(p) {
    const slots = document.querySelector('.rdg-oslots');
    if (!slots) { hooks.render(); return; }
    slots.innerHTML = slotsHTML(p);
    bindSlotRemovers(p);
    document.querySelectorAll('.rdg-orost .rdg-ocard[data-id]').forEach(c => c.classList.toggle('sel', p.team.includes(c.dataset.id)));
    const tc = document.getElementById('rdg-tc');
    if (tc) tc.textContent = p.team.length;
    const pw = document.querySelector('.rdg-fpower b');
    if (pw) pw.textContent = p.team.reduce((s, id) => s + heroPower(heroById(p, id) || {}), 0);
}
