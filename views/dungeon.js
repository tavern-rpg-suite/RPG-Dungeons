import { name1 } from '../../../../../script.js';
import { getContext } from '../../../../extensions.js';
import { introHtmlFor } from '../locales/i18n.js';
import { LEG, TIER_NAME, ROG, NAV_IDS } from '../constants.js';
import {
    settings, ui, rt, hooks, T, esc, clip, toast, numLocale, groupCast, switchBlocker,
    switchWho, profileKey, profile, artById, artPower, heroById, teamPower, fillMacros,
} from '../state.js';
import { I, G, DECOR, motes, viewDecor, starBurst } from '../icons.js';
import { apiConf } from '../api.js';
import { portrait } from '../images.js';
import { forgeWorld } from '../forge.js';
import {
    curScene, startRun, nerveMaxFor, nerveFrac, nerveStage,
    pressureStage, heroDown, partyLeft, choiceTag, choose, steadyUp,
    acceptStumble, advanceStep, goDeeper, endRun, bank,
} from '../run.js';

export function NAV() { return NAV_IDS.map(n => [n[0], T(n[1]), n[2]]); }

export function stAvatar(ch) {
    const f = ch && ch.avatar;
    if (!f || f === 'none.png') return '';
    try {
        const g = getContext()?.getThumbnailUrl;
        if (typeof g === 'function') { const u = g('avatar', f); if (u) return u; }
    } catch (e) { }
    try { return '/thumbnail?type=avatar&file=' + encodeURIComponent(f); } catch (e) { return ''; }
}
/* Полоска «чей это сон». Показывается только когда выбор есть — в сольном чате
   участник один, и ряд из одного имени был бы мусором. Подпись под ним остаётся
   всегда: даже наедине полезно видеть, чей сон открыт. */
export function dreamBar() {
    const cast = groupCast();
    const now = profileKey();
    if (!now) return '';
    const mine = (nm) => {
        const pr = settings.profiles && settings.profiles[nm];
        return !!(pr && pr.forged);
    };
    if (cast.length < 2) {
        return `<div class="rdg-dream solo"><span class="rdg-dreamw">${I(G.moon, 1.5)}${T('сон')} <b>${esc(now)}</b></span></div>`;
    }
    const locked = !!switchBlocker();
    const tabs = cast.map(c => {
        const on = c.name === now;
        const av = stAvatar(c);
        const face = av
            ? `<img src="${esc(av)}" alt="" loading="lazy" onerror="this.remove()">`
            : '';
        return `<button class="rdg-who ${on ? 'on' : ''} ${mine(c.name) ? 'has' : ''}" data-who="${esc(c.name)}"
            title="${esc(mine(c.name) ? T('сон ') + c.name : T('сон ') + c.name + T(' · ещё не выкован'))}">
            <span class="rdg-whoav">${face}<i>${esc((c.name || '?').trim().charAt(0).toUpperCase())}</i></span>
            <span class="rdg-whonm">${esc(c.name)}</span></button>`;
    }).join('');
    return `<div class="rdg-dream ${locked ? 'locked' : ''}">
        <span class="rdg-dreamw">${I(G.moon, 1.5)}${T('сон')} <b>${esc(now)}</b></span>
        <div class="rdg-whos">${tabs}</div></div>`;
}
export function hdr(title, sub, right) {
    return `<div class="rdg-hdr"><div class="rdg-kh"><div class="rdg-rb">${I(G.rabbit, 1.5)}</div>
        <div><div class="rdg-t">${esc(title)}</div><div class="rdg-s">${esc(sub)}</div></div></div>
        <div class="rdg-prog">${right || ''}</div></div>${dreamBar()}`;
}
export function purse(p) {
    return `<div class="rdg-purse">
        <span class="rdg-coin">${I(G.gem, 1.4)}${T('осколки')} <b>${p.shards}</b></span>
        <span class="rdg-coin">${I(G.thread, 1.4)}${T('материалы')} <b>${p.mats}</b></span>
        <span class="rdg-coin">${I(G.coin, 1.4)}${T('крутки')} <b>${p.tickets}</b></span>
    </div>`;
}

export function loader(text) {
    return `<div class="rdg-loader"><div class="rdg-lspin">${DECOR.rune()}</div>
        <div class="rdg-ltxt">${esc(text)}</div><div class="rdg-lbar"><i></i></div>
        <div class="rdg-lsub">${T('ИИ читает карточку персонажа — это занимает 10–40 секунд')}</div></div>`;
}
export function PAGE_TEXT() { return introHtmlFor(settings.uiLang); }
export function renderForge(main, p) {
    main.innerHTML = `<div class="rdg-view">${viewDecor()}${hdr(T('КРОЛИЧЬЯ НОРА'), T('МИР ЕЩЁ НЕ ВЫКОВАН'))}
        <div class="rdg-page">
            <div class="rdg-chapno">✦</div>
            <h2 class="rdg-ptitle">${T('Здесь начинается сон')}</h2>
            ${PAGE_TEXT()}
            <div class="rdg-orn">❦</div>
            <div class="rdg-pfoot">
                ${ui.busy ? loader(T('Нора роется…')) : `<button class="rdg-forge" id="rdg-do-forge">${T('✦ Открыть нору')}</button>`}
            </div>
        </div></div>`;
    const b = document.getElementById('rdg-do-forge');
    if (b) b.onclick = forgeWorld;
}

export function renderSelect(main, p) {
    const cards = p.dungeons.map(d => {
        const prev = p.dungeons.find(x => x.tier === d.tier - 1);
        const open = d.tier === 1 || (prev && (p.cleared[prev.id] || 0) >= Math.min(LEG, prev.depth));
        const best = p.cleared[d.id] || 0;
        if (!open) {
            return `<div class="rdg-dcard lock"><span class="rdg-lk">${I(G.lock)}</span><div class="rdg-din">
                <div class="rdg-dic">${I(G[d.icon] || G.door, 1.3)}</div>
                <div class="rdg-dn">${esc(d.name)}</div><div class="rdg-dd">${esc(d.desc)}</div>
                <div class="rdg-req">${T('закрыто · пройди «')}${esc(prev ? prev.name : '')}${T('» до')} ${Math.min(LEG, prev ? prev.depth : LEG)} ${T('ходов')}</div></div></div>`;
        }
        return `<div class="rdg-dcard" data-id="${esc(d.id)}"><div class="rdg-din"><div class="rdg-shine"></div>
            <div class="rdg-dic">${I(G[d.icon] || G.door, 1.3)}</div>
            <div class="rdg-dn">${esc(d.name)}</div><div class="rdg-dd">${esc(d.desc)}</div>
            <div class="rdg-dm"><span class="rdg-pill tier">${esc(T(TIER_NAME[d.tier] || ''))}</span>
            <span class="rdg-pill">${T('до')} ${d.depth} ${T('ходов')}</span>
            ${best ? `<span class="rdg-pill best">${T('рекорд')} ${best}</span>` : ''}</div>
            ${(() => {
            // след прошлых спусков: место больше не выглядит нетронутым
            const m = p.memory && p.memory[d.id];
            if (!m || !m.visits) return '';
            return `<div class="rdg-been ${m.lastHow === 'fail' ? 'fell' : ''}">${I(G.clock, 1.6)}
                    <span>${T('спусков:')} <b>${m.visits}</b> · ${m.lastHow === 'fail' ? T('в прошлый раз сорвался') : T('в прошлый раз вышел')}</span></div>`;
        })()}</div></div>`;
    }).join('');
    main.innerHTML = `<div class="rdg-view">${viewDecor()}${hdr(T('ВЫБОР НОРЫ'), esc(clip(p.setting, 60) || T('КУДА СПУСТИМСЯ')), `${T('спусков')} <b>${p.runs}</b><br>${T('сила реликвий')} <b>${artPower(p)}</b>`)}
        ${purse(p)}<div class="rdg-label">${T('НОРЫ')}</div><div class="rdg-grid">${cards}</div>
        <div class="rdg-hint">${ui.busy ? T('НОРА ОТКРЫВАЕТСЯ…') : T('ЧЕМ ГЛУБЖЕ — ТЕМ ЛУЧШЕ ДОБЫЧА. ЗАКРЫТЫЕ ПУТИ ОТКРЫВАЮТ ПРОКАЧАННЫЕ АРТЕФАКТЫ')}</div></div>`;
    if (!ui.busy) main.querySelectorAll('.rdg-dcard[data-id]').forEach(c =>
        c.onclick = () => { const d = p.dungeons.find(x => x.id === c.dataset.id); if (d) startRun(d); });
}

export function renderRun(main, p) {
    const d = rt.run.dungeon, sc = curScene();
    const depth = d.depth;
    let trail = '';
    // след показывает всю нору: её глубина и так написана на карточке, прятать нечего
    const shown = depth;
    for (let i = 1; i <= shown; i++) {
        trail += `<span class="rdg-dot ${i < rt.run.step ? 'done' : i === rt.run.step ? 'now' : ''}"></span>`;
        if (i < shown) trail += '<span class="rdg-ln"></span>';
    }
    trail += `<span class="rdg-step">${T('ход ')}<b>${Math.min(rt.run.step, depth)}</b> / ${depth}</span>`;

    /* Давление видно, а не только считается. Шесть делений заполняются по мере спуска,
       подпись меняется словами — чтобы было понятно, что стало тяжелее, и почему
       «тихий» путь вдруг перестал быть надёжным. */
    const ps = pressureStage(rt.run);
    const PNAMES = [T('вход'), T('что-то не так'), T('нора проснулась'), T('она мешает'), T('почти без света'), T('дно')];
    const press = `<div class="rdg-press s${ps}" title="${T('чем глубже, тем хуже исход любого хода')}">
        <span class="rdg-pressl">${T('ДАВЛЕНИЕ')}</span>
        <span class="rdg-pressd">${[0,1,2,3,4,5].map(i => `<i class="${i <= ps ? 'on' : ''}"></i>`).join('')}</span>
        <span class="rdg-pressn">${PNAMES[ps]}</span></div>`;

    /* Нервы. Это и есть часы захода: тратятся на каждый ход, сильно — на провал, и на
       то, чтобы собраться после срыва. Ниже половины всё идёт хуже, на нуле заход
       окончен. Показываем запасом и словом, без процентов — числом игрок начал бы
       считать шансы, а их он знать не должен. */
    const ns = nerveStage(rt.run);
    const NNAMES = [T('на исходе'), T('едва держишься'), T('потрёпан'), T('собран'), T('свеж')];
    const nerve = `<div class="rdg-nerve n${ns}" title="${T('кончатся — заход окончен')}">
        <span class="rdg-nervel">${I(G.moon, 1.5)}${T('НЕРВЫ')}</span>
        <span class="rdg-nerved"><i style="width:${Math.round(nerveFrac(rt.run) * 100)}%"></i></span>
        <span class="rdg-nerven">${NNAMES[ns]}</span></div>`;

    const mem = (p.team || []).map(id => heroById(p, id)).filter(h => h && h.unlocked);
    const party = `<div class="rdg-pbar"><span class="rdg-pl">${T('С ТОБОЙ')}${mem.length ? T(' ИДУТ · ') + (mem.length + 1) : ''}</span>
        <div class="rdg-pmem mc"><div class="rdg-av"><div class="rdg-i"><span class="rdg-a" style="--e:#8a2c23"></span>${I(G.person, 1.5)}</div></div><span class="rdg-mn">${esc(name1 || T('Ты'))}</span></div>
        ${mem.map(h => {
        const out = heroDown(rt.run, h.id);
        return `<div class="rdg-pmem ${out ? 'out' : ''}" title="${out ? esc(h.name + T(' выбыл из захода')) : esc(h.name)}">
            <div class="rdg-av"><div class="rdg-i"><span class="rdg-a" style="--e:${out ? '#8a8070' : h.e}"></span>${I(out ? G.x : G.person, 1.5)}</div></div>
            <span class="rdg-mn">${esc(h.name)}</span></div>`;
    }).join('')}
        ${mem.length ? '' : '<span class="rdg-pl">' + T('· собери отряд во вкладке «Нора»') + '</span>'}
        <button class="rdg-backb" id="rdg-flee">${I(G.back)} ${T('сбежать')}</button></div>`;

    let body;
    if (rt.run.pendingExit) {
        body = `<div class="rdg-scene"><div class="rdg-sctop"><div class="rdg-pic">${I(G.stairs, 1.4)}</div>
            <div><div class="rdg-scname">${T('Выход рядом')}</div>
            <div class="rdg-scdesc">${T('Ты прошёл')} ${rt.run.step - 1} ${T('ходов. Отсюда ещё можно подняться и унести добычу целой. Глубже — больше осколков и круток, но сорваться будет обиднее.')}</div></div></div>
            ${rt.run.echo ? `<div class="rdg-echo ${rt.run.echoKind}">${esc(fillMacros(rt.run.echo))}</div>` : ''}</div>
            <div class="rdg-choices">
                <button class="rdg-choice" id="rdg-out"><span class="rdg-cl">${I(G.arrow)}${T('Выйти с добычей')}</span><span class="rdg-tag safe">${T('осколков')} ${rt.run.shards}</span></button>
                <button class="rdg-choice" id="rdg-deep"><span class="rdg-cl">${I(G.arrow)}${T('Глубже в нору')}</span><span class="rdg-tag risk">${T('риск · до')} ${depth} ${T('ходов')}</span></button>
            </div>`;
    } else if (rt.run.stumble) {
        /* Срыв ещё не окончателен. Можно собраться — заплатить нервами и переиграть
           этот же ход. Цена настоящая, запас один на заход, так что это решение. */
        const can = rt.run.nerve >= ROG.steadyCost;
        body = `<div class="rdg-scene"><div class="rdg-sctop"><div class="rdg-pic">${I(G.hole, 1.4)}</div>
            <div class="rdg-sctxt"><div class="rdg-scname">${T('Пошло не так')}</div>
            <div class="rdg-scdesc">${T('Ещё можно собраться и перехватить это — но сил такое стоит дорого, и их у тебя не бесконечно.')}</div></div></div>
            ${rt.run.echo ? `<div class="rdg-echo bad">${esc(fillMacros(rt.run.echo))}</div>` : ''}</div>
            <div class="rdg-choices">
                <button class="rdg-choice" id="rdg-steady" ${can ? '' : 'disabled'}><span class="rdg-cl">${I(G.bolt)}${T('Собраться и переиграть ход')}</span>
                    <span class="rdg-tag risk">${can ? T('дорого по нервам') : T('сил не хватает')}</span></button>
                <button class="rdg-choice" id="rdg-accept"><span class="rdg-cl">${I(G.arrow)}${T('Принять как есть')}</span></button>
            </div>`;
    } else if (ui.busy) {
        body = `<div class="rdg-scene"><div class="rdg-sctop"><div class="rdg-pic"><span class="rdg-spin">✦</span></div>
            <div><div class="rdg-scname">${T('Темнота впереди')}</div><div class="rdg-scdesc">${T('Нора решает, что будет дальше…')}</div></div></div></div>`;
    } else if (sc) {
        const ch = sc.choices.map((c, i) => {
            if (c.kind === 'art') {
                const a = artById(p, c.art);
                const okk = a && (a.lvl || 0) >= c.need;
                if (!okk) return `<button class="rdg-choice locked" data-i="${i}"><span class="rdg-lk">${I(G.lock)}</span>
                    <span class="rdg-cl">${esc(c.text)}</span><span class="rdg-creq">${T('закрыто · ')}${esc(a ? a.name : T('артефакт'))} ${T('ур.')} ${c.need}</span></button>`;
                return `<button class="rdg-choice" data-i="${i}"><span class="rdg-cl">${I(G.arrow)}${esc(c.text)}</span>
                    <span class="rdg-tag art">${esc(a.name)} ${T('ур.')}${a.lvl}</span></button>`;
            }
            if (c.kind === 'hero') {
                const h = heroById(p, c.hero);
                const nm = esc(c.heroName || (h ? h.name : T('спутник')));
                if (heroDown(rt.run, c.hero)) {
                    return `<button class="rdg-choice locked" data-i="${i}" disabled><span class="rdg-lk">${I(G.x)}</span>
                        <span class="rdg-cl">${esc(c.text)}</span><span class="rdg-creq">${nm} ${T('выбыл из захода')}</span></button>`;
                }
                /* Три умения спутника больше не лежат мёртвым текстом в Досье: тут
                   выбирается, ЧЕМ он действует. Цена разная, ульта одна на заход. */
                const sk = (h && h.skills) || [];
                const nmOf = (k, dflt) => esc((sk[k] && sk[k].n) || T(dflt));
                const open = ui.skillFor === i;
                if (!open) {
                    return `<button class="rdg-choice hero" data-i="${i}"><span class="rdg-cl">${I(G.bolt)}${esc(c.text)}</span>
                        <span class="rdg-tag heroT" style="--e:${h ? h.e : '#b8902f'}">${nm}</span></button>`;
                }
                return `<div class="rdg-choice hero open"><span class="rdg-cl">${I(G.bolt)}${esc(c.text)}</span>
                    <span class="rdg-tag heroT" style="--e:${h ? h.e : '#b8902f'}">${nm}</span>
                    <div class="rdg-skrow">
                        <button class="rdg-skb" data-i="${i}" data-sk="base">${I(G.fist)}<span>${nmOf(0, 'БАЗОВЫЙ')}</span></button>
                        <button class="rdg-skb" data-i="${i}" data-sk="use">${I(G.blade)}<span>${nmOf(1, 'УМЕНИЕ')}</span></button>
                        <button class="rdg-skb ult ${rt.run.ultUsed ? 'spent' : ''}" data-i="${i}" data-sk="ult" ${rt.run.ultUsed ? 'disabled' : ''}>${I(G.bolt)}<span>${rt.run.ultUsed ? T('ульта истрачена') : nmOf(2, 'УЛЬТА')}</span></button>
                    </div></div>`;
            }
            return `<button class="rdg-choice" data-i="${i}"><span class="rdg-cl">${I(G.arrow)}${esc(c.text)}</span>
                ${choiceTag(c)}</button>`;
        }).join('');
        body = `<div class="rdg-scene"><div class="rdg-sctop"><div class="rdg-pic">${I(G[sc.icon] || G.door, 1.4)}</div>
            <div class="rdg-sctxt"><div class="rdg-scname">${esc(sc.name)}</div><div class="rdg-scdesc">${esc(sc.desc)}</div></div></div>
            ${rt.run.echo ? `<div class="rdg-echo ${rt.run.echoKind}">${esc(fillMacros(rt.run.echo))}</div>` : ''}</div>
            <div class="rdg-fork">${fork(sc.choices.length)}</div><div class="rdg-choices">${ch}</div>`;
    } else body = '';

    main.innerHTML = `<div class="rdg-view">${viewDecor()}${hdr(d.name, T('ЗАХОД · ') + T(TIER_NAME[d.tier] || ''), `${T('осколки')} <b>${rt.run.shards}</b> · ${T('крутки')} <b>${rt.run.tickets}</b>`)}
        <div class="rdg-trail">${trail}</div>${press}${nerve}${party}${body}</div>`;

    const flee = document.getElementById('rdg-flee');
    if (flee) flee.onclick = () => { if (rt.run.step > 1) { endRun('flee'); } else { rt.run = null; hooks.render(); } };
    const out = document.getElementById('rdg-out'); if (out) out.onclick = () => endRun('done');
    const deep = document.getElementById('rdg-deep'); if (deep) deep.onclick = goDeeper;
    const st = document.getElementById('rdg-steady'); if (st) st.onclick = steadyUp;
    const ac = document.getElementById('rdg-accept'); if (ac) ac.onclick = acceptStumble;
    if (!ui.busy && !rt.run.pendingExit && !rt.run.stumble) {
        main.querySelectorAll('.rdg-choice:not(.locked)[data-i]').forEach(b => b.onclick = () => {
            const i = parseInt(b.dataset.i, 10);
            const c = sc && sc.choices[i];
            // у спутника сперва раскрывается, ЧЕМ он действует, и только потом ход
            if (c && c.kind === 'hero') { ui.skillFor = (ui.skillFor === i ? null : i); hooks.render(); return; }
            ui.skillFor = null;
            choose(i);
        });
        main.querySelectorAll('.rdg-skb:not([disabled])').forEach(b => b.onclick = () => {
            ui.skillFor = null;
            choose(parseInt(b.dataset.i, 10), b.dataset.sk);
        });
    }
    main.querySelectorAll('.rdg-choice.locked:not([disabled])').forEach(b => b.onclick = () => toast('info', T('Этот путь откроет прокачанный артефакт.')));
    if (!rt.run.alive) renderOver(main, p);
}

/* The old fork stretched with preserveAspectRatio="none", so every arrowhead was
   squashed sideways into a lopsided tick — worse the wider the panel got. Switching
   to "meet" fixed the shape but broke the position: "meet" preserves the viewBox's
   own aspect ratio, so on a wide panel the whole drawing shrinks to fit the row's
   height and sits centred in a narrow strip — the outer lines never reach the left
   and right choices at all.

   Split in two now: the connecting lines stay in one stretched SVG (a slightly
   skewed curve is not something anyone notices), but each arrowhead is its own
   tiny SVG with its own default aspect ratio, placed by percentage on top. It
   always reaches its choice, and it never loses its shape getting there. */
export function fork(n) {
    const cols = n <= 1 ? [50]
        : n === 2 ? [25, 75]
        : n === 3 ? [16, 50, 84]
        : [12, 37, 63, 88];

    let lines = '', heads = '';
    for (let i = 0; i < n; i++) {
        const x = cols[i] ?? 50;
        // A gentle S from the stem out to the column, ending just above the card.
        lines += `<path d="M50 3 C50 16, ${x} 15, ${x} 27" fill="none" stroke="var(--gold-deep)" stroke-width="1.3" stroke-linecap="round" opacity=".75" vector-effect="non-scaling-stroke"/>`;
        heads += `<svg class="rdg-forkhead" style="left:${x}%" viewBox="0 0 10 10"><path d="M1.5 1 L5 5 L8.5 1" fill="none" stroke="var(--gold-deep)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    return `<svg class="rdg-forklines" viewBox="0 0 100 32" preserveAspectRatio="none"><circle cx="50" cy="3" r="2.4" fill="var(--oxblood)"/>${lines}</svg>${heads}`;
}

export function renderOver(main, p) {
    const isFail = !!rt.run.failed;
    const o = document.createElement('div');
    o.className = 'rdg-over';
    const items = [];
    if (rt.run.shards) items.push(['gem', `${T('осколки +')}${rt.run.shards}`]);
    if (rt.run.mats) items.push(['thread', `${T('материалы +')}${rt.run.mats}`]);
    o.innerHTML = `${motes(10)}<div class="rdg-big ${isFail ? 'fail' : ''}">${isFail ? T('НОРА НЕ ОТПУСТИЛА') : T('ВЫХОД ИЗ НОРЫ')}</div>
        <div class="rdg-sub">${isFail
            ? `${T('Ты сорвался на')}${rt.run.step - 1}${T('м ходу. Половина добычи осталась в темноте — но нора запомнила тебя, и в следующий раз ты будешь знать больше.')}`
            : `${T('Ты прошёл')} ${rt.run.step - 1} ${T('ходов из')} ${rt.run.dungeon.depth}. ${T('Добыча твоя.')}`}</div>
        ${items.length ? `<div class="rdg-loot">${items.map((it, i) => `<div class="rdg-it" style="animation-delay:${.05 + i * .13}s"><div class="rdg-in">${I(G[it[0]], 1.2)}<div class="rdg-nm">${esc(it[1])}</div></div></div>`).join('')}</div>` : ''}
        ${rt.run.tickets ? `<div class="rdg-reward-tk"><span class="rdg-tic">${I(G.coin)}</span>+${rt.run.tickets} ${rt.run.tickets % 10 === 1 && rt.run.tickets % 100 !== 11 ? T('крутка') : [2, 3, 4].includes(rt.run.tickets % 10) && ![12, 13, 14].includes(rt.run.tickets % 100) ? T('крутки') : T('круток')}</div>` : ''}
        <div class="rdg-obtns"><button class="rdg-obtn gold" id="rdg-again">${T('Новый заход')}</button>
        <button class="rdg-obtn ghost" id="rdg-leave">${T('К норам')}</button></div>`;
    main.appendChild(o);
    if (!isFail) starBurst(o);
    o.querySelector('#rdg-again').onclick = () => { const d = rt.run.dungeon; rt.run = null; startRun(d); };
    o.querySelector('#rdg-leave').onclick = () => { rt.run = null; ui.mode = 'nora'; hooks.render(); };
}
