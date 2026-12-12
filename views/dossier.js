import { ART_COST, ART_MAX, ICONS, STUB_ROMAN, SUIT_CLASS } from '../constants.js';
import {
    settings, ui, rt, hooks, T, esc, clip, isJunkText, toast, genLang,
    profileKey, cardText, profile, artById, artPower, heroById, heroPower,
    canonLine, castNotesRule, fillMacros, paras, saveSettings, chapterTried,
} from '../state.js';
import { I, G, DECOR, filiCorners, viewDecor, sky } from '../icons.js';
import { apiConf, callAI, isCancel } from '../api.js';
import { portrait, genHeroArt, genArtArt, pickImageFile, imgReady } from '../images.js';
import { seedHeroes, upgradeArt } from '../forge.js';
import { genFullCard, exportHeroPng, guessBookName, loreCardText, addToLorebook } from '../export.js';
import { slotsHTML, bindSlotRemovers, syncTeam } from '../combat.js';
import { hdr, purse } from './dungeon.js';

export function renderRoster(main, p) {
    seedHeroes(p);
    if (!heroById(p, ui.dcur)) ui.dcur = (p.heroes[0] || {}).id || '';
    const chips = p.heroes.map(h => `<div class="rdg-chip ${h.rar !== 5 ? 'r4' : ''} ${h.id === ui.dcur ? 'sel' : ''} ${h.unlocked ? '' : 'lock'}" data-id="${esc(h.id)}">
        <div class="rdg-cpc"><div class="rdg-cpin"><span class="rdg-caura" style="--e:${h.e}"></span>${h.img ? portrait(h, 'fit') : I(G.person, 1.4)}</div></div>
        <div class="rdg-cnm2">${h.unlocked ? esc(h.name) : '???'}</div></div>`).join('');
    main.innerHTML = `<div class="rdg-view">${viewDecor()}
        ${hdr(T('ДОСЬЕ'), T('ГЕРОИ · АРТЕФАКТЫ · ИСТОРИИ'), `${T('спусков')} <b>${p.runs}</b><br>${T('сила реликвий')} <b>${artPower(p)}</b>`)}
        <div class="rdg-strip">${chips}</div><div id="rdg-dbody"></div></div>`;
    main.querySelectorAll('.rdg-chip').forEach(el => el.onclick = () => {
        if (el.dataset.id === ui.dcur) return;
        ui.dcur = el.dataset.id;
        main.querySelectorAll('.rdg-chip').forEach(c => c.classList.toggle('sel', c.dataset.id === ui.dcur));
        fillDossier(p);                               // лента остаётся на месте, меняется только досье
    });
    fillDossier(p);
}
export function renderRelicsInto(body, p) {
    const cards = p.artifacts.map(a => {
        const lvl = a.lvl || 0, next = ART_COST[lvl + 1];
        const can = lvl < ART_MAX && p.shards >= next;
        const pct = lvl >= ART_MAX ? 100 : Math.min(100, Math.round(p.shards / next * 100));
        const keeper = p.heroes.find(h => h.art === a.id);
        return `<div class="rdg-art ${lvl === 0 ? 'l0' : ''}">
            ${lvl > 0 ? `<div class="rdg-crest">${I(G.seal, 0)}</div>` : ''}
            <div class="rdg-ain"><div class="rdg-shine"></div>${filiCorners()}
            <div class="rdg-aic">${I(G[a.icon] || G.gem, 1.3)}</div>
            <div class="rdg-an">${esc(a.name)}</div><div class="rdg-ad">${esc(a.desc)}</div>
            ${keeper ? `<div class="rdg-keep">${T('хранит: ')}<b>${keeper.unlocked ? esc(keeper.name) : '???'}</b></div>` : ''}
            <div class="rdg-stars">${'★'.repeat(lvl)}<span class="off">${'☆'.repeat(ART_MAX - lvl)}</span></div>
            ${lvl < ART_MAX ? `<div class="rdg-abar"><i style="width:${pct}%"></i></div>` : ''}
            <button class="rdg-up" data-id="${esc(a.id)}" ${can ? '' : 'disabled'}>${lvl >= ART_MAX ? T('МАКСИМУМ') : `${T('ПРОКАЧАТЬ ·')} ${next} ✦`}</button>
        </div></div>`;
    }).join('');
    body.innerHTML = `${purse(p)}<div class="rdg-label">${T('РЕЛИКВИИ ЭТОГО МИРА')}</div><div class="rdg-agrid">${cards}</div>
        <div class="rdg-hint">${T('ЧЕМ ВЫШЕ УРОВЕНЬ — ТЕМ БОЛЬШЕ ЗАКРЫТЫХ ПУТЕЙ ОТКРЫТО И ТЕМ РЕЖЕ СРЫВАЮТСЯ РИСКИ')}</div>`;
    body.querySelectorAll('.rdg-up[data-id]').forEach(b => b.onclick = () => upgradeArt(b.dataset.id));
}
/* {{user}} и {{char}} — это шаблон для SillyTavern, а не текст для чтения. В карте и
   в записи лорбука он обязан остаться: подставляет его сама таверна при генерации.
   А в главе человек читает прозу, и «{{user}} шагнул на энгаву» выглядит как брак.
   Поэтому подстановка делается только при показе; в сохранённом тексте и во всём,
   что уходит наружу (карта, PNG, лорбук, промпты), шаблон нетронут. */

export function fillDossier(p) {
    const body = document.getElementById('rdg-dbody');
    if (!body) return;
    const h = heroById(p, ui.dcur);
    if (h && !h.unlocked) return renderLockedDossier(body, p, h);
    renderHeroDossier(body, p, h);
}
export function renderLockedDossier(body, p, h) {
    const a = artById(p, h.art);
    body.innerHTML = `<div class="rdg-locked">
        <div class="rdg-lic">${I(G.lock, 1.5)}</div>
        <div class="rdg-lt">${T('Досье запечатано')}</div>
        <div class="rdg-ld">${T('Этот спутник ещё не выпал в Призыве. Известно только, что он ходит рядом с реликвией «')}${esc(a ? a.name : '—')}${T('» — и что мастей у него')} ${esc(h.suit ? T(h.suit) : '—')}.</div>
        <button class="rdg-btn xs gold" id="rdg-tocall">${I(G.spin)}${T('В Призыв')}</button>
    </div>`;
    document.getElementById('rdg-tocall').onclick = () => { ui.mode = 'gacha'; ui.gview = 'banner'; hooks.render(); };
}
export function renderHeroDossier(body, p, h) {
    if (!h) return;
    autoFillChapters(h);
    const a = artById(p, h.art);
    const TABS = [['obzor', T('Обзор'), 'eye'], ['skills', T('Умения'), 'bolt'], ['art', T('Артефакт'), 'gem'],
    ['story', T('История'), 'book'], ['chron', T('Хроника'), 'quill'], ['card', T('Карта'), 'cardI']];
    const pips = (aw) => [1, 2, 3, 4, 5, 6].map(i => `<span class="rdg-pip ${i <= aw ? 'on' : ''}" data-a="${i}"></span>`).join('');
    body.innerHTML = `
        <div class="rdg-dhead ${h.rar !== 5 ? 'r4' : ''}">
            <div class="rdg-dbig"><div class="rdg-dcrest">${I(G.seal, 0)}</div><div class="rdg-dbin"><span class="rdg-caura" style="--e:${h.e}"></span>${h.img ? portrait(h, 'fit') : I(G.person, 1.4)}${h.imgBusy ? '<span class="rdg-pload"></span>' : ''}</div></div>
            <div class="rdg-dinfo"><div class="rdg-dnm">${esc(h.name)}</div>
                <div class="rdg-dsub"><span class="rdg-dotc" style="background:${h.e}"></span>${esc(T(h.suit))} · ${esc(h.role || '')}</div>
                <div class="rdg-dstars">${'★'.repeat(h.rar || 4)}</div>
                <div class="rdg-awaken"><span class="lbl">${T('ПРОБУЖДЕНИЕ')}</span>${pips(h.awaken || 0)}</div>
            </div></div>
        <div class="rdg-subtabs">${TABS.map(t => `<button class="rdg-stab ${ui.dtab === t[0] ? 'on' : ''}" data-t="${t[0]}">${I(G[t[2]] || G.eye)}${t[1]}</button>`).join('')}</div>
        <div class="rdg-panel" id="rdg-dpanel"></div>`;
    body.querySelectorAll('.rdg-stab').forEach(b => b.onclick = () => {
        if (ui.dtab === b.dataset.t) return;
        ui.dtab = b.dataset.t;
        renderHeroDossier(body, p, h);               // перерисовывается только досье, шапка экрана стоит
    });
    const wirePips = root => root.querySelectorAll('.rdg-pip[data-a]').forEach(el => el.onclick = () => {
        const n = +el.dataset.a;
        toast('info', n <= (h.awaken || 0) ? `${T('Пробуждение')} ${n} ${T('активно — умение усилено.')}` : `${T('Пробуждение')} ${n} ${T('закрыто: нужен дубликат «')}${h.name}${T('» из Призыва.')}`);
    });
    wirePips(body);
    const panel = document.getElementById('rdg-dpanel');

    /* ---------- УМЕНИЯ ---------- */
    if (ui.dtab === 'skills') {
        const sk = h.skills && h.skills.length ? h.skills : [];
        panel.innerHTML = `<div class="rdg-sechead">${T('ТРИ УМЕНИЯ')}</div>` +
            (sk.length ? sk.map((s, i) => `<div class="rdg-skill s${i + 1}">
                <span class="rdg-si">${I([G.fist, G.blade, G.bolt][i] || G.bolt)}</span>
                <div class="rdg-sc"><div class="rdg-st2">${esc(T(s.t))}</div><div class="rdg-sn">${esc(fillMacros(s.n))}</div><div class="rdg-sd">${esc(fillMacros(s.d))}</div></div>
            </div>`).join('') : `<div class="rdg-hint">${T('УМЕНИЯ ЕЩЁ НЕ ВЫКОВАНЫ')}</div>`) +
            `<div class="rdg-sechead" style="margin-top:14px">${T('6 ПРОБУЖДЕНИЙ · ЗА ДУБЛИКАТЫ')}</div>
             <div class="rdg-awaken cen">${pips(h.awaken || 0)}</div>
             <div class="rdg-awnote">${h.awaken || 0}${T('/6 открыто · каждое усиливает одно из умений')}</div>`;
        wirePips(panel);
    }
    /* ---------- АРТЕФАКТ ---------- */
    else if (ui.dtab === 'art' && a) {
        const lvl = a.lvl || 0, next = ART_COST[lvl + 1];
        const can = lvl < ART_MAX && p.shards >= next;
        const pct = Math.round(lvl / ART_MAX * 100);
        panel.innerHTML = `<div class="rdg-sechead">${T('УНИКАЛЬНЫЙ АРТЕФАКТ')}</div>
            <div class="rdg-artwrap">
                <div class="rdg-artcard"><div class="rdg-acin">${a.img ? portrait(a, 'fit') : ''}${filiCorners()}${a.img ? '' : I(G[a.icon] || G.gem, 1.3)}${a.imgBusy ? '<span class="rdg-pload"></span>' : ''}<div class="rdg-alv">${T('ур.')} ${lvl} / ${ART_MAX}</div></div>
                    <div class="rdg-imgrow">
                        <button class="rdg-ib" id="rdg-aimg" title="${a.img ? T('Перерисовать') : T('Нарисовать реликвию')}" ${a.imgBusy ? 'disabled' : ''}>${I(G.dice)}</button>
                        <button class="rdg-ib" id="rdg-aupl" title="${T("Своя картинка")}">${I(G.save)}</button>
                        ${a.img ? `<button class="rdg-ib del" id="rdg-adel" title="${T("Убрать")}">${I(G.x)}</button>` : ''}
                    </div></div>
                <div class="rdg-artmeta"><div class="rdg-an2">${esc(a.name)}</div><div class="rdg-al">${esc(a.desc)}</div>
                    <div class="rdg-lvbar"><i style="width:${pct}%"></i></div>
                    <div class="rdg-lvinfo"><span>${T('уровень ')}<b>${lvl}</b> / ${ART_MAX}</span><span>${T('+сила в бою и в Норе')}</span></div>
                    <div class="rdg-lvinfo"><span>${T('осколков: ')}<b>${p.shards}</b></span><span>${lvl >= ART_MAX ? T('предел') : `${T('нужно')} <b>${next}</b> ✦`}</span></div>
                    <div class="rdg-arow">
                        <button class="rdg-btn xs gold" id="rdg-aup" ${can ? '' : 'disabled'}>${I(G.gem)}${lvl >= ART_MAX ? T('Максимум') : T('Прокачать')}</button>
                        <button class="rdg-btn xs ghost" id="rdg-aregen" ${ui.busy ? 'disabled' : ''}>${I(G.seal, 0)}${T('Сменить вид/имя')}</button>
                    </div>
                </div></div>
`;
        const up = document.getElementById('rdg-aup');
        if (up) up.onclick = () => upgradeArt(a.id);
        const rg = document.getElementById('rdg-aregen');
        if (rg) rg.onclick = () => regenArtifact(a.id);
        document.getElementById('rdg-aimg').onclick = () => genArtArt(a.id);
        document.getElementById('rdg-aupl').onclick = () => pickImageFile(d => { a.img = d; saveSettings(true); hooks.render(); toast('success', T('Картинка вставлена.')); });
        const ad = document.getElementById('rdg-adel');
        if (ad) ad.onclick = () => { a.img = ''; saveSettings(true); hooks.render(); };
    }
    /* ---------- ИСТОРИЯ ---------- */
    else if (ui.dtab === 'story') {
        const ch = h.chapters || [];
        const words = t => String(t || '').trim().split(/\s+/).filter(Boolean).length;
        const thin = ch.some(c => c.x && words(c.x) < 90);
        const missingN = ch.filter(c => !c.x || !c.x.trim()).length;
        panel.innerHTML = `<div class="rdg-sechead">${T('ИСТОРИЯ · ОТКРЫВАЕТСЯ ПО ПРОБУЖДЕНИЯМ')}</div>
            <div class="rdg-imgrow wide">
                <button class="rdg-btn xs ox" id="rdg-chregen" ${ui.busy ? 'disabled' : ''}>${I(G.quill)}${ui.busy ? T('ИИ пишет…') : T('Переписать главы')}</button>
                ${missingN ? `<button class="rdg-btn xs ox" id="rdg-chfill" ${ui.busy ? 'disabled' : ''}>${I(G.quill)}${ui.busy ? T('ИИ пишет…') : T('Дописать недостающие')}</button>` : ''}
                ${thin ? '<span class="rdg-ibhint">' + T('главы вышли короткими — можно переписать') + '</span>' : ''}
            </div>
            <div class="rdg-chaps">` + (ch.length ? ch.map((c, i) => {
            const open = (h.awaken || 0) >= (c.at || 0) && !!c.x;
            return `<div class="rdg-chap ${open ? '' : 'lock'}">
                <div class="rdg-ch"><span class="rdg-chno">${STUB_ROMAN[i] || i + 1}</span>
                <span class="rdg-ct">${open ? esc(fillMacros(c.t)) : T('Закрытая глава')}</span>
                ${open ? `<span class="rdg-char2">${I(G.chev)}</span>` : `<span class="rdg-clk">${I(G.lock)}</span>`}</div>
                <div class="rdg-cb"><div class="rdg-cbin">${open ? paras(c.x) : `<span class="rdg-clocked">${c.x ? `${T('Откроется на пробуждении')} ${c.at}.` : T('Глава ещё не написана.')}</span>`}</div></div></div>`;
        }).join('') : `<div class="rdg-hint">${T('ГЛАВЫ ЭТОГО ГЕРОЯ ЕЩЁ НЕ НАПИСАНЫ')}</div>`) + `</div>`;
        panel.querySelectorAll('.rdg-chap:not(.lock) .rdg-ch').forEach(el => el.onclick = () => {
            const box = el.parentElement, was = box.classList.contains('open');
            panel.querySelectorAll('.rdg-chap.open').forEach(o => o.classList.remove('open'));
            if (!was) {
                box.classList.add('open');
                // подтянуть заголовок открытой главы к верху списка
                setTimeout(() => box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120);
            }
        });
        document.getElementById('rdg-chregen').onclick = () => regenChapters(h.id);
        const fillBtn = document.getElementById('rdg-chfill');
        if (fillBtn) fillBtn.onclick = () => fillMissingChapters(h.id);
    }
    /* ---------- ХРОНИКА ---------- */
    else if (ui.dtab === 'chron') {
        const mine = p.log.filter(l => Array.isArray(l.team) && l.team.includes(h.id));
        const list = mine.length ? mine : p.log;
        panel.innerHTML = `<div class="rdg-sechead">${T('ХРОНИКА НОРЫ · ПОПОЛНЯЕТСЯ ПОСЛЕ ЗАХОДОВ')}</div>
            ${mine.length ? '' : `<div class="rdg-awnote" style="text-align:left;margin:0 0 8px">${esc(h.name)} ${T('ещё не ходил вниз — пока это общая хроника')}</div>`}
            <div class="rdg-chron">${list.length ? list.map(l => `<div class="rdg-cev">
                <div class="rdg-cw">${new Date(l.ts).toLocaleDateString()} · ${l.how === 'fail' ? T('СРЫВ') : T('ВЫШЛИ')}</div>
                <div class="rdg-cx"><b>${esc(l.dungeon)}</b> — ${esc(String(l.text).replace(/^«[^»]*»:\s*/, ''))}</div></div>`).join('')
                : `<div class="rdg-hint">${T('ПОКА НИ ОДНОГО СПУСКА')}</div>`}
            <div class="rdg-more">${T('…записи добавляются автоматически по мере прохождения Норы, три последних видит ИИ в чате')}</div></div>`;
    }
    /* ---------- КАРТА W++ ---------- */
    else if (ui.dtab === 'card') {
        const loreTarget = guessBookName();
        const full = ui.cardMode === 'full', isLore = ui.cardMode === 'lore';
        const body = isLore ? (h.loreEntry || '') : (full ? (h.cardFull || '') : (h.card || ''));
        panel.innerHTML = `
            <div class="rdg-modes">
                <button class="rdg-mode ${full ? '' : 'on'}" data-m="wpp">${T('W++ · короткая')}</button>
                <button class="rdg-mode ${full ? 'on' : ''}" data-m="full">${T('Полная карта')}</button>
                <button class="rdg-mode ${ui.cardMode === 'lore' ? 'on' : ''}" data-m="lore">${T('Лорбук')}</button>
                <span class="rdg-modehint">${ui.cardMode === 'lore' ? T('запись [CHARACTER(...)] для World Info') : (full ? T('подробная карточка для SillyTavern') : T('краткая, из неё берётся портрет'))}</span>
            </div>
            <div class="rdg-wpp">
                <div class="rdg-arow tight">
                    <button class="rdg-btn xs ox" id="rdg-wgen" ${ui.busy ? 'disabled' : ''}>${I(G.quill)}${ui.busy ? T('ИИ пишет…') : (isLore ? (h.loreEntry ? T('Пересобрать') : T('Собрать запись')) : (full ? (h.cardFull ? T('Пересоздать') : T('Создать полную карту')) : T('Другой вид')))}</button>
                    <button class="rdg-btn xs ghost" id="rdg-wcopy">${I(G.cardI)}${T('Копировать')}</button>
                    <button class="rdg-btn xs gold" id="rdg-wsave">${I(G.save)}${T('Сохранить')}</button>
                    ${isLore ? `<button class="rdg-btn xs gold" id="rdg-wlore" ${ui.busy ? 'disabled' : ''}>${I(G.book)}${T('В лорбук')}${loreTarget ? ` · ${esc(loreTarget)}` : ''}</button>`
                    : `<button class="rdg-btn xs gold" id="rdg-wpng">${I(G.cardI)}${T('Скачать PNG')}</button>`}
                    <button class="rdg-ib" id="rdg-wimg" title="${h.img ? T('Перерисовать портрет') : T('Нарисовать портрет')}" ${h.imgBusy ? 'disabled' : ''}>${I(G.dice)}</button>
                    <button class="rdg-ib" id="rdg-wupl" title="${T("Своя картинка")}">${I(G.save)}</button>
                    ${h.img ? `<button class="rdg-ib del" id="rdg-wdel" title="${T("Убрать портрет")}">${I(G.x)}</button>` : ''}
                </div>
                <div class="rdg-wnote">${h.stale ? T('⚠ облик изменился — портрет устарел, стоит перерисовать') : (isLore ? T('запись обновится, если такая уже есть — дубля не будет') : (h.img ? T('портрет уйдёт в PNG вместе с картой') : T('портрета ещё нет — PNG будет с подложкой')))}</div>
                <textarea id="rdg-wtxt" spellcheck="false" placeholder="${isLore ? T('Записи ещё нет — нажми «Собрать запись»') : (full ? T('Полной карты ещё нет — нажми «Создать полную карту»') : T('ИИ ещё не написал карту'))}">${esc(body)}</textarea>
            </div>`;
        const ta = document.getElementById('rdg-wtxt');
        panel.querySelectorAll('.rdg-mode').forEach(b => b.onclick = () => {
            if (ui.cardMode === b.dataset.m) return;
            ui.cardMode = b.dataset.m;
            renderHeroDossier(document.getElementById('rdg-dbody'), p, h);
        });
        document.getElementById('rdg-wsave').onclick = () => {
            if (isLore) h.loreEntry = ta.value.slice(0, 8000);
            else if (full) h.cardFull = ta.value.slice(0, 12000);
            else h.card = ta.value.slice(0, 1200);
            saveSettings(true); toast('success', T('Сохранено ✓'));
        };
        document.getElementById('rdg-wcopy').onclick = () => {
            try { navigator.clipboard.writeText(ta.value); toast('success', T('Скопировано.')); }
            catch (e) { ta.select(); document.execCommand('copy'); }
        };
        document.getElementById('rdg-wgen').onclick = async () => {
            /* BUG FIX (аудит 2026-10, класс 2.13): текстовое поле собирается заново
               из h.* на каждом render(), а генерация вызывает render() сразу. То есть
               набранный руками, но не нажатый «Сохранить» текст исчезал в момент
               нажатия кнопки — ещё до того, как ИИ вообще ответил. Если ИИ не ответит,
               человек остаётся и без своего текста, и без нового. Фиксируем своё перед
               запросом: на успехе его всё равно заменит ответ, на отказе он на месте. */
            if (ta) {
                if (isLore) h.loreEntry = ta.value.slice(0, 8000);
                else if (full) h.cardFull = ta.value.slice(0, 12000);
                else h.card = ta.value.slice(0, 1200);
            }
            if (isLore) {
                ui.busy = true; hooks.render();
                try { h.loreEntry = await loreCardText(h); saveSettings(true); toast('success', T('Запись собрана.')); }
                catch (e) { toast('warning', e.message === 'no-key' ? T('Сначала укажи API-ключ.') : T('ИИ не ответил — попробуй ещё раз.')); }
                ui.busy = false; hooks.render();
                return;
            }
            full ? genFullCard(h.id) : regenHeroLook(h.id);
        };
        const wpng = document.getElementById('rdg-wpng');
        if (wpng) wpng.onclick = () => exportHeroPng(h.id);
        const wlore = document.getElementById('rdg-wlore');
        if (wlore) wlore.onclick = () => addToLorebook(h.id);
        document.getElementById('rdg-wimg').onclick = () => genHeroArt(h.id);
        document.getElementById('rdg-wupl').onclick = () => pickImageFile(d => { h.img = d; saveSettings(true); hooks.render(); toast('success', T('Портрет вставлен.')); });
        const wd = document.getElementById('rdg-wdel');
        if (wd) wd.onclick = () => { h.img = ''; saveSettings(true); hooks.render(); };
    }
    /* ---------- ОБЗОР ---------- */
    else {
        const loreTxt = fillMacros(h.lore || '');
        const first = loreTxt.charAt(0), rest = loreTxt.slice(1);
        panel.innerHTML = `<div class="rdg-sechead">${T('КТО ЭТО')}</div>
            <div class="rdg-imgrow wide">
                <button class="rdg-ib" id="rdg-oimg" title="${h.img ? T('Перерисовать портрет') : T('Нарисовать портрет')}" ${h.imgBusy ? 'disabled' : ''}>${I(G.dice)}</button>
                <button class="rdg-ib" id="rdg-oupl" title="${T("Своя картинка")}">${I(G.save)}</button>
                ${h.img ? `<button class="rdg-ib del" id="rdg-odel" title="${T("Убрать портрет")}">${I(G.x)}</button>` : ''}
                <span class="rdg-ibhint ${h.imgErr && !h.imgBusy ? 'bad' : ''}">${h.imgBusy ? T('ИИ рисует портрет…')
                    : (h.imgErr ? '⚠ ' + esc(h.imgErr)
                    : (h.stale ? T('⚠ облик изменился — перерисуй портрет') : (h.img ? T('портрет на месте') : T('портрета ещё нет'))))}</span>
            </div>
            <div class="rdg-lore">${first ? `<span class="rdg-drop">${esc(first)}</span>` : ''}${esc(rest)}</div>
            <div class="rdg-facts">
                <div class="rdg-fact"><div class="k">${T('РОЛЬ')}</div><div class="v">${esc(h.role || '—')}</div></div>
                <div class="rdg-fact"><div class="k">${T('ВОЗРАСТ')}</div><div class="v">${esc(h.age || '—')}</div></div>
                <div class="rdg-fact"><div class="k">${T('ВНЕШНОСТЬ')}</div><div class="v sm">${esc(h.look || '—')}</div></div>
                <div class="rdg-fact"><div class="k">${T('АРТЕФАКТ')}</div><div class="v sm">${esc(a ? a.name : '—')}</div></div>
                <div class="rdg-fact"><div class="k">${T('МАСТЬ')}</div><div class="v">${esc(h.suit ? T(h.suit) : '—')}</div></div>
                <div class="rdg-fact"><div class="k">${T('СИЛА')}</div><div class="v">${heroPower(h)}</div></div>
            </div>`;
        document.getElementById('rdg-oimg').onclick = () => genHeroArt(h.id);
        document.getElementById('rdg-oupl').onclick = () => pickImageFile(d => { h.img = d; saveSettings(true); hooks.render(); toast('success', T('Портрет вставлен.')); });
        const od = document.getElementById('rdg-odel');
        if (od) od.onclick = () => { h.img = ''; saveSettings(true); hooks.render(); };
    }
}

/* ---------- ИИ перекраивает одну реликвию / облик одного спутника ---------- */
export async function regenArtifact(id) {
    const p = profile(), a = artById(p, id);
    if (!p || !a || ui.busy) return;
    ui.busy = true; hooks.render();
    const sys = `Rename and re-describe ONE artifact for this character's world. Return ONLY JSON:
{"name":"new artifact name","desc":"one vivid sentence","icon":"one of: ${ICONS.join(', ')}"}
Keep it rooted in the character card. Everything in ${genLang()}.`;
    try {
        const out = await callAI(sys, `CHARACTER CARD:\n${cardText()}\n\nCURRENT ARTIFACT: «${a.name}» — ${a.desc}\n\nGive it a new face.`, 500);
        if (out && out.name) {
            a.name = clip(out.name, 60); a.desc = clip(out.desc, 200);
            if (ICONS.includes(out.icon)) a.icon = out.icon;
            saveSettings(true);
            toast('success', T('Реликвия перекована.'));
        }
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else toast('warning', T('Кузница молчит — попробуй ещё раз.'));
    }
    ui.busy = false; hooks.render();
}
export async function regenChapters(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h || ui.busy) return;
    ui.busy = true; hooks.render();
    const sys = `Write the five story chapters for ONE companion. Return ONLY JSON:
{"chapters":[{"t":"chapter title","at":0,"x":"the chapter"},{"t":"...","at":1,"x":"..."},{"t":"...","at":2,"x":"..."},{"t":"...","at":4,"x":"..."},{"t":"...","at":6,"x":"..."}]}

- Each "x" MUST be at least 140 words — that is 2-3 full paragraphs separated by \n\n. A chapter shorter than 140 words is INVALID output and must be rewritten before you answer.
- FORBIDDEN: one-sentence chapters, plot summaries, or lines like "She gives him the toy and he is shocked". That is a synopsis. Write the actual scene, moment by moment, with dialogue.
- Write SCENES: a specific place and moment, spoken dialogue, small physical detail, what {{user}} notices. Past tense, third person, novel prose.
- Arc: at=0 first meeting, at=1 the crack in their surface, at=2 what they hide, at=4 what it costs them, at=6 the truth and what they ask of {{user}}. Each darker and closer than the last.
- LANGUAGE: chapter titles AND prose both in ${genLang()}. An English title like "The Forgotten Treasure" on a chapter written in another language is INVALID — translate the title into ${genLang()}. Check every "t" field before answering.`;
    try {
        const out = await callAI(sys, `CHARACTER CARD:\n${cardText()}\n\nCOMPANION: ${h.name} — ${h.role}\nCANON APPEARANCE (never contradict this): ${canonLine(h, 'en')}\nWHO THEY ARE: ${h.lore}\nTHEIR ARTIFACT: ${(artById(p, h.art) || {}).name || '—'}\n\nWrite their five chapters in ${genLang()}. Any physical detail you mention must match the canon appearance above.`, 6000);
        const raw = Array.isArray(out?.chapters) ? out.chapters : [];
        if (raw.length < 3) throw new Error('thin');
        h.chapters = raw.slice(0, 5).map((c, k) => ({
            t: clip(c.t, 70) || T('Глава'),
            at: Number.isFinite(+c.at) ? Math.max(0, Math.min(6, +c.at)) : [0, 1, 2, 4, 6][k],
            x: String(c.x || '').replace(/[ \t]+/g, ' ').trim().slice(0, 2200)
        }));
        saveSettings(true);
        toast('success', T('Главы переписаны.'));
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else { console.error('[Dungeons] главы', e); toast('warning', T('ИИ не ответил — попробуй ещё раз.')); }
    }
    ui.busy = false; hooks.render();
}
/* Главы догружаются по одному спутнику, когда его открывают: шесть маленьких запросов
   вместо одного огромного. Неудача запоминается, чтобы открытие досье не превратилось
   в тот же цикл повторов, из которого только что вынули ковку. */

export function autoFillChapters(h) {
    if (!h || h.stub || ui.busy) return;
    if (settings.lazyChapters === false) return;
    const key = profileKey() + '|' + h.id;
    if (chapterTried.has(key)) return;
    if (!(h.chapters || []).some(c => !c.x || !c.x.trim())) return;   // всё уже написано
    const cfg = apiConf();
    if (!cfg.key || !cfg.model) return;                               // не настроено — молчим
    chapterTried.add(key);
    setTimeout(() => fillMissingChapters(h.id), 40);   // не из середины перерисовки
}

export async function fillMissingChapters(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h || ui.busy) return;
    const missing = (h.chapters || []).filter(c => !c.x || !c.x.trim());
    if (!missing.length) { toast('info', T('Недостающих глав нет — все уже написаны.')); return; }
    ui.busy = true; hooks.render();
    const need = missing.map(c => `{"at":${c.at}}`).join(', ');
    const already = (h.chapters || []).filter(c => c.x && c.x.trim())
        .map(c => `at=${c.at} "${c.t}": ${String(c.x).slice(0, 220)}…`).join('\n') || '(none yet)';
    const sys = `Write ONLY the MISSING story chapters for ONE companion — the slots listed below, nothing else. Return ONLY JSON:
{"chapters":[{"t":"chapter title","at":<the same "at" number you were given>,"x":"the chapter"}]}

- Write exactly one entry per requested "at" value — no more, no fewer, no repeats of chapters already written.
- Each "x" MUST be at least 140 words — that is 2-3 full paragraphs separated by \n\n. Shorter than that is INVALID and must be rewritten before you answer.
- FORBIDDEN: one-sentence chapters, plot summaries, or lines like "She gives him the toy and he is shocked". That is a synopsis. Write the actual scene, moment by moment, with dialogue.
- Write SCENES: a specific place and moment, spoken dialogue, small physical detail, what {{user}} notices. Past tense, third person, novel prose.
- Arc for reference: at=0 first meeting, at=1 the crack in their surface, at=2 what they hide, at=4 what it costs them, at=6 the truth and what they ask of {{user}}. Match the tone of whichever slot(s) you're filling, and stay consistent with the chapters already written below.
- LANGUAGE: chapter titles AND prose both in ${genLang()}.`;
    try {
        const out = await callAI(sys, `CHARACTER CARD:\n${cardText()}\n\nCOMPANION: ${h.name} — ${h.role}\nCANON APPEARANCE (never contradict this): ${canonLine(h, 'en')}\nWHO THEY ARE: ${h.lore}\nTHEIR ARTIFACT: ${(artById(p, h.art) || {}).name || '—'}\n\nCHAPTERS ALREADY WRITTEN (do not repeat, stay consistent with them):\n${already}\n\nMISSING SLOTS TO WRITE NOW: ${need}\n\nWrite them in ${genLang()}. Any physical detail must match the canon appearance above.`, Math.max(3000, missing.length * 1800));
        const raw = Array.isArray(out?.chapters) ? out.chapters : [];
        let filled = 0;
        for (const c of raw) {
            const at = Number.isFinite(+c.at) ? Math.max(0, Math.min(6, +c.at)) : null;
            if (at == null) continue;
            const slot = h.chapters.find(x => x.at === at);
            const x = String(c.x || '').replace(/[ \t]+/g, ' ').trim().slice(0, 2200);
            if (!slot || !x) continue;
            slot.t = clip(c.t, 70) || slot.t || T('Глава');
            slot.x = x;
            filled++;
        }
        if (!filled) throw new Error('empty');
        saveSettings(true);
        toast('success', filled < missing.length ? T('Дописаны не все главы — попробуй ещё раз для остальных.') : T('Недостающие главы дописаны.'));
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else { console.error('[Dungeons] дописать главы', e); toast('warning', T('ИИ не ответил — попробуй ещё раз.')); }
    }
    ui.busy = false; hooks.render();
}
export async function regenHeroLook(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h || ui.busy) return;
    ui.busy = true; hooks.render();
    const sys = `Re-imagine the APPEARANCE of one companion. Do not touch their name, role, gender, age, rarity or skills. Return ONLY JSON:
{"look":"new appearance, 5-9 words",
 "canon":{"skin":"complexion and features, true to where this story is set","hair":"colour + style","eyes":"colour + shape","body":"build, height, marks","clothes":"their usual outfit","scent":"how they smell"},
 "card":"their W++ card with the new appearance(), 6-8 lines"}
The "canon" object and "look" must describe the SAME person — they are the source of truth for the portrait. Keep the same gender as before, and keep them a person of the same world: "skin" must name their complexion and features consistently with their name and the story's setting, never left empty.${castNotesRule()}
Everything in ${genLang()}.`;
    try {
        const out = await callAI(sys, `CHARACTER CARD:\n${cardText()}\n\nCOMPANION: ${h.name} — ${h.role}\nCURRENT LOOK: ${h.look}\nCURRENT CARD:\n${h.card}`, 900);
        if (out && (out.look || out.card)) {
            if (out.look) h.look = clip(out.look, 120);
            if (out.canon) h.canon = {
                // перерисовка облика — тот же шанс дописать кожу тем, у кого её ещё нет
                skin: clip(out.canon.skin, 90) || clip(h.canon?.skin, 90),
                hair: clip(out.canon.hair, 80), eyes: clip(out.canon.eyes, 80),
                body: clip(out.canon.body, 120), clothes: clip(out.canon.clothes, 160), scent: clip(out.canon.scent, 80)
            };
            if (out.card) h.card = clip(String(out.card), 1200);
            h.stale = !!h.img;                       // портрет теперь от старой внешности
            saveSettings(true);
            toast('success', h.img ? T('Облик обновлён — портрет стоит перерисовать.') : T('Облик обновлён.'));
        }
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else toast('warning', T('Кузница молчит — попробуй ещё раз.'));
    }
    ui.busy = false; hooks.render();
}
