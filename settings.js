import { getContext } from '../../../extensions.js';
import { hasLocale, langOptionsHtml } from './locales/i18n.js';
import { VERSION, ART_MAX, IMG_DEF, AGE_BANDS, defaults, COMFY_DEF, COMFY_PH } from './constants.js';
import {
    settings, ui, tokenUse, rt, hooks, T, esc, clip, toast,
    profile, profileKey, anyBusy, castMode, saveSettings,
} from './state.js';
import { apiConf, normalizeBase, isLocalEndpoint, paintUsage } from './api.js';
import {
    imgCfg, hubImg, detectImageMode, comfyCfg, comfyBorrowed, comfyBaseUrl,
    comfyFillCustom, comfyErr, comfyInfo, drawErrText, autoDrawAll, genHeroArt, genArtArt,
} from './images.js';
import { forgeWorld, forgeHeroes, seedHeroes } from './forge.js';
import { genFullCard, addToLorebook, listBooks, guessBookName } from './export.js';
import { ensureUI, openHub, render } from './shell.js';

/* ============================================================
   SETTINGS PANEL
   ============================================================ */
export function settingsHtml() {
    /* Устроено как панель Линзы: короткие разделы «значок + заголовок + одна строка»,
       поля API без подписей — только подсказки внутри, связанные поля в одну строку,
       а большие и редкие разделы (портреты, ГМ-режим) свёрнуты. Все id прежние —
       к ним привязана логика в setupUI. Повторы, ожидание и счётчик расхода из панели
       убраны по просьбе: значения по умолчанию работают как раньше. */
    return `<div class="rdg-settings"><div class="inline-drawer">
        <div class="rdg-drawer-toggle inline-drawer-header" style="cursor:pointer;">
            <b><i class="fa-solid fa-carrot"></i> ${T('Кроличья нора (Данжи)')}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content" id="rdg-drawer" style="display:none;">
            <label class="checkbox_label"><input type="checkbox" id="rdg-enabled"><span>${T('Включить')}</span></label>

            <hr class="sysHR"><h4>🔌 API</h4>
            <small>${T('Пусто — ключ возьмётся из соседних расширений набора.')}</small>
            <input type="text" id="rdg-url" class="text_pole" placeholder="${T('URL — https://openrouter.ai/api/v1')}">
            <input type="password" id="rdg-key" class="text_pole" placeholder="${T('API-ключ')}">
            <input type="text" id="rdg-model" class="text_pole" placeholder="${T('Модель — например deepseek/deepseek-chat')}">
            <div class="rdg-slider">
                <label for="rdg-temp">${T('Температура')}</label>
                <input type="range" id="rdg-temp" min="0" max="2" step="0.1">
                <span id="rdg-tempval"></span>
            </div>
            <div class="rdg-srow"><label for="rdg-timeout">${T('Ожидание ответа, сек')}</label><input type="number" id="rdg-timeout" class="text_pole" min="20" max="600" step="10"></div>
            <div class="rdg-srow"><label for="rdg-retries">${T('Повторы при сбое')}</label><input type="number" id="rdg-retries" class="text_pole" min="0" max="5"></div>
            <small>${T('Локальной модели (KoboldCpp, LM Studio, Ollama) даётся не меньше 5 минут.')}</small>
            <div class="rdg-btnrow"><div id="rdg-api-test" class="menu_button">${T('Проверить связь')}</div></div>
            <small id="rdg-apinote"></small>

            <hr class="sysHR"><h4>${T('🌐 Язык')}</h4>
            <select id="rdg-uilang" class="text_pole">
                ${langOptionsHtml(settings.uiLang)}
            </select>
            <label class="checkbox_label"><input type="checkbox" id="rdg-splitlang"><span>${T('ИИ пишет на другом языке')}</span></label>
            <select id="rdg-lang" class="text_pole">
                <option value="ru">Русский</option>
                <option value="en">English</option>
            </select>

            <hr class="sysHR"><h4>${T('🎭 Спутники')}</h4>
            <div class="rdg-row">
                <div><label for="rdg-cast">${T('Каст')}</label>
                    <select id="rdg-cast" class="text_pole">
                        <option value="mixed">${T('Как сложится — разные люди, разный пол')}</option>
                        <option value="otome">${T('Отоме — только взрослые мужчины')}</option>
                        <option value="galge">${T('Галге — только взрослые женщины')}</option>
                    </select></div>
                <div class="rdg-narrow"><label for="rdg-ageband">${T('Возраст')}</label>
                    <select id="rdg-ageband" class="text_pole">
                        <option value="18-25">18–25</option>
                        <option value="18-32">18–32</option>
                        <option value="18-45">18–45</option>
                    </select></div>
            </div>
            <label for="rdg-castnotes">${T('Свои пожелания к касту')}</label>
            <textarea id="rdg-castnotes" class="text_pole" rows="3" placeholder="${T("мир, эпоха, внешность, имена — что угодно своими словами")}"></textarea>
            <small>${T('Применяется при ковке.')}</small>

            <hr class="sysHR"><h4>${T('🔨 При ковке мира')}</h4>
            <label class="checkbox_label"><input type="checkbox" id="rdg-auto-heroes"><span>${T('Ковать спутников (имена, лор, умения, истории)')}</span></label>
            <label class="checkbox_label"><input type="checkbox" id="rdg-lazy-ch"><span>${T('Главы по мере открытия')}</span></label>
            <label class="checkbox_label"><input type="checkbox" id="rdg-auto-art-h"><span>${T('Рисовать портреты спутников')}</span></label>
            <label class="checkbox_label"><input type="checkbox" id="rdg-auto-art-a"><span>${T('Рисовать карточки реликвий')}</span></label>
            <label class="checkbox_label"><input type="checkbox" id="rdg-auto-cards"><span>${T('Сразу писать полные карты персонажей')}</span></label>
            <label class="checkbox_label"><input type="checkbox" id="rdg-auto-lore"><span>${T('Сразу добавлять записи в лорбук')}</span></label>
            <small>${T('Снятое можно сделать позже вручную — в Досье.')}</small>

            <hr class="sysHR"><h4>${T('📖 Лорбук и карты')}</h4>
            <select id="rdg-lore-book" class="text_pole"><option value="">${T('Автоматически (лорбук персонажа или чата)')}</option></select>
            <div class="rdg-btnrow">
                <button class="menu_button" id="rdg-cards-all">${T('📜 Полные карты всем спутникам')}</button>
                <button class="menu_button" id="rdg-lore-all">${T('📖 Всех спутников в лорбук')}</button>
            </div>

            <hr class="sysHR"><h4>${T('🔊 Звук')}</h4>
            <label class="checkbox_label"><input type="checkbox" id="rdg-sound"><span>${T('Звуковые эффекты в бою и Призыве')}</span></label>

            <hr class="sysHR">
            <div class="inline-drawer rdg-sub">
                <div class="rdg-drawer-toggle inline-drawer-header" style="cursor:pointer;">
                    <b>${T('🖼️ Портреты персонажей (ИИ)')}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
                <div class="inline-drawer-content" style="display:none;">
            <label class="checkbox_label"><input type="checkbox" id="rdg-img-on"><span>${T('Включить генерацию портретов')}</span></label>
            <small id="rdg-img-hubnote" style="display:none; margin: 4px 0 8px; font-size: .8rem; opacity: .85;"></small>
            <label for="rdg-img-mode">${T('Тип API')}</label>
            <select id="rdg-img-mode" class="text_pole">
                <option value="auto">${T('Определить автоматически')}</option>
                <option value="openai">${T('OpenAI — картинки (/images/generations · api.navy, SD-прокси)')}</option>
                <option value="openrouter">${T('OpenRouter / картинка из чата (nano-banana, grok)')}</option>
                <option value="comfy">${T('ComfyUI — локально, на своей видеокарте')}</option>
            </select>
            <label for="rdg-img-url">${T('URL API картинок')}</label>
            <input id="rdg-img-url" class="text_pole" placeholder="https://api.navy/v1">
            <div class="rdg-cloudonly">
            <label for="rdg-img-key">${T('Ключ API картинок')}</label>
            <input id="rdg-img-key" class="text_pole" type="password" placeholder="sk-...">
            <label for="rdg-img-model">${T('Модель')}</label>
            <input id="rdg-img-model" class="text_pole" placeholder="${T("например flux-schnell или google/gemini-2.5-flash-image")}">
            </div>
            <div id="rdg-comfy" class="rdg-comfybox" style="display:none">
                <div class="rdg-comfyhead">
                    <span id="rdg-comfy-state" class="rdg-comfystate">${T('ещё не проверяли')}</span>
                    <button class="menu_button" id="rdg-comfy-test">${T('🔌 Проверить')}</button>
                </div>
                <label for="rdg-comfy-ckpt">${T('Модель (чекпойнт)')}</label>
                <select id="rdg-comfy-ckpt" class="text_pole"></select>
                <div class="rdg-comfyrow">
                    <div><label for="rdg-comfy-lora">${T('Лора')}</label><select id="rdg-comfy-lora" class="text_pole"></select></div>
                    <div class="rdg-comfynum"><label for="rdg-comfy-lstr">${T('Сила')}</label><input id="rdg-comfy-lstr" type="number" class="text_pole" step="0.05" min="-2" max="2"></div>
                </div>
                <div class="rdg-comfyrow">
                    <div><label for="rdg-comfy-sampler">${T('Сэмплер')}</label><select id="rdg-comfy-sampler" class="text_pole"></select></div>
                    <div><label for="rdg-comfy-sched">${T('Планировщик')}</label><select id="rdg-comfy-sched" class="text_pole"></select></div>
                </div>
                <div class="rdg-comfyrow">
                    <div class="rdg-comfynum"><label for="rdg-comfy-steps">${T('Шаги')}</label><input id="rdg-comfy-steps" type="number" class="text_pole" min="1" max="150" step="1"></div>
                    <div class="rdg-comfynum"><label for="rdg-comfy-cfg">CFG</label><input id="rdg-comfy-cfg" type="number" class="text_pole" min="1" max="30" step="0.5"></div>
                </div>
                <label class="checkbox_label"><input type="checkbox" id="rdg-comfy-hires"><span>${T('Второй проход — чётче лицо и глаза, но дольше')}</span></label>
                <label for="rdg-comfy-neg" style="display:block;margin-top:6px">${T('Негативный промпт')}</label>
                <textarea id="rdg-comfy-neg" class="text_pole" rows="2"></textarea>
                <label for="rdg-comfy-wf" style="display:block;margin-top:6px">${T('Свой воркфлоу (необязательно)')}</label>
                <textarea id="rdg-comfy-wf" class="text_pole" rows="3" placeholder="${T('Save (API Format) из ComfyUI · %prompt% %negative% %seed% %width% %height% %ckpt% %lora% %lora_strength%')}"></textarea>
            </div>
            <label for="rdg-img-size">${T('Размер (портрет 3:4)')}</label>
            <input id="rdg-img-size" class="text_pole" placeholder="768x1024">
            <label for="rdg-img-style">${T('Стиль')}</label>
            <textarea id="rdg-img-style" class="text_pole" rows="2"></textarea>
            <label for="rdg-img-htpl">${T('Промпт портрета · {NAME} {LOOK} {ROLE} {SUIT} {STYLE} {SIZE}')}</label>
            <textarea id="rdg-img-htpl" class="text_pole" rows="3"></textarea>
            <label for="rdg-img-atpl">${T('Промпт реликвии · {NAME} {DESC} {STYLE} {SIZE}')}</label>
            <textarea id="rdg-img-atpl" class="text_pole" rows="3"></textarea>
            <div class="rdg-btnrow">
                <button class="menu_button" id="rdg-img-go">${T('🎨 Нарисовать всё недостающее')}</button>
                <button class="menu_button" id="rdg-img-all">${T('Только спутников')}</button>
                <button class="menu_button" id="rdg-img-arts">${T('Только реликвии')}</button>
            </div>
                </div>
            </div>

            <div class="inline-drawer rdg-sub">
                <div class="rdg-drawer-toggle inline-drawer-header" style="cursor:pointer;">
                    <b>${T('🎲 ГМ-режим · проверка')}</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
                <div class="inline-drawer-content" style="display:none;">
                    <small>${T('Работает с открытым чатом персонажа.')}</small>
                    <div class="flex-container flexgap5" style="flex-wrap:wrap;margin-bottom:6px">
                        <button class="menu_button" id="rdg-gm-tk">${T('+10 круток')}</button>
                        <button class="menu_button" id="rdg-gm-tk50">${T('+50 круток')}</button>
                        <button class="menu_button" id="rdg-gm-sh">${T('+500 осколков')}</button>
                        <button class="menu_button" id="rdg-gm-mt">${T('+100 материалов')}</button>
                    </div>
                    <div class="flex-container flexgap5" style="flex-wrap:wrap;margin-bottom:6px">
                        <button class="menu_button" id="rdg-gm-heroes">${T('✦ Выковать спутников (ИИ)')}</button>
                        <button class="menu_button" id="rdg-gm-unlock">${T('🔓 Открыть всех героев')}</button>
                    </div>
                    <div class="flex-container flexgap5" style="flex-wrap:wrap;margin-bottom:6px">
                        <button class="menu_button" id="rdg-gm-awaken">${T('★ Пробуждение +1 всем')}</button>
                        <button class="menu_button" id="rdg-gm-maxart">${T('💎 Артефакты на максимум')}</button>
                        <button class="menu_button" id="rdg-gm-wipe">${T('🧹 Обнулить героев')}</button>
                    </div>
                    <small>${T('«Обнулить героев» стирает каст, чтобы выковать его заново. Осколки и хроника не тронутся.')}</small>
                </div>
            </div>

            <hr class="sysHR">
            <button class="menu_button" id="rdg-reforge">${T('♻ Перековать мир этого персонажа')}</button>
            <small>${T('Артефакты и норы создадутся заново, вместе с памятью этих нор. Осколки, крутки, спутники и хроника останутся.')}</small>
        </div></div></div>`;
}
/* FEATURE (by request): "Обнулить героев" / "Перековать мир" used to fire on a
   single click with no way back — a misclick could erase a whole cast's chapters
   and drawn portraits. This makes the SECOND click the one that actually commits:
   the first click just arms the button (visibly, with a plain-language warning)
   and disarms itself after a few seconds if nothing follows.
   Registered with { capture: true } so it always runs before the button's own
   jQuery .on('click', ...) handler, regardless of which was bound first. */
export function armDestructive(sel, armedLabel) {
    const el = document.querySelector(sel);
    if (!el) return;
    let armed = false, timer = null;
    const orig = el.innerHTML;
    const disarm = () => { armed = false; if (timer) clearTimeout(timer); el.classList.remove('rdg-armed'); el.innerHTML = orig; };
    el.addEventListener('click', e => {
        if (armed) { disarm(); return; }                     // second click: let the real handler run
        e.preventDefault(); e.stopImmediatePropagation();     // first click: only arm, don't act yet
        armed = true;
        el.innerHTML = armedLabel;
        el.classList.add('rdg-armed');
        timer = setTimeout(disarm, 3000);
    }, true);
}
/* Перевод применяется СРАЗУ и везде: панель настроек пересобирается (иначе она
   оставалась на старом языке до перезагрузки страницы), левая колонка помечается
   на перестройку, окно перерисовывается. */
export function applyLangEverywhere() {
    const open = jQuery('.rdg-settings .inline-drawer-content:visible').length > 0;
    try { setupUI(); } catch (e) { console.warn('[Dungeons] не вышло пересобрать настройки', e); }
    if (open) jQuery('#rdg-drawer').show();
    const rl = document.getElementById('rdg-rail'); if (rl) rl.removeAttribute('data-built');
    hooks.render(); ensureUI();
}

/* The settings in framed groups, the way RPG Vitals has them: each <h4> heading and what follows it,
   up to the next heading, go into one frame. Nothing is rebuilt — the same elements are moved, so every
   id and every handler stays as it was. A nested drawer stands on its own; the old rulers go. */
export function frameSettings(root) {
    if (!root) return;
    root.querySelectorAll('.inline-drawer-content').forEach(content => {
        if (content.dataset.framed) return;
        content.dataset.framed = '1';
        let box = null;
        [...content.children].forEach(el => {
            if (el.tagName === 'H4') {
                box = document.createElement('div');
                box.className = 'tsx-frame';
                content.insertBefore(box, el);
                el.classList.add('tsx-framehead');
                box.appendChild(el);
                return;
            }
            if (el.tagName === 'HR' && el.classList.contains('sysHR')) { el.remove(); return; }
            // a drawer inside the settings: framed like the rest, still opening and closing
            if (el.classList.contains('inline-drawer')) { el.classList.add('tsx-subframe'); box = null; return; }
            // what follows a drawer, before the next heading, is not left loose between frames
            if (!box && content.querySelector(':scope > .tsx-frame, :scope > .tsx-subframe')) {
                box = document.createElement('div');
                box.className = 'tsx-frame tsx-loose';
                content.insertBefore(box, el);
            }
            if (box) box.appendChild(el);
        });
    });
}

export function setupUI() {
    jQuery('.rdg-settings').remove();
    jQuery('#extensions_settings').append(settingsHtml());
    frameSettings(document.querySelector('.rdg-settings'));
    jQuery('.rdg-settings .rdg-drawer-toggle').on('click', function () {
        jQuery(this).next('.inline-drawer-content').slideToggle();
        jQuery(this).find('.inline-drawer-icon').toggleClass('down up');
    });
    const num = (sel, key, min, max, dflt) => jQuery(sel).val(settings[key]).on('change', function () {
        let v = parseFloat(jQuery(this).val());
        if (!isFinite(v)) v = dflt;                       // an emptied field must not poison the setting
        v = Math.max(min, Math.min(max, v));
        settings[key] = v; jQuery(this).val(v); saveSettings();
    });
    jQuery('#rdg-enabled').prop('checked', settings.enabled).on('change', function () {
        settings.enabled = this.checked; saveSettings(); ensureUI();
    });
    jQuery('#rdg-url').val(settings.baseUrl).on('change', function () { settings.baseUrl = jQuery(this).val().trim(); saveSettings(); });
    jQuery('#rdg-key').val(settings.apiKey).on('change', function () { settings.apiKey = jQuery(this).val().trim(); saveSettings(); });
    jQuery('#rdg-model').val(settings.model).on('change', function () { settings.model = jQuery(this).val().trim(); saveSettings(); });
    num('#rdg-temp', 'temperature', 0, 2, 0.9);
    // ползунок, как в Линзе: число рядом обновляется сразу, сохраняется на отпускании
    const showTemp = () => jQuery('#rdg-tempval').text(Number(jQuery('#rdg-temp').val()).toFixed(1));
    jQuery('#rdg-temp').on('input', showTemp); showTemp();
    /* Проверка связи — через /models: это бесплатно, токены не тратятся. Заодно видно,
       откуда взят ключ, если свой не вписан, и есть ли выбранная модель у провайдера. */
    const apiNote = (txt, kind) => jQuery('#rdg-apinote').text(txt).attr('data-kind', kind || '');
    const refreshApiNote = () => {
        const c = apiConf();
        if (c.from) apiNote(`${T('Ключ взят из')} ${c.from}${c.model ? ' · ' + c.model : ''}`);
        else if (!c.key && !isLocalEndpoint(c.url)) apiNote(T('Ключа нет — впиши свой или включи соседнее расширение с ключом.'), 'bad');
        else apiNote('');
    };
    refreshApiNote();
    jQuery('#rdg-url, #rdg-key, #rdg-model').on('change', refreshApiNote);
    jQuery('#rdg-api-test').on('click', async () => {
        const c = apiConf();
        if (!c.key) { refreshApiNote(); return; }
        apiNote(T('проверяю…'), 'wait');
        const base = normalizeBase(c.url) || 'https://openrouter.ai/api/v1';
        try {
            const r = await fetch(base + '/models', { headers: { 'Authorization': `Bearer ${String(c.key).trim()}` } });
            if (r.status === 401 || r.status === 403) { apiNote(T('Ключ не подошёл.'), 'bad'); return; }
            if (!r.ok) { apiNote(`${T('Провайдер ответил')} ${r.status}.`, 'bad'); return; }
            let list = [];
            try { const j = await r.json(); list = (j?.data || j?.models || []).map(m => m?.id || m?.name || m).filter(x => typeof x === 'string'); } catch (e) { }
            const has = !c.model || !list.length || list.includes(c.model);
            apiNote(`✓ ${T('на связи')}${c.from ? ` · ${T('ключ из')} ${c.from}` : ''}${has ? '' : ` · ${T('модели')} ${c.model} ${T('у провайдера нет')}`}`, has ? 'ok' : 'bad');
        } catch (e) {
            apiNote(`${T('Не достучалась до')} ${base}`, 'bad');
        }
    });
    jQuery('#rdg-lang').val(settings.language).on('change', function () { settings.language = jQuery(this).val(); saveSettings(true); });
    /* Каст применяется при ковке. Если каст у этого персонажа уже выкован, менять
       настройку можно, но видно её станет только после перековки — говорим об этом
       сразу, иначе человек меняет и не понимает, почему ничего не произошло. */
    jQuery('#rdg-cast').val(castMode()).on('change', function () {
        settings.cast = jQuery(this).val(); saveSettings(true);
        const p = settings.profiles && settings.profiles[profileKey()];
        if (p && (p.heroes || []).some(h => h && !h.stub)) {
            toast('info', T('Запомнила. Уже выкованный каст не изменится — сотри его в ГМ-режиме и выкуй заново.'));
        }
    });
    jQuery('#rdg-ageband').val(AGE_BANDS[settings.ageBand] ? settings.ageBand : '18-32')
        .on('change', function () { settings.ageBand = jQuery(this).val(); saveSettings(true); });
    jQuery('#rdg-castnotes').val(settings.castNotes || '')
        .on('change', function () { settings.castNotes = jQuery(this).val().slice(0, 700); saveSettings(true); });
    /* BUG FIX (4.7.1). Языков было два, и оба назывались «Русский»: один переводил
       игровую панель, второй задавал язык ИИ. Понять, который за что, было нельзя, а
       панель НАСТРОЕК не переводилась ни тем, ни другим — setupUI() строит её один раз
       при запуске и на смену языка не перестраивалась, так что до F5 она оставалась
       английской при любом выборе. Отсюда и «зачем там два русских».

       Теперь язык один и отвечает за всё сразу. Разные языки для панели и для ИИ —
       это галочка, по умолчанию снятая: возможность осталась, но на виду её нет. */
    /* BUG FIX (4.9.1): the box was shown ticked only when the two languages already
       differed — but ticking it is how you GET to choose a second one. It unticked
       itself on the redraw right after the click, and the second list never appeared. */
    const splitLang = !!settings.splitLang;
    jQuery('#rdg-splitlang').prop('checked', splitLang);
    jQuery('#rdg-lang').closest('select').toggle(splitLang);
    jQuery('#rdg-lang').toggle(splitLang);
    jQuery('#rdg-uilang').val(settings.uiLang || 'en').on('change', function () {
        settings.uiLang = jQuery(this).val();
        if (!settings.splitLang) settings.language = hasLocale(settings.uiLang) ? settings.uiLang : 'en';   // один язык — значит один
        saveSettings(true);
        applyLangEverywhere();
    });
    jQuery('#rdg-splitlang').on('change', function () {
        settings.splitLang = !!this.checked;
        if (!settings.splitLang) settings.language = hasLocale(settings.uiLang) ? settings.uiLang : 'en';
        saveSettings(true);
        applyLangEverywhere();
    });
    for (const [sel, key] of [['#rdg-auto-heroes', 'autoHeroes'], ['#rdg-auto-art-h', 'autoArtHeroes'], ['#rdg-auto-art-a', 'autoArtRelics'], ['#rdg-auto-cards', 'autoCards'], ['#rdg-auto-lore', 'autoLore'], ['#rdg-lazy-ch', 'lazyChapters'], ['#rdg-sound', 'sound']]) {
        const $c = jQuery(sel);
        if (!$c.length) continue;
        $c.prop('checked', settings[key] !== undefined ? !!settings[key] : !!defaults[key]);
        $c.on('change', function () { settings[key] = !!this.checked; saveSettings(true); });
    }
    for (const [sel, key, lo, hi] of [['#rdg-retries', 'retries', 0, 5], ['#rdg-timeout', 'timeoutSec', 20, 600]]) {
        const $n = jQuery(sel);
        if (!$n.length) continue;
        $n.val(settings[key] ?? defaults[key]);
        $n.on('change', function () {
            const v = Number(this.value);
            settings[key] = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : defaults[key];
            this.value = settings[key];
            saveSettings(true);
        });
    }
    hooks.paintUsage();
    jQuery('#rdg-usage-reset').on('click', () => {
        tokenUse = { calls: 0, prompt: 0, completion: 0, failed: 0, retried: 0 };
        hooks.paintUsage();
    });

    (async () => {
        const $b = jQuery('#rdg-lore-book');
        if (!$b.length) return;
        const names = await listBooks();
        /* BUG FIX: список целиком заменялся названиями книг — и пункт «Автоматически»
           пропадал. В Таверне в поле показывалась первая книга, хотя в настройках стоял
           авто-выбор, а вернуть «Автоматически» было уже нельзя. Теперь он всегда первый. */
        const auto = `<option value="">${esc(T('Автоматически (лорбук персонажа или чата)'))}</option>`;
        const cur = settings.loreBook || '';
        const list = cur && !names.includes(cur) ? [cur, ...names] : names;   // выбранная книга не теряется, даже если её сейчас нет
        $b.html(auto + list.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(''));
        $b.val(cur);
        $b.on('change', function () { settings.loreBook = this.value; saveSettings(true); });
    })();
    const ic = imgCfg();
    const bindImg = (sel, key, kind) => {
        const $e = jQuery(sel);
        if (!$e.length) return;
        if (kind === 'check') { $e.prop('checked', !!ic[key]); $e.on('change', function () { imgCfg()[key] = !!this.checked; saveSettings(true); }); }
        else { $e.val(ic[key] || ''); $e.on('input change', function () { imgCfg()[key] = this.value; saveSettings(); }); }
    };
    const hubNote = () => { const h = hubImg(); jQuery('#rdg-img-hubnote').css('display', h ? 'block' : 'none').text(h ? (h.kind === 'local' ? T('Рисует ComfyUI из Хаба') + ` (${h.apiUrl}). ` : T('Рисует облако из Хаба') + ` (${h.model}). `) + T('Поля ниже остаются твоими — вернутся, если в Хабе выбрать «своё».') : ''); };
    hubNote();
    window.removeEventListener('rpg:hub-images', window.__rdgHubNote || (() => { }));
    window.__rdgHubNote = hubNote; window.addEventListener('rpg:hub-images', hubNote);
    bindImg('#rdg-img-on', 'enabled', 'check');
    bindImg('#rdg-img-mode', 'mode');
    bindImg('#rdg-img-url', 'apiUrl');
    bindImg('#rdg-img-key', 'apiKey');
    bindImg('#rdg-img-model', 'model');
    bindImg('#rdg-img-size', 'size');
    bindImg('#rdg-img-style', 'style');
    bindImg('#rdg-img-htpl', 'heroTpl');
    bindImg('#rdg-img-atpl', 'artTpl');

    /* ---------- ComfyUI ---------- */
    const cc = comfyCfg();
    // список из ComfyUI; если ещё не загружен — хотя бы сохранённое значение, чтобы его не потерять
    const fillSel = (sel, list, cur, emptyLabel) => {
        const items = Array.isArray(list) && list.length ? list.slice() : [];
        if (cur && !items.includes(cur)) items.unshift(cur);
        const head = emptyLabel !== undefined ? `<option value="">${esc(emptyLabel)}</option>` : '';
        jQuery(sel).html(head + items.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')).val(cur || '');
    };
    const fillComfyLists = () => {
        const i = rt.comfyInfoCache || {};
        fillSel('#rdg-comfy-ckpt', i.ckpts, cc.ckpt, T('первая по списку'));
        fillSel('#rdg-comfy-lora', i.loras, cc.lora, T('без лоры'));
        fillSel('#rdg-comfy-sampler', i.samplers, cc.sampler);
        fillSel('#rdg-comfy-sched', i.schedulers, cc.scheduler);
    };
    const comfyState = (txt, kind) => jQuery('#rdg-comfy-state').text(txt).attr('data-kind', kind || '');
    const comfyTest = async (quiet) => {
        comfyState(T('проверяю…'), 'wait');
        try {
            const i = await comfyInfo(true);
            fillComfyLists();
            const from = hubImg() ? ` · ${T('адрес из Хаба')}` : !String(imgCfg().apiUrl || '').trim() && comfyBorrowed() ? ` · ${T('адрес взят из Линзы')}` : '';
            comfyState(`✓ ${T('на связи')} · ${T('моделей')} ${i.ckpts.length} · ${T('лор')} ${i.loras.length}${from}`, 'ok');
            if (!quiet && !i.ckpts.length) toast('warning', drawErrText(comfyErr('comfy-nockpt', '')));
        } catch (e) {
            comfyState(drawErrText(e), 'bad');
            if (!quiet) toast('warning', drawErrText(e));
        }
    };
    const comfyShow = () => {
        const on = detectImageMode() === 'comfy';
        jQuery('#rdg-comfy').toggle(on);
        jQuery('.rdg-settings .rdg-cloudonly').toggle(!on);
        // в режиме ComfyUI подсказка в поле адреса — его адрес (или подсмотренный у Линзы)
        jQuery('#rdg-img-url').attr('placeholder', on ? (comfyBorrowed() || 'http://127.0.0.1:8188') : 'https://api.navy/v1');
        return on;
    };
    fillComfyLists();
    jQuery('#rdg-comfy-lstr').val(cc.loraStrength);
    jQuery('#rdg-comfy-steps').val(cc.steps);
    jQuery('#rdg-comfy-cfg').val(cc.cfg);
    jQuery('#rdg-comfy-hires').prop('checked', !!cc.hires);
    jQuery('#rdg-comfy-neg').val(cc.negative);
    jQuery('#rdg-comfy-wf').val(cc.workflow);
    const bindC = (sel, key, conv) => jQuery(sel).on('change', function () {
        const v = conv ? conv(this) : this.value;
        comfyCfg()[key] = v;
        if (conv && this.type === 'number') this.value = v;
        saveSettings(true);
    });
    const clampNum = (lo, hi, dflt) => el => { const n = Number(el.value); return Number.isFinite(n) && el.value !== '' ? Math.max(lo, Math.min(hi, n)) : dflt; };
    bindC('#rdg-comfy-ckpt', 'ckpt');
    bindC('#rdg-comfy-lora', 'lora');
    bindC('#rdg-comfy-sampler', 'sampler');
    bindC('#rdg-comfy-sched', 'scheduler');
    bindC('#rdg-comfy-lstr', 'loraStrength', clampNum(-2, 2, 0.8));
    bindC('#rdg-comfy-steps', 'steps', clampNum(1, 150, 26));
    bindC('#rdg-comfy-cfg', 'cfg', clampNum(1, 30, 6));
    bindC('#rdg-comfy-hires', 'hires', el => !!el.checked);
    bindC('#rdg-comfy-neg', 'negative', el => String(el.value).slice(0, 2000));
    jQuery('#rdg-comfy-wf').on('change', function () {
        const t = String(this.value || '').trim();
        // проверяем сразу, а не в момент рисования: ошибку легче понять, пока поле перед глазами
        if (t) { try { comfyFillCustom(t, { prompt: '', negative: '', seed: 1, w: 8, h: 8, ckpt: '' }); } catch (e) { toast('warning', drawErrText(e)); } }
        comfyCfg().workflow = t.slice(0, 60000);
        saveSettings(true);
    });
    jQuery('#rdg-comfy-test').on('click', () => comfyTest(false));
    jQuery('#rdg-img-mode, #rdg-img-url').on('change', () => { if (comfyShow() && !rt.comfyInfoCache) comfyTest(true); });
    if (comfyShow() && comfyBaseUrl()) comfyTest(true);
    /* BUG FIX (аудит 2026-10, класс 2.1): у autoDrawAll сторож смены чата есть, а у
       этих трёх «всем сразу» его не было. Нажали «нарисовать всем», ушли в другой
       чат — цикл шёл дальше, но genHeroArt/genFullCard/addToLorebook берут профиль
       заново по id, то есть рисовали и писали УЖЕ ДРУГОМУ персонажу: деньги за то,
       чего не просили, и записи в лорбуке чужого героя. */
    const drawAll = async (list, fn, what) => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        if (!imgCfg().enabled) { toast('info', T('Сначала включи генерацию портретов.')); return; }
        const items = list(p);
        if (!items.length) { toast('info', T('Пока нечего рисовать.')); return; }
        const myKey = profileKey();
        toast('info', `${T('Рисую')} ${items.length} ${what}… ${T('это займёт время.')}`);
        for (const it of items) { if (profileKey() !== myKey) return; await fn(it.id); }
        toast('success', T('Готово.'));
    };
    jQuery('#rdg-img-go').on('click', () => {
        if (!profile()) { toast('info', T('Открой чат с персонажем.')); return; }
        if (!imgCfg().enabled) { toast('info', T('Сначала включи генерацию портретов.')); return; }
        autoDrawAll();
    });
    jQuery('#rdg-img-all').on('click', () => drawAll(p => p.heroes.filter(h => !h.img), genHeroArt, T('портретов')));
    jQuery('#rdg-img-arts').on('click', () => drawAll(p => p.artifacts.filter(a => !a.img), genArtArt, T('реликвий')));
    jQuery('#rdg-lore-all').on('click', async () => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        const list = p.heroes.filter(h => h.unlocked);
        if (!list.length) { toast('info', T('Открытых спутников пока нет.')); return; }
        const myKey = profileKey();
        for (const h of list) { if (profileKey() !== myKey) return; await addToLorebook(h.id); }
    });
    jQuery('#rdg-cards-all').on('click', async () => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        const list = p.heroes.filter(h => h.unlocked && !h.cardFull);
        if (!list.length) { toast('info', T('У всех открытых спутников карты уже есть.')); return; }
        const myKey = profileKey();
        toast('info', `${T('Пишу')} ${list.length} ${T('карт…')} ${T('это займёт время.')}`);
        for (const h of list) { if (profileKey() !== myKey) return; await genFullCard(h.id); }
        toast('success', T('Карты готовы.'));
    });
    const gm = (sel, fn, msg) => jQuery(sel).on('click', () => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        if (!p.forged) { toast('info', T('Сначала выкуй мир — открой нору.')); return; }
        if (anyBusy(p)) { toast('info', T('ИИ сейчас занят этим героем — дождись ответа.')); return; }
        fn(p);
        saveSettings(true);
        hooks.render();
        if (msg) toast('success', msg);
    });
    gm('#rdg-gm-tk', p => { p.tickets += 10; }, T('Выдано 10 круток.'));
    gm('#rdg-gm-tk50', p => { p.tickets += 50; }, T('Выдано 50 круток.'));
    gm('#rdg-gm-sh', p => { p.shards += 500; }, T('Выдано 500 осколков.'));
    gm('#rdg-gm-mt', p => { p.mats += 100; }, T('Выдано 100 материалов.'));
    gm('#rdg-gm-unlock', p => { seedHeroes(p); p.heroes.forEach(h => h.unlocked = true); }, T('Все спутники открыты — проверяй Досье.'));
    gm('#rdg-gm-awaken', p => { seedHeroes(p); p.heroes.forEach(h => { h.unlocked = true; h.awaken = Math.min(6, (h.awaken || 0) + 1); }); }, T('Пробуждение +1 — открылась следующая глава.'));
    gm('#rdg-gm-maxart', p => { p.artifacts.forEach(a => a.lvl = ART_MAX); }, T('Все реликвии на максимуме.'));
    gm('#rdg-gm-wipe', p => { p.heroes = []; p.team = []; p.pity5 = 0; p.pity4 = 0; rt.heroForgeTried = false; rt.heroForgeState = ''; }, T('Каст стёрт — открой Призыв, чтобы выковать заново.'));
    jQuery('#rdg-gm-heroes').on('click', () => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        if (!p.forged) { toast('info', T('Сначала выкуй мир — открой нору.')); return; }
        if (anyBusy(p)) { toast('info', T('ИИ сейчас занят этим героем — дождись ответа.')); return; }
        rt.heroForgeTried = true;
        forgeHeroes();
    });
    jQuery('#rdg-reforge').on('click', () => {
        const p = profile();
        if (!p) { toast('info', T('Открой чат с персонажем.')); return; }
        if (anyBusy(p)) { toast('info', T('ИИ сейчас занят этим героем — дождись ответа.')); return; }
        /* BUG FIX (аудит 2026-10, класс 2.16): сбрасывались артефакты и норы, а память
           нор и глубины — нет. Новые норы получают те же id d1..d6, то есть свежая
           «Заброшенная библиотека» наследовала память старого «Подвала школы»:
           писателю сцен уходило «тут уже были 4 раза, сорвались на 7-м ходу» про
           место, которого никогда не существовало, и полоска глубины врала.
           Виток Бездны (cleared.abyss) к миру нор не относится и остаётся. */
        const abyss = p.cleared && p.cleared.abyss;
        p.forged = false; p.artifacts = []; p.dungeons = [];
        p.memory = {};
        p.cleared = abyss ? { abyss } : {};
        saveSettings(true); hooks.render();
        toast('info', T('Мир сброшен — открой нору и выкуй заново.'));
    });
    armDestructive('#rdg-gm-wipe', T('⚠ Точно? Ещё раз, чтобы стереть'));
    armDestructive('#rdg-reforge', T('⚠ Точно? Ещё раз, чтобы сбросить'));
}
