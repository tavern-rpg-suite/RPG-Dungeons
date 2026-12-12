import { ROG, SUIT_CLASS } from '../constants.js';
import { settings, ui, rt, hooks, T, esc, toast, profile, heroById, heroPower, teamPower, saveSettings } from '../state.js';
import { I, G, DECOR, filiCorners, viewDecor, starBurst, sky, Sound } from '../icons.js';
import { portrait } from '../images.js';
import { forgeHeroes, autoForgeHeroes, retryForgeHeroes, seedHeroes, doPull } from '../forge.js';
import { ocardInner, startFight, slotsHTML, bindSlotRemovers, syncTeam } from '../combat.js';
import { hdr, purse, loader } from './dungeon.js';

export function featInner(h, showName) {
    return `<div class="rdg-fin">${h.img ? portrait(h, 'fit') : I(G.person, 1).replace('<svg', '<svg class="rdg-fpor"')}<div class="rdg-fshine"></div></div>
        ${filiCorners()}<div class="rdg-fcrest">${I(G.seal, 0)}</div>
        <div class="rdg-fplate">${showName ? `<div class="rdg-fnm">${esc(h.name)}</div>` : ''}<div class="rdg-fstars">${'★'.repeat(h.rar || 4)}</div></div>`;
}

export function gachaStatus(p) {
    if (rt.drawQueue) return `<div class="rdg-gstat busy"><span class="rdg-gsp">${I(G.spin)}</span>
        ${T('ИИ РИСУЕТ КАРТИНКИ ·')} ${rt.drawQueue.done + 1} ${T('ИЗ')} ${rt.drawQueue.total}
        <span class="rdg-gsub">${T('портреты спутников и карточки реликвий · можно не ждать')}</span></div>`;
    const stubs = p.heroes.filter(h => h.stub).length;
    if (!stubs) return `<div class="rdg-note">${T('ПОРТРЕТЫ, БАННЕР И ЛОР ПЕРСОНАЖЕЙ ГЕНЕРИРУЕТ ИИ ПО КАРТЕ ПЕРСОНАЖА')}</div>`;
    if (rt.heroForgeState === 'busy' || ui.busy)
        return `<div class="rdg-gstat busy"><span class="rdg-gsp">${I(G.spin)}</span>
            ${T('ИИ ПРИДУМЫВАЕТ СПУТНИКОВ')}<span class="rdg-dots"><i>.</i><i>.</i><i>.</i></span>
            <span class="rdg-gsub">${T('обычно 10–40 секунд · крутить можно уже сейчас')}</span></div>`;
    if (rt.heroForgeState === 'nokey')
        return `<div class="rdg-gstat bad">${T('НЕ УКАЗАН API-КЛЮЧ — СПУТНИКИ БЕЗ ИМЁН')}
            <span class="rdg-gsub">${T('настройки расширения → «🐇 Кроличья нора» → ключ, потом повтори')}</span>
            <button class="rdg-gretry" id="rdg-retry">${I(G.spin)} ${T('Повторить')}</button></div>`;
    if (rt.heroForgeState === 'fail')
        return `<div class="rdg-gstat bad">${T('ИИ НЕ ОТВЕТИЛ — СПУТНИКИ ОСТАЛИСЬ БЕЗ ИМЁН')}
            <span class="rdg-gsub">${T('крутки и бой работают, имена можно доковать в любой момент')}</span>
            <button class="rdg-gretry" id="rdg-retry">${I(G.spin)} ${T('Повторить')}</button></div>`;
    return `<div class="rdg-gstat"><span>${T('СПУТНИКИ ЕЩЁ БЕЗ ИМЁН')}</span>
        <button class="rdg-gretry" id="rdg-retry">${I(G.spin)} ${T('Оживить спутников')}</button></div>`;
}
export function renderGacha(main, p) {
    seedHeroes(p);
    autoForgeHeroes(p);
    if (!p.heroes || !p.heroes.length) {
        main.innerHTML = `${sky(40)}<div class="rdg-view rdg-gv">${hdr(T('ПРИЗЫВ'), T('ЗАЛ ЕЩЁ ПУСТ'))}
            <div class="rdg-mod"><div class="rdg-mic">${I(G.gacha, 1.5)}</div>
            <div class="rdg-mt">${T('СПУТНИКИ НЕ ВЫКОВАНЫ')}</div>
            <div class="rdg-md">${T('ИИ прочитает карточку и придумает шесть спутников — хранителей твоих артефактов. Они будут выпадать из круток.')}</div>
            ${ui.busy ? loader(T('Кузница кует спутников…')) : `<button class="rdg-forge" id="rdg-do-heroes">${T('✦ Выковать спутников')}</button>`}</div></div>`;
        const b = document.getElementById('rdg-do-heroes');
        if (b) b.onclick = forgeHeroes;
        return;
    }
    if (ui.gview === 'reveal' && ui.gres) { renderReveal(main, p); return; }
    const fives = p.heroes.filter(h => h.rar === 5), fours = p.heroes.filter(h => h.rar !== 5);
    const center = fives[0] || p.heroes[0];
    const left = fours[0] || fives[1] || p.heroes[1] || center;
    const right = fours[1] || fours[0] || p.heroes[2] || center;
    main.innerHTML = `${sky(40)}<div class="rdg-view rdg-gv">
      <div class="rdg-topbar">
        <div class="rdg-cur spin"><span class="rdg-cic">${I(G.spin)}</span>${p.tickets}</div>
        <div class="rdg-cur gem"><span class="rdg-cic">${I(G.gem)}</span>${p.shards}</div>
        <div class="rdg-cur coin"><span class="rdg-cic">${I(G.thread)}</span>${p.mats}</div>
      </div>
      <div class="rdg-banner"><div class="rdg-banner-in">
        <div class="rdg-brays"></div><div class="rdg-halo"></div>
        <div class="rdg-ring">${DECOR.rune()}</div>
        <div class="rdg-fcorner tl">${DECOR.fili()}</div><div class="rdg-fcorner tr">${DECOR.fili()}</div>
        <div class="rdg-fcorner bl">${DECOR.fili()}</div><div class="rdg-fcorner br">${DECOR.fili()}</div>
        <div class="rdg-nameplate"><div class="rdg-np-name">${esc(center.name)}</div><div class="rdg-np-stars">${'★'.repeat(center.rar || 5)}</div></div>
      </div>
      <div class="rdg-gchar">
        <div class="rdg-featcard side left">${featInner(left, true)}</div>
        <div class="rdg-featcard side right">${featInner(right, true)}</div>
        <div class="rdg-featcard center">${featInner(center, false)}</div>
        <span class="rdg-spk" style="left:15%;top:26%;width:15px;height:15px">${I(G.star, 0)}</span>
        <span class="rdg-spk" style="right:13%;top:30%;width:12px;height:12px">${I(G.star, 0)}</span>
        <span class="rdg-spk" style="right:24%;top:64%;width:10px;height:10px">${I(G.star, 0)}</span>
        <span class="rdg-spk" style="left:22%;top:60%;width:9px;height:9px">${I(G.star, 0)}</span>
        <div class="rdg-toptag">${I(G.star, 0)} ${esc(T(center.suit || ''))} · ${T('ЛИМИТ-БАННЕР')}</div>
      </div></div>
      <div class="rdg-pity"><span>${T('До гаранта 5★:')} <b>${Math.max(1, 40 - (p.pity5 || 0))}</b></span><span>${T('Гарант 4★ через:')} <b>${Math.max(0, 8 - (p.pity4 || 0))}</b></span></div>
      <div class="rdg-prow">
        <button class="rdg-pbtn" id="rdg-p1"><div class="rdg-pin2"><span class="rdg-med">${I(G.star, 0)}</span>
          <span class="rdg-ptxt"><span class="rdg-t1">${T('Крутка ×1')}</span><span class="rdg-t2">${I(G.spin)} ${T('1 крутка')}</span></span></div><span class="rdg-sheen"></span></button>
        <button class="rdg-pbtn x10" id="rdg-p10"><span class="rdg-pbadge">${T('ГАРАНТ 4★+')}</span><div class="rdg-pin2"><span class="rdg-med">${I(G.seal, 0)}</span>
          <span class="rdg-ptxt"><span class="rdg-t1">${T('Крутка ×10')}</span><span class="rdg-t2">${I(G.spin)} ${T('10 круток')}</span></span></div><span class="rdg-sheen"></span></button>
      </div>
      ${gachaStatus(p)}</div>`;
    const rt = document.getElementById('rdg-retry');
    // единственный путь обратно в автоковку после неудачи — отсюда
    if (rt) rt.onclick = () => retryForgeHeroes();
    document.getElementById('rdg-p1').onclick = () => doPull(1);
    document.getElementById('rdg-p10').onclick = () => doPull(10);
}
export function ccCorners() {
    return `<span class="rdg-cc tl">${DECOR.fili()}</span><span class="rdg-cc tr">${DECOR.fili()}</span><span class="rdg-cc bl">${DECOR.fili()}</span><span class="rdg-cc br">${DECOR.fili()}</span>`;
}
export function gcardHTML(x, i, many) {
    const por = x.hero ? G.person : (x.kind === 'shards' ? G.gem : G.thread);
    const tilt = many ? ((i % 5) - 2) * 2.2 : 0;
    const rc = x.r === 5 ? '#e8c667' : x.r === 4 ? '#b0803f' : '#c9b587';
    return `<div class="rdg-gcard r${x.r}" data-i="${i}" style="--d:${(i * 0.05).toFixed(2)}s;--tl:${tilt}deg">
      <div class="rdg-grays" style="color:${rc}"></div>
      <div class="rdg-card3d">
        <div class="rdg-cside rdg-cback"><div class="rdg-rune">${DECOR.rune()}</div>${ccCorners()}<div class="rdg-medal">${I(G.seal, 0)}</div></div>
        <div class="rdg-cside rdg-cfront">
          ${x.isNew ? '<span class="rdg-newb">NEW</span>' : ''}${x.dupe ? '<span class="rdg-newb dup">' + T('＋ЗВЕЗДА') + '</span>' : ''}
          <div class="rdg-crestS">${I(G.seal, 0)}</div>
          <div class="rdg-cart">${x.img ? portrait({ img: x.img }, 'fit') : I(por, 1.2).replace('<svg', '<svg class="rdg-cpor"')}${ccCorners()}<span class="rdg-csheen"></span></div>
          <div class="rdg-cplate"><div class="rdg-cnm">${esc(x.nm)}</div><div class="rdg-crl">${esc(x.rl || '')}${x.kind ? ` ×${x.n}` : ''}</div><div class="rdg-cst">${'★'.repeat(x.r)}</div></div>
        </div></div></div>`;
}
export function renderReveal(main, p) {
    const many = ui.gres.length > 1;
    main.innerHTML = `${sky(40)}<div class="rdg-view rdg-gv"><div class="rdg-reveal">
        <div class="rdg-rtop">${T('✦ РЕЗУЛЬТАТ ПРИЗЫВА ✦')}</div>
        <div class="rdg-cards ${many ? '' : 'one'}" id="rdg-cards">${ui.gres.map((x, i) => gcardHTML(x, i, many)).join('')}</div>
        <div class="rdg-rhint" id="rdg-rhint">${T('нажми на карту · или')} <b id="rdg-flipall">${T('ОТКРЫТЬ ВСЁ ✦')}</b></div>
        <div class="rdg-ractions" id="rdg-racts" style="visibility:hidden">
            <button class="rdg-obtn gold" id="rdg-gagain">${T('Крутить ещё')}</button>
            <button class="rdg-obtn ghost" id="rdg-ghome">${T('К баннеру')}</button>
        </div></div></div>`;
    main.querySelectorAll('.rdg-gcard').forEach(el => el.addEventListener('click', () => flipGcard(el)));
    const flipall = document.getElementById('rdg-flipall');
    if (flipall) flipall.onclick = () => document.querySelectorAll('.rdg-gcard:not(.flip)').forEach((el, k) => setTimeout(() => flipGcard(el), k * 140));
    const again = document.getElementById('rdg-gagain'), home = document.getElementById('rdg-ghome');
    if (again) again.onclick = () => doPull(ui.gres.length);
    if (home) home.onclick = () => { ui.gview = 'banner'; ui.gres = null; hooks.render(); };
}
export function flipGcard(el) {
    if (!ui.gres || el.classList.contains('flip')) return;
    el.classList.add('flip');
    const x = ui.gres[+el.dataset.i];
    if (x.r === 5) Sound.rare(); else Sound.reveal();
    setTimeout(() => {
        gcardBurst(el, x.r);
        if (x.r >= 4) sparkle(el, x.r === 5 ? 14 : 8, x.r === 5 ? '#e8c667' : '#b0803f');
        if (x.r === 5) { flashScreen(); queueSplash(x); }
    }, 250);
    ui.gflip++;
    if (ui.gflip >= ui.gres.length) setTimeout(() => {
        const a = document.getElementById('rdg-racts'); if (a) a.style.visibility = 'visible';
        const h = document.getElementById('rdg-rhint'); if (h) h.style.visibility = 'hidden';
    }, 500);
}
export function gcardBurst(el, r) {
    if (r === 5) { const ry = el.querySelector('.rdg-grays'); if (ry) ry.classList.add('go'); }
    const b = document.createElement('div'); b.className = 'rdg-gburst'; el.appendChild(b);
    const c0 = r === 5 ? 'rgba(232,198,103,.9)' : r === 4 ? 'rgba(176,128,63,.85)' : 'rgba(160,140,100,.6)';
    const c1 = r === 5 ? 'rgba(232,198,103,0)' : r === 4 ? 'rgba(176,128,63,0)' : 'rgba(160,140,100,0)';
    try { b.animate([{ boxShadow: `0 0 0 0 ${c0}`, opacity: 1 }, { boxShadow: `0 0 40px 22px ${c1}`, opacity: 0 }], { duration: 640, easing: 'ease-out' }); } catch (e) { }
    setTimeout(() => b.remove(), 660);
}
export function sparkle(el, n, color) {
    for (let k = 0; k < n; k++) {
        const s = document.createElement('div'); s.className = 'rdg-spk2';
        const sz = 6 + Math.random() * 10;
        s.style.cssText = `width:${sz}px;height:${sz}px;color:${color};left:${20 + Math.random() * 60}%;top:${15 + Math.random() * 55}%`;
        s.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.6 6.6 7 .5-5.4 4.5 1.8 6.8L12 17.2 6 20.9l1.8-6.8L2.4 9.1l7-.5z"/></svg>`;
        el.appendChild(s);
        const dx = (Math.random() - .5) * 50, dy = (Math.random() - .5) * 50;
        try {
            s.animate([{ transform: 'scale(.2) rotate(0)', opacity: 0 }, { transform: 'scale(1) rotate(90deg)', opacity: 1, offset: .4 },
            { transform: `translate(${dx}px,${dy}px) scale(.3) rotate(180deg)`, opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'ease-out' });
        } catch (e) { }
        setTimeout(() => s.remove(), 1300);
    }
}
export function queueSplash(x) { rt.splashQ.push(x); if (!rt.splashing) nextSplash(); }
export function nextSplash() { if (!rt.splashQ.length) { rt.splashing = false; return; } rt.splashing = true; heroSplash(rt.splashQ.shift()); }
export function heroSplash(x) {
    const host = document.getElementById('rdg-main');
    const p = profile();
    const h = x.hero ? heroById(p, x.hero) : null;
    const o = document.createElement('div');
    o.className = 'rdg-splash';
    o.innerHTML = `<div class="rdg-spflash"></div><div class="rdg-sprays"></div><div class="rdg-sphalo"></div>
        <div class="rdg-featcard big">${featInner(h || { name: x.nm, rar: 5 }, false)}</div>
        <div class="rdg-spname"><div class="rdg-spn">${esc(x.nm)}</div><div class="rdg-spr">${esc(x.rl || '')}${x.isNew ? ' · NEW' : T(' · ПРОБУЖДЕНИЕ')}</div><div class="rdg-sps">★★★★★</div></div>
        <div class="rdg-sphint">${T('нажми, чтобы продолжить')}</div>`;
    (host || document.body).appendChild(o);
    setTimeout(() => {
        for (let k = 0; k < 34; k++) {
            const spk = document.createElement('div'); spk.className = 'rdg-spk2';
            const sz = 10 + Math.random() * 18;
            spk.style.cssText = `width:${sz}px;height:${sz}px;color:#f4dd97;left:50%;top:44%;z-index:9`;
            spk.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.6 6.6 7 .5-5.4 4.5 1.8 6.8L12 17.2 6 20.9l1.8-6.8L2.4 9.1l7-.5z"/></svg>`;
            o.appendChild(spk);
            const a = Math.random() * 6.28, r = 120 + Math.random() * 180, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
            try {
                spk.animate([{ transform: 'translate(-50%,-50%) scale(.2) rotate(0)', opacity: 0 },
                { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(1) rotate(130deg)`, opacity: 1, offset: .5 },
                { transform: `translate(calc(-50% + ${dx * 1.25}px),calc(-50% + ${dy * 1.25}px)) scale(.3) rotate(240deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 500, easing: 'ease-out' });
            } catch (e) { }
            setTimeout(() => spk.remove(), 1650);
        }
    }, 300);
    o.addEventListener('click', () => { o.remove(); nextSplash(); });
}
export function flashScreen() {
    const host = document.getElementById('rdg-main');
    if (!host) return;
    let f = host.querySelector('.rdg-flash');
    if (!f) { f = document.createElement('div'); f.className = 'rdg-flash'; host.appendChild(f); }
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
}

/* ============================================================
   НОРА — сбор отряда + вход вниз (объединённая вкладка боя)
   ============================================================ */

export function renderAbyss(main, p) {
    seedHeroes(p);
    p.team = (p.team || []).filter(id => { const h = heroById(p, id); return h && h.unlocked; }).slice(0, 3);
    const best = Math.max(0, ...Object.values(p.cleared || {}).map(Number).filter(Number.isFinite));
    const maxd = Math.max(10, ...p.dungeons.map(d => d.depth || 10));
    const slots = slotsHTML(p);
    const unlocked = p.heroes.filter(h => h.unlocked);
    const roster = p.heroes.length ? p.heroes.map(h => {
        if (!h.unlocked) return `<div class="rdg-ocard lock"><span class="rdg-olk">${I(G.lock)}</span>${filiCorners()}
            <div class="rdg-oin"><div class="rdg-oq">?</div></div><div class="rdg-ovia">${T('в Призыве')}</div></div>`;
        const sel = p.team.includes(h.id);
        return `<div class="rdg-ocard ${h.rar !== 5 ? 'r4' : ''} ${sel ? 'sel' : ''}" data-id="${esc(h.id)}"><span class="rdg-ocheck">${I(G.check, 3)}</span>${ocardInner(h)}</div>`;
    }).join('') : '';
    main.innerHTML = `<div class="rdg-view">${viewDecor()}
        ${hdr(T('КРОЛИЧЬЯ НОРА'), T('ВНИЗ ПО СПИРАЛИ · СБОР ОТРЯДА'), `${T('достигнут')}<br><b>${T('ход ')}${best}</b> / ${maxd}`)}
        <div class="rdg-depthbar"><i style="width:${Math.min(100, best / maxd * 100)}%"></i></div>
        <div class="rdg-label">${T('ОТРЯД · ')}<span id="rdg-tc">${p.team.length}</span> / 3</div>
        <div class="rdg-oslots">${slots}</div>
        <div class="rdg-label">${T('ДОСТУПНЫЕ ГЕРОИ · ТАПНИ, ЧТОБЫ ДОБАВИТЬ')}</div>
        ${p.heroes.length ? `<div class="rdg-orost">${roster}</div>` : `<div class="rdg-hint">${T('СПУТНИКИ ЕЩЁ НЕ ВЫКОВАНЫ — ЗАГЛЯНИ В ПРИЗЫВ')}</div>`}
        ${p.heroes.length && !unlocked.length ? `<div class="rdg-hint">${T('ГЕРОИ ВЫПАДАЮТ ИЗ КРУТОК В ПРИЗЫВЕ — НО ВНИЗ МОЖНО И ОДНОЙ')}</div>` : ''}
        <div class="rdg-foot">
            <div class="rdg-fpower">${I(G.sword)}<span>${T('СИЛА ОТРЯДА ')}<b>${p.team.reduce((s, id) => s + heroPower(heroById(p, id) || {}), 0)}</b><span class="h">${T('снижает шанс срыва в норе')}</span></span></div>
            <button class="rdg-enter" id="rdg-enter">${T('Вниз')} ${I(G.arrow)}</button>
        </div></div>`;
    bindSlotRemovers(p);
    main.querySelectorAll('.rdg-ocard[data-id]').forEach(c => c.onclick = () => {
        const id = c.dataset.id;
        if (p.team.includes(id)) p.team = p.team.filter(t => t !== id);
        else { if (p.team.length >= 3) { toast('info', T('В отряде не больше трёх.')); return; } p.team.push(id); }
        saveSettings();
        syncTeam(p);                                  // точечно: слоты, галочки, сила — без перерисовки экрана
    });
    document.getElementById('rdg-enter').onclick = () => startFight(p);
}
