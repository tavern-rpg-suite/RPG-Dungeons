import { ART_COST, ART_MAX, VERSION, SCROLL_AREAS } from './constants.js';
import {
    settings, ui, rt, T, esc, toast, numLocale, switchWho, profileKey,
    profile, artPower, inChat, saveSettings,
} from './state.js';
import { I, G, shellDecor, RABBIT_SOLID } from './icons.js';
import { cancelAI, clearAllBusy, usageTotal } from './api.js';
import { NAV, renderForge, renderSelect, renderRun, renderOver } from './views/dungeon.js';
import { renderGacha, renderReveal, renderAbyss } from './views/gacha.js';
import { renderFight } from './combat.js';
import { renderRoster } from './views/dossier.js';

export function detachShell(shell) {
    // окно центрируется флексом; пока не открепим его в абсолютные координаты,
    // left/top считаются ОТ центра — отсюда и прыжок в сторону
    if (shell.dataset.free) return;
    const r = shell.getBoundingClientRect();
    shell.style.position = 'fixed';
    shell.style.left = r.left + 'px';
    shell.style.top = r.top + 'px';
    shell.style.margin = '0';
    shell.dataset.free = '1';
}
export function clampShell(shell, x, y, dims) {
    // dims позволяет не читать offsetWidth/Height на каждое движение мыши —
    // размер окна не меняется во время перетаскивания, мерить его каждый раз незачем
    const w = dims ? dims.w : shell.offsetWidth, h = dims ? dims.h : shell.offsetHeight;
    return {
        x: Math.max(120 - w, Math.min(window.innerWidth - 120, x)),
        y: Math.max(0, Math.min(window.innerHeight - 60, y))
    };
}
export function makeDraggable(shell) {
    if (!shell) return;
    const start = e => {
        // тянем только за саму рамку и за ручку, не за содержимое и кнопки
        if (e.target.closest('.rdg-main, .rdg-rail, .rdg-x, button, input, textarea, select, a')) return;
        if (e.button !== undefined && e.button !== 0) return;
        detachShell(shell);
        const t = e.touches ? e.touches[0] : e;
        const r = shell.getBoundingClientRect();
        const ox = t.clientX - r.left, oy = t.clientY - r.top;   // теперь честная разница от угла окна
        const dims = { w: shell.offsetWidth, h: shell.offsetHeight };   // once, not on every move
        shell.classList.add('rdg-dragging');
        const move = ev => {
            const q = ev.touches ? ev.touches[0] : ev;
            const pos = clampShell(shell, q.clientX - ox, q.clientY - oy, dims);
            rt.shellPos = pos;
            shell.style.left = pos.x + 'px';
            shell.style.top = pos.y + 'px';
            if (ev.cancelable) ev.preventDefault();
        };
        const up = () => {
            shell.classList.remove('rdg-dragging');
            document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
            document.removeEventListener('touchmove', move); document.removeEventListener('touchend', up);
        };
        document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
        document.addEventListener('touchmove', move, { passive: false }); document.addEventListener('touchend', up);
        if (e.cancelable) e.preventDefault();     // без этого браузер начинает выделять текст
    };
    shell.addEventListener('mousedown', start);
    shell.addEventListener('touchstart', start, { passive: false });
    // двойной клик по рамке возвращает окно в центр
    shell.addEventListener('dblclick', e => {
        if (e.target.closest('.rdg-main, .rdg-rail, button, input, textarea, select, a')) return;
        shell.removeAttribute('style'); delete shell.dataset.free; rt.shellPos = null;
        toast('info', T('Окно вернулось в центр.'));
    });
}
// Как в RPG Map & Locations Engine: кнопка прячется на приветственном экране Таверны

export function ensureUI() {
    if (!document.getElementById('rdg-modal')) {
        const m = document.createElement('div');
        m.id = 'rdg-modal';
        m.innerHTML = `<div class="rdg-shell" id="rdg-shell">${shellDecor()}<div class="rdg-grip" id="rdg-grip" title="${T("Перетащи окно")}"></div>
            <div class="rdg-ver">v${VERSION}</div><div class="rdg-x" id="rdg-close">✕</div>
            <div class="rdg-rail" id="rdg-rail"></div><div class="rdg-main" id="rdg-main"></div></div>`;
        document.body.appendChild(m);
        // delegated + namespaced: ten sibling extensions do blanket .off('click') on close buttons
        jQuery(document).off('click.rdg').on('click.rdg', '#rdg-close', closeHub);
        // полоска «чей сон» пересобирается на каждой перерисовке, поэтому обработчик
        // делегированный и вешается один раз — иначе его пришлось бы вешать в шести
        // функциях отрисовки, которые зовут hdr()
        jQuery(document).on('click.rdg', '#rdg-main .rdg-who', function () { switchWho(this.dataset.who); });
        makeDraggable(document.getElementById('rdg-shell'));
    }
    let box = jQuery('#rpg-buttons-container');
    if (!box.length) {
        box = jQuery('<div id="rpg-buttons-container" style="position:fixed; bottom:20px; right:20px; display:flex; gap:15px; z-index:3000;"></div>');
        jQuery('body').append(box);
    }
    if (!jQuery('#rdg-btn').length) {
        const b = jQuery(`<div class="rpg-floating-btn" id="rdg-btn" title="${T('Кроличья нора')}" style="position:static; width:50px; height:50px; margin:0; display:flex;">${RABBIT_SOLID}</div>`);
        box.append(b);
        b.on('click', toggleHub);
    }
    // кнопка живёт только внутри чата: на главном экране Таверны её быть не должно
    jQuery('#rdg-btn').attr('title', T('Кроличья нора')).toggle(!!settings.enabled && inChat());
}
export function toggleHub() {
    const m = document.getElementById('rdg-modal');
    if (m && jQuery(m).hasClass('rdg-open')) closeHub(); else openHub();
}
/* FEATURE (by request): a small "welcome back" note on opening the hub — it only
   ever summarises resources that are genuinely already sitting there (tickets,
   shards, a relic ready to level). No idle/offline generation is invented; this
   is a greeting, not a new mechanic. Quiet if you were just here a minute ago. */
export function welcomeBack() {
    try {
        const p = profile();
        if (!p || !p.forged) return;
        const now = Date.now();
        const away = now - (p.lastSeen || now);
        p.lastSeen = now;
        saveSettings();
        if (away < 5 * 60 * 1000) return;                 // была только что — не докучаем
        const bits = [];
        if (p.tickets > 0) bits.push(`${p.tickets} ${T('круток')}`);
        if (p.shards > 0) bits.push(`${p.shards} ${T('осколков')}`);
        const canUpgrade = (p.artifacts || []).some(a => (a.lvl || 0) < ART_MAX && p.shards >= (ART_COST[(a.lvl || 0) + 1] || Infinity));
        const mins = Math.round(away / 60000);
        const when = mins < 60 ? `${mins} ${T('мин. назад')}`
            : mins < 60 * 24 ? `${Math.round(mins / 60)} ${T('ч. назад')}`
                : `${Math.round(mins / 60 / 24)} ${T('дн. назад')}`;
        let msg = `${T('С возвращением!')} (${when})`;
        if (bits.length) msg += ` ${T('У тебя наготове:')} ${bits.join(', ')}.`;
        if (canUpgrade) msg += ` ${T('Есть что прокачать среди реликвий.')}`;
        toast('info', msg);
    } catch (e) { console.warn('[Dungeons] welcome back', e); }
}
export function openHub() {
    const sh = document.getElementById('rdg-shell');
    if (sh && rt.shellPos) {
        const pos = clampShell(sh, rt.shellPos.x, rt.shellPos.y);   // окно таверны могли уменьшить
        sh.style.position = 'fixed'; sh.style.margin = '0';
        sh.style.left = pos.x + 'px'; sh.style.top = pos.y + 'px';
        sh.dataset.free = '1';
    } ui.profileKey = profileKey(); welcomeBack(); jQuery('#rdg-modal').addClass('rdg-open'); render(); }
export function closeHub() { jQuery('#rdg-modal').removeClass('rdg-open'); }

// BUG FIX (opt. audit): a full render() rebuilds #rdg-main's innerHTML, which resets
// every scroll position inside it to 0 — upgrade a relic at the bottom of a long
// panel, or run a GM action, and the view you were reading jumps back to the top.
// Grabbed before the rebuild, restored after, exactly like any other scrollable list.

export function grabScroll(root) {
    const out = [];
    try {
        if (!root) return out;
        if (root.scrollTop > 0) out.push({ sel: null, i: 0, top: root.scrollTop });
        SCROLL_AREAS.forEach(sel => {
            root.querySelectorAll(sel).forEach((el, i) => {
                if (el.scrollTop > 0) out.push({ sel, i, top: el.scrollTop });
            });
        });
    } catch (e) { /* никогда не ронять перерисовку */ }
    return out;
}
export function restoreScroll(root, saved) {
    if (!root || !saved || !saved.length) return;
    try {
        saved.forEach(s => {
            const el = s.sel ? root.querySelectorAll(s.sel)[s.i] : root;
            if (el) el.scrollTop = s.top;   // короче стал — браузер обрежет сам
        });
    } catch (e) { }
}
export function render() {
    const main = document.getElementById('rdg-main');
    if (!main) return;
    const savedScroll = grabScroll(main);
    main.classList.toggle('rdg-working', !!ui.busy);
    renderStopBar();
    const screen = [ui.mode, rt.run ? 'run' : '', rt.F ? 'fight' : '', ui.gview].join('|');
    main.classList.toggle('rdg-quiet', screen === rt.lastScreen);   // тот же экран — без въезда и мерцания
    rt.lastScreen = screen;
    renderRail();
    const p = profile();
    if (!p) { main.innerHTML = `<div class="rdg-empty"><div class="rdg-big2">${T('Нора не знает, кто ты')}</div><p>${T('Открой чат с персонажем — «Кроличья нора» кует мир из его карточки, чтобы данжи и артефакты подходили именно ему.')}</p></div>`; restoreScroll(main, savedScroll); return; }
    main.classList.remove('rdg-dark');
    if (!p.forged) { renderForge(main, p); restoreScroll(main, savedScroll); return; }
    if (rt.run) { renderRun(main, p); restoreScroll(main, savedScroll); return; }
    if (!['nora', 'gacha', 'abyss', 'roster'].includes(ui.mode)) ui.mode = 'nora';   // migrate saved modes from v2.0
    if (ui.mode === 'gacha') { main.classList.add('rdg-dark'); renderGacha(main, p); restoreScroll(main, savedScroll); return; }
    if (ui.mode === 'abyss') { if (rt.F) renderFight(main, p); else renderAbyss(main, p); restoreScroll(main, savedScroll); return; }
    if (ui.mode === 'roster') { renderRoster(main, p); restoreScroll(main, savedScroll); return; }
    renderSelect(main, p);
    restoreScroll(main, savedScroll);
}
/* Пока расширение думает, у человека должен быть выход. Полоска висит поверх панели
   всё время, что идёт запрос, и показывает, что именно считается, — а не просто
   «подожди». Строится один раз и дальше только переключается, чтобы не перезапускать
   анимацию на каждой перерисовке. */
/* Что вообще считается «расширение сейчас занято». Сюда входит и imgBusy отдельных
   героев: раньше он не показывался нигде, поэтому застрявший флаг выглядел просто как
   «всё сломалось», без единого элемента управления на экране. */
export function anyStuck() {
    if (ui.busy || rt.drawQueue) return true;
    const p = profile();
    return !!p && [...(p.heroes || []), ...(p.artifacts || [])].some(o => o.imgBusy);
}
export function renderStopBar() {
    const shell = document.getElementById('rdg-shell');
    if (!shell) return;
    if (!rt.stopBarEl) {
        rt.stopBarEl = document.createElement('div');
        rt.stopBarEl.className = 'rdg-stopbar';
        rt.stopBarEl.innerHTML = `<span class="rdg-stoptx"></span>
            <button class="rdg-stopb" type="button">${esc(T('Остановить'))}</button>`;
        rt.stopBarEl.querySelector('.rdg-stopb').onclick = () => {
            rt.drawCancel = true;                 // очередь картинок завершится после текущей
            const hit = cancelAI();
            rt.stopBarEl.classList.add('ending');
            /* Если прерывать было нечего, значит занятость где-то застряла — именно
               это запирало расширение. Тогда кнопка работает как разблокировка. */
            if (!hit) { clearAllBusy(); toast('info', T('Занятость сброшена.')); }
            else setTimeout(() => { if (anyStuck()) clearAllBusy(); }, 1500);
        };
        shell.appendChild(rt.stopBarEl);
    }
    const busy = anyStuck();
    rt.stopBarEl.classList.toggle('on', busy);
    if (!busy) { rt.stopBarEl.classList.remove('ending'); return; }
    const txt = rt.drawQueue
        ? `${T('Рисую')} ${rt.drawQueue.done + 1}/${rt.drawQueue.total}`
        : T('ИИ думает…');
    const spent = usageTotal();
    rt.stopBarEl.querySelector('.rdg-stoptx').textContent = spent
        ? `${txt} · ${T('за сессию')} ~${spent.toLocaleString(numLocale())} ${T('токенов')}`
        : txt;
}

export function renderRail() {
    const rail = document.getElementById('rdg-rail');
    if (!rail) return;
    if (!rail.dataset.built) {                     // перестройка каждый раз перезапускала анимации кнопок
        rail.innerHTML = '<div class="rdg-logo">♣ ♥ ♦ ♠</div>' + NAV().map(n =>
            `<button class="rdg-navb" data-m="${n[0]}"><span class="rdg-ic">${I(G[n[2]])}</span><span class="rdg-lb">${esc(n[1])}</span></button>`).join('');
        rail.querySelectorAll('.rdg-navb').forEach(b => b.onclick = () => {
            if (rt.run && rt.run.alive) { toast('info', T('Сначала закончи заход.')); return; }

            ui.mode = b.dataset.m; render();
        });
        rail.dataset.built = '1';
    }
    rail.querySelectorAll('.rdg-navb').forEach(b => b.classList.toggle('on', ui.mode === b.dataset.m));
}
/* Портрет персонажа из самой Таверны. Хелпер есть не во всех сборках, поэтому
   пробуем по очереди и в конце честно падаем на первую букву имени — пустой кружок
   лучше битой картинки. */

/* ============================================================
   BRIDGE — other extensions may read progress and hand out tickets
   ============================================================ */
export function installBridge() {
    if (typeof window === 'undefined') return;
    window.RPG = window.RPG || {};
    window.RPG.dungeons = {
        available: true, version: 2,
        getProfile: () => { const p = profile(); return p ? JSON.parse(JSON.stringify(p)) : null; },
        addTickets: (n) => { const p = profile(); if (!p || !Number.isFinite(n)) return false; p.tickets += Math.max(0, Math.floor(n)); saveSettings(true); render(); return true; },
        addShards: (n) => { const p = profile(); if (!p || !Number.isFinite(n)) return false; p.shards += Math.max(0, Math.floor(n)); saveSettings(true); render(); return true; },
        artifactPower: () => { const p = profile(); return p ? artPower(p) : 0; },
        lastRuns: (n) => { const p = profile(); return p ? p.log.slice(0, Math.max(1, n || 3)).map(l => l.text) : []; },
        open: () => openHub()
    };
}
