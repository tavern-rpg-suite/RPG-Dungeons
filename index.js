import { eventSource, event_types } from '../../../../script.js';
import './suite-core.js';   // the suite's shared core: one seal for the floating buttons, the request queue, one "when and where"
import {
    settings, ui, rt, hooks, loadSettings, hydrateImages, profileKey, clearInjection, inChat, chapterTried,
} from './state.js';
import { paintUsage } from './api.js';
import { render, renderStopBar, openHub, closeHub, ensureUI, installBridge } from './shell.js';
import { setupUI } from './settings.js';

hooks.render = render;
hooks.renderStopBar = renderStopBar;
hooks.paintUsage = paintUsage;
hooks.openHub = openHub;
hooks.closeHub = closeHub;

/* ============================================================
   INIT
   ============================================================ */
jQuery(() => {
    loadSettings();
    /* Портреты подтягиваются из IndexedDB после старта, а не до него: панель должна
       открываться сразу, даже если база отвечает медленно. */
    hydrateImages()
        .then(n => { if (n) render(); })
        .catch(e => console.warn('[Dungeons] портреты не поднялись из хранилища', e));
    installBridge();
    let tries = 0;
    const mount = () => { if (jQuery('#extensions_settings').length) { setupUI(); return; } if (tries++ < 40) setTimeout(mount, 250); };
    mount();
    ensureUI();
    clearInjection();
    // подстраховка: событие о возврате на главный экран приходит не во всех сборках
    setInterval(() => {
        const btn = jQuery('#rdg-btn');
        if (!btn.length) return;
        const should = !!settings.enabled && inChat();
        if (btn.is(':visible') !== should) {
            btn.toggle(should);
            if (!should) closeHub();
        }
    }, 1200);

    eventSource.on(event_types.CHAT_CHANGED, () => {
        // a live run belongs to the character it started with — never carry it across
        if (rt.run) rt.run = null;
        ui.mode = 'nora';
        ui.gview = 'banner'; ui.gres = null; ui.dcur = ''; ui.dtab = 'obzor'; rt.heroForgeTried = false; rt.heroForgeState = ''; rt.F = null; rt.drawQueue = null;
        ui.who = ''; ui.skillFor = null;   // выбранный сон — свойство открытого чата, в новом он начинается с первого участника
        /* BUG FIX (аудит 2026-10, класс 2.15): heroForgeTried сбрасывался, а
           chapterTried — нет. Один сорвавшийся догруз глав (упал провайдер, не вписан
           ключ) запирал автодозапись для этого спутника до перезагрузки страницы,
           даже после того как ключ поправили. И сам Set рос без потолка всю сессию. */
        chapterTried.clear();
        ui.profileKey = profileKey();
        clearInjection();
        if (!inChat()) closeHub();                 // ушли на главный экран — окно закрываем вместе с кнопкой
        else if (jQuery('#rdg-modal').hasClass('rdg-open')) render();
        ensureUI();
    });
});
