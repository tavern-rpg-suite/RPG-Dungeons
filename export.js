import { characters, name1 } from '../../../../script.js';
import { getContext } from '../../../extensions.js';
import { I18N } from './locales/i18n.js';
import { CRC_T } from './constants.js';
import { FULL_CARD_SYS } from './prompts.js';
import {
    settings, ui, rt, hooks, T, esc, clip, toast, genLang,
    profileKey, cardText, profile, artById, heroById, canonLine, saveSettings,
} from './state.js';
import { callAI, isCancel } from './api.js';

export async function genFullCard(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h || ui.busy) return;
    ui.busy = true; hooks.render();
    const a = artById(p, h.art);
    const chapters = (h.chapters || []).filter(c => c.x).map(c => `${c.t}: ${c.x}`).join('\n\n');
    const usr = `Write the character card for this companion.

THEY BELONG TO THIS WORLD (the player's own character card):
${cardText()}

COMPANION — THIS IS CANON, DO NOT CHANGE ANY OF IT:
Name: ${h.name}
Gender: ${h.gender || 'as implied by the name'}
Role: ${h.role || ''}
Age: ${h.age || 'unknown'}
Suit/motif: ${I18N.en[h.suit] || h.suit || ''}
Appearance (canon): ${canonLine(h, 'en')}
Skin and features: ${h.canon?.skin || '—'}
Hair: ${h.canon?.hair || '—'}
Eyes: ${h.canon?.eyes || '—'}
Body: ${h.canon?.body || '—'}
Clothes: ${h.canon?.clothes || '—'}
Scent: ${h.canon?.scent || '—'}
Who they are: ${h.lore || ''}
Their artifact: ${a ? `«${a.name}» — ${a.desc}` : '—'}
Their skills: ${(h.skills || []).map(s => `${s.n} (${s.d})`).join('; ') || '—'}
${chapters ? `\nTHEIR STORY SO FAR:\n${chapters}` : ''}
${h.card ? `\nSHORT W++ VERSION (keep it consistent):\n${h.card}` : ''}

HARD RULE: the appearance, clothes and scent in the card must reproduce the canon above — same gender, same hair, same eyes, same build, same clothes, same scent. Do not invent a different look, do not change their gender, do not age them. A portrait has already been drawn from this canon, so the card must match it.`;
    try {
        const out = await callAI(FULL_CARD_SYS, usr, 6000);
        const raw = out && (out.raw_card || out.rawCard || out.card);
        if (!raw) throw new Error('empty');
        h.cardFull = String(raw).slice(0, 12000);
        if (out.name) h.cardName = clip(out.name, 60);
        saveSettings(true);
        toast('success', T('Полная карта готова.'));
    } catch (e) {
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else { console.error('[Dungeons] полная карта', e); toast('warning', T('ИИ не ответил — попробуй ещё раз.')); }
    }
    ui.busy = false; hooks.render();
}

/* ---------- PNG с зашитой карточкой (формат SillyTavern V2) ---------- */

export function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_T[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}
export function b64encodeUTF8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
}
// собрать tEXt-чанк и вставить его перед IEND
export function pngWithChara(pngBytes, keyword, textB64) {
    const kw = new TextEncoder().encode(keyword);
    const tx = new TextEncoder().encode(textB64);
    const dataLen = kw.length + 1 + tx.length;
    const chunk = new Uint8Array(12 + dataLen);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, dataLen);
    chunk.set(new TextEncoder().encode('tEXt'), 4);
    chunk.set(kw, 8);
    chunk[8 + kw.length] = 0;
    chunk.set(tx, 8 + kw.length + 1);
    dv.setUint32(8 + dataLen, crc32(chunk.subarray(4, 8 + dataLen)));
    // ищем IEND: последние 12 байт файла
    const iend = pngBytes.length - 12;
    const out = new Uint8Array(pngBytes.length + chunk.length);
    out.set(pngBytes.subarray(0, iend), 0);
    out.set(chunk, iend);
    out.set(pngBytes.subarray(iend), iend + chunk.length);
    return out;
}
export function loadImg(srcUrl) {
    return new Promise((res, rej) => {
        const im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('img'));
        im.src = srcUrl;
    });
}
export async function heroPngBytes(h) {
    const W = 512, H = 768;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const cx = cv.getContext('2d');
    // подложка на случай, если портрета нет или он не загрузился
    const g = cx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3d2c15'); g.addColorStop(1, '#140d05');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    if (h.img) {
        try {
            const im = await loadImg(h.img);
            const s = Math.max(W / im.width, H / im.height);
            const w = im.width * s, ht = im.height * s;
            cx.drawImage(im, (W - w) / 2, (H - ht) / 2, w, ht);
        } catch (e) { console.warn('[Dungeons] портрет не лёг в PNG', e); }
    }
    // золотая рамка и подпись
    cx.strokeStyle = '#c69a37'; cx.lineWidth = 6;
    cx.strokeRect(3, 3, W - 6, H - 6);
    cx.fillStyle = 'rgba(12,8,3,.72)';
    cx.fillRect(0, H - 92, W, 92);
    cx.fillStyle = '#f4dd97';
    cx.font = '700 38px Georgia, serif';
    cx.textAlign = 'center';
    cx.fillText(String(h.name || '').slice(0, 24), W / 2, H - 48);
    cx.fillStyle = '#c8b58a';
    cx.font = '20px Georgia, serif';
    cx.fillText(String(h.role || T(h.suit || '')).slice(0, 40), W / 2, H - 20);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
}
export async function exportHeroPng(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h) return;
    const body = ui.cardMode === 'full' ? (h.cardFull || '') : (h.card || '');
    if (!body.trim()) { toast('info', T('Сначала сгенерируй карту.')); return; }
    try {
        const v2 = {
            spec: 'chara_card_v2', spec_version: '2.0',
            data: {
                name: h.cardName || h.name,
                description: body,
                personality: h.role || '',
                scenario: h.lore || '',
                first_mes: '',
                mes_example: '',
                creator_notes: `${T('Выковано «Кроличьей норой» из карточки персонажа. Артефакт:')} ${(artById(p, h.art) || {}).name || '—'}.`,
                system_prompt: '', post_history_instructions: '',
                alternate_greetings: [],
                character_book: undefined,
                tags: ['rpg-dungeons', I18N.en[h.suit] || h.suit || ''].filter(Boolean),
                creator: 'RPG Dungeons', character_version: '1.0',
                extensions: {}
            },
            name: h.cardName || h.name, description: body,
            personality: h.role || '', scenario: h.lore || '', first_mes: '', mes_example: ''
        };
        const png = await heroPngBytes(h);
        const out = pngWithChara(png, 'chara', b64encodeUTF8(JSON.stringify(v2)));
        const url = URL.createObjectURL(new Blob([out], { type: 'image/png' }));
        const a2 = document.createElement('a');
        a2.href = url;
        a2.download = `${String(h.name || 'companion').replace(/[^\w\u0400-\u04FF -]+/g, '')}.png`;
        document.body.appendChild(a2); a2.click(); a2.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('success', T('PNG сохранён — его можно импортировать в SillyTavern.'));
    } catch (e) {
        console.error('[Dungeons] экспорт PNG', e);
        toast('warning', T('Не вышло собрать PNG: ') + e.message);
    }
}


/* ============================================================
   ЛОРБУК — запись о спутнике в мировую информацию
   ============================================================ */
// world-info.js грузим динамически: если у пользователя другая сборка Таверны,
// расширение просто останется без лорбука, а не рухнет целиком
export async function wi() {
    if (rt.WI) return rt.WI;
    for (const path of ['../../../world-info.js', '../../../../scripts/world-info.js']) {
        try {
            const m = await import(path);
            if (m && typeof m.loadWorldInfo === 'function') { rt.WI = m; return rt.WI; }
        } catch (e) { /* пробуем следующий путь */ }
    }
    throw new Error('no-wi');
}
// Какой лорбук «тот самый»: сперва выбранный вручную, потом привязанный к персонажу,
// потом лорбук чата, потом первый из активных глобально.
export function guessBookName() {
    if (settings.loreBook) return settings.loreBook;
    try {
        const ctx = getContext();
        const ch = characters?.[ctx.characterId];
        const own = ch?.data?.extensions?.world;
        if (own) return own;
        const chat = ctx.chatMetadata?.world_info || window.chat_metadata?.world_info;
        if (chat) return chat;
        const sel = window.selected_world_info;
        if (Array.isArray(sel) && sel.length) return sel[0];
    } catch (e) { }
    return '';
}
export async function listBooks() {
    try {
        await wi();
        const names = window.world_names;
        return Array.isArray(names) ? names.slice() : [];
    } catch (e) { return []; }
}
export async function loreCardText(h) {
    const p = profile();
    const a = artById(p, h.art);
    const sys = `You write a compact lorebook entry for a roleplay character, in the bracketed W++-style format. Return ONLY JSON:
{"entry":"the entry text"}

FORMAT — follow it exactly, same tags, same bracket style:
[CHARACTER("Name")]
[AGE("...")]
[ROLE("...", "...")]
[APPEARANCE("hair colour + style", "eye colour", "skin", "build", "height in cm")]
[ATTIRE("...", "...")]
[ARTIFACT("artifact name", "what it does and what it means to them")]
[PERSONALITY("...", "...", "...")]
[ARCHETYPE("..." + "...")]
[PREFERENCES]
POSITION: ...
SPECIALTY: ...
NSFW_TRAITS: ...
[/PREFERENCES]
[BACKGROUND("...", "...")]
[LIKES("...", "...")]
[DISLIKES("...", "...")]

Rules:
- APPEARANCE and ATTIRE must reproduce the canon given below — same gender, hair, eyes, build, height, clothes. Never invent a different look.
- AGE must match the canon age given below. If none is given, infer a plausible one from their role and appearance rather than skipping the tag or writing "unknown".
- Hair and eye colour must be stated plainly, e.g. "dark brown, wavy" / "grey-blue" — never write "unknown". If the canon below doesn't spell out a colour, pick one that fits the character and their portrait rather than leaving it blank.
- ARTIFACT must name their actual artifact from the canon below and describe it in a few words — never invent a different one, never leave it generic.
- Adapt the PREFERENCES block to who this character actually is: POSITION/SPECIALTY/NSFW_TRAITS describe their intimate dynamic, drawn from their personality, not a generic template.
- If chapters of their story are given below, use them as real source material for BACKGROUND/PERSONALITY/LIKES — specific moments and details, not a restatement of the chapter itself.
- Use {{user}} where the player is meant.
- The entry is in English (lorebook convention), keep proper names as they are.`;
    const chapters = (h.chapters || []).filter(c => c.x && c.x.trim())
        .map(c => `${c.t}: ${String(c.x).slice(0, 350)}…`).join('\n');
    const usr = `CANON — DO NOT CONTRADICT:
Name: ${h.name}
Gender: ${h.gender || 'as implied by the name'}
Age: ${h.age || '—'}
Role: ${h.role || ''}
Appearance: ${canonLine(h, 'en')}
Skin: ${h.canon?.skin || '—'} | Hair: ${h.canon?.hair || '—'} | Eyes: ${h.canon?.eyes || '—'} | Body/height: ${h.canon?.body || '—'}
Clothes: ${h.canon?.clothes || '—'} | Scent: ${h.canon?.scent || '—'}
Who they are: ${h.lore || ''}
Their artifact: ${a ? `«${a.name}» — ${a.desc}` : '—'}
Skills: ${(h.skills || []).map(s => s.n).join(', ') || '—'}
${h.cardFull ? `\nFULL CARD (stay consistent with it):\n${String(h.cardFull).slice(0, 3000)}` : ''}
${chapters ? `\nWRITTEN CHAPTERS OF THEIR STORY (real source material for BACKGROUND/PERSONALITY/LIKES):\n${chapters}` : ''}

THE WORLD THEY LIVE IN:
${cardText().slice(0, 2000)}`;
    const out = await callAI(sys, usr, 2000);
    const t = out && (out.entry || out.text || out.raw_card);
    if (!t) throw new Error('empty');
    // FEATURE (by request): wrapped in <Name>...</Name> so the model can clearly see
    // where this character's block starts and ends among other lorebook entries.
    // Done here in code (not asked of the AI) so the tag always matches the real name exactly.
    return `<${h.name}>\n${String(t).slice(0, 8000)}\n</${h.name}>`;
}
export async function addToLorebook(id) {
    const p = profile(), h = heroById(p, id);
    if (!p || !h || ui.busy) return;
    let mod;
    try { mod = await wi(); }
    catch (e) { toast('warning', T('Не нашла модуль лорбуков в этой сборке Таверны.')); return; }
    const book = guessBookName();
    if (!book) { toast('info', T('Не вижу активный лорбук. Открой его в World Info или выбери в настройках расширения.')); return; }
    ui.busy = true; hooks.render();
    try {
        const text = h.loreEntry || await loreCardText(h);
        h.loreEntry = text;
        const data = await mod.loadWorldInfo(book);
        if (!data || !data.entries) throw new Error(T('Лорбук «') + book + T('» не открылся'));
        // уже добавляли этого спутника — обновляем ту же запись, а не плодим дубли
        let entry = Object.values(data.entries).find(e => e && e.comment === `RPG Dungeons · ${h.name}`);
        if (!entry) {
            const uids = Object.keys(data.entries).map(Number).filter(Number.isFinite);
            const uid = (uids.length ? Math.max(...uids) : -1) + 1;
            entry = {
                uid, key: [h.name], keysecondary: [], comment: `RPG Dungeons · ${h.name}`,
                content: '', constant: false, selective: true, order: 100, position: 0,
                disable: false, addMemo: true, excludeRecursion: false, probability: 100,
                useProbability: true, depth: 4, group: '', scanDepth: null,
                caseSensitive: null, matchWholeWords: null, automationId: '', role: null,
                vectorized: false, displayIndex: uid
            };
            data.entries[uid] = entry;
        }
        entry.key = [h.name, ...(h.cardName && h.cardName !== h.name ? [h.cardName] : [])];
        entry.content = text;
        await mod.saveWorldInfo(book, data, true);
        saveSettings(true);
        toast('success', `${T('Запись о')} ${h.name} ${T('добавлена в лорбук «')}${book}».`);
    } catch (e) {
        console.error('[Dungeons] лорбук', e);
        if (isCancel(e)) toast('info', T('Остановлено.'));
        else if (e && e.message === 'no-key') toast('warning', T('Сначала укажи API-ключ.'));
        else toast('warning', T('Не вышло записать в лорбук: ') + (e.message || T('ошибка')));
    }
    ui.busy = false; hooks.render();
}
