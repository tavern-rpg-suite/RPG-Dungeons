import { extension_settings } from '../../../extensions.js';
import { I18N } from './locales/i18n.js';
import { IMG_DEF, KEY_SOURCES, COMFY_DEF, COMFY_PH } from './constants.js';
import {
    settings, ui, tokenUse, rt, hooks, T, esc, toast,
    profileKey, profile, heroById, artById, canonLine, saveSettings,
} from './state.js';
import { G, I } from './icons.js';
import { normalizeBase, isTransient, sleep } from './api.js';
import { genFullCard, addToLorebook } from './export.js';

/* ============================================================
   ПОРТРЕТЫ — движок из «RPG Map & Locations Engine»
   openai:     POST /images/generations (api.navy, OpenAI, SD-прокси)
   openrouter: POST /images (nano-banana, grok)
   ============================================================ */
export function imgCfg() { if (!settings.images) settings.images = { ...IMG_DEF }; return settings.images; }
/* (Suite Hub 1.4) Хаб может дать Норе подключение для рисования: облако, заполненное там, или локальный ComfyUI.
   Только подключение — размер, шаблоны, чекпойнт и лоры остаются здешними. «Своё» в Хабе (по умолчанию) ничего
   не меняет. */
export function hubImg() {
    try {
        const h = extension_settings.tavern_rpg_engine && extension_settings.tavern_rpg_engine.images;
        const use = h && h.use && h.use.rpg_dungeons;
        const c = h && h.cloud, l = h && h.local;
        if (use === 'cloud' && c && String(c.url || '').trim() && String(c.model || '').trim())
            return { kind: 'cloud', apiUrl: String(c.url).trim().replace(/\/+$/, ''), apiKey: String(c.key || '').trim(), model: String(c.model).trim(), mode: c.mode === 'openai' || c.mode === 'openrouter' ? c.mode : 'auto' };
        if (use === 'local' && l && String(l.url || '').trim()) return { kind: 'local', apiUrl: String(l.url).trim().replace(/\/+$/, ''), apiKey: '', model: '', mode: 'comfy' };
    } catch (e) { /* сломанный хаб не должен мешать рисовать */ }
    return null;
}
// чем рисуем: здешние настройки, а подключение — из Хаба, когда он его даёт
export function imgUse() { const h = hubImg(); return h ? Object.assign({}, imgCfg(), h, { comfy: imgCfg().comfy }) : imgCfg(); }
export function aspectFromSize(size) {
    const m = /^(\d+)\s*[x×]\s*(\d+)$/.exec(String(size || '').trim());
    if (!m) return null;
    let w = +m[1], h = +m[2];
    const g = (a, b) => b ? g(b, a % b) : a;
    const d = g(w, h);
    return `${w / d}:${h / d}`;
}
export function detectImageMode() {
    const cfg = imgUse();
    if (cfg.mode === 'openai' || cfg.mode === 'openrouter' || cfg.mode === 'comfy') return cfg.mode;
    const url = String(cfg.apiUrl || '').toLowerCase();
    // у ComfyUI свой порт и своё имя, ни то ни другое облаку не принадлежит
    if (/:8188(\/|$)/.test(url) || url.includes('comfyui')) return 'comfy';
    // свой адрес пуст, а у соседа настроен ComfyUI — рисуем им, ничего не спрашивая
    if (!url && comfyBorrowed()) return 'comfy';
    return url.includes('openrouter') ? 'openrouter' : 'openai';
}
/* Готово ли рисование вообще. Раньше проверка была одна на всё — «есть адрес и
   модель», — а у ComfyUI модель выбирать не обязательно (возьмём первую), и адрес
   может быть подсмотрен у соседа. */
export function imgReady() {
    const cfg = imgUse();
    if (detectImageMode() === 'comfy') return !!comfyBaseUrl();
    return !!(cfg.apiUrl && cfg.model);
}
/* У рисования не было ни таймаута, ни возможности прерваться: зависший запрос
   висел бесконечно и всё это время держал imgBusy. Теперь у него тот же выключатель,
   что и у текста, и собственный предел ожидания. */
// как cancelledByUser у текста: отмена рукой — это ответ, а не сбой, и повторять её нельзя
export function imgFetch(url, opts) {
    const ctrl = new AbortController();
    rt.imgAbort = ctrl;
    rt.imgCancelled = false;
    const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) { } }, Number(settings.timeoutSec || 120) * 1000);
    return fetch(url, Object.assign({}, opts, { signal: ctrl.signal }))
        .finally(() => { clearTimeout(timer); if (rt.imgAbort === ctrl) rt.imgAbort = null; });
}

/* ============================================================
   COMFYUI — свой, без Линзы

   Линза рисует сцены с НАСТОЯЩИМИ персонажами, поэтому ей нужны референс со спрайта,
   двое в кадре, лора на каждого. Нора рисует портрет выдуманного спутника по тексту:
   один человек, никакого лица, которое надо повторить. Поэтому здесь не готовые
   воркфлоу-JSON, а граф, собранный кодом из того, что выбрано.

   Главное, что это даёт: нет лоры — нет и узла LoraLoader. Вся история «в воркфлоу
   стоит %lora%, а лора не выбрана», на которой спотыкалась Линза, тут невозможна
   по построению. Свой воркфлоу можно вставить поверх — для него вырезание лоры
   сделано отдельно и честно.

   Адрес: свой, а если пусто — подсмотренный у Линзы. Это не зависимость: нет Линзы,
   extension_settings.character_lens просто undefined, и всё.
   ============================================================ */

export function comfyCfg() {
    const c = imgCfg();
    if (!c.comfy || typeof c.comfy !== 'object') c.comfy = { ...COMFY_DEF };
    for (const k in COMFY_DEF) if (c.comfy[k] === undefined) c.comfy[k] = COMFY_DEF[k];
    return c.comfy;
}
export function comfyBorrowed() {
    try {
        const l = extension_settings.character_lens;
        const u = String(l?.img?.apiUrl || '').trim().replace(/\/+$/, '');
        if (!u) return '';
        if (l.img.mode === 'comfy' || /:8188(\/|$)/.test(u.toLowerCase()) || u.toLowerCase().includes('comfyui')) return u;
    } catch (e) { }
    return '';
}
export function comfyBaseUrl() {
    const own = String(imgUse().apiUrl || '').trim().replace(/\/+$/, '');
    return own || comfyBorrowed();
}
// размер из поля «768x1024»: кратно 8, в разумных пределах — иначе ComfyUI ругается
export function comfySize() {
    const m = /^(\d+)\s*[x×]\s*(\d+)$/.exec(String(imgCfg().size || '').trim());
    const fit = n => Math.max(256, Math.min(2048, Math.round(n / 8) * 8));
    return m ? { w: fit(+m[1]), h: fit(+m[2]) } : { w: 768, h: 1024 };
}
export function comfyErr(code, msg, extra) { const e = new Error(msg); e.code = code; Object.assign(e, extra || {}); return e; }

/* Граф по шагам. Узлы только из ядра ComfyUI — ничего доставлять не нужно. */
export function comfyBuildGraph(v) {
    const c = comfyCfg();
    const g = {};
    g['4'] = { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: v.ckpt } };
    let model = ['4', 0], clip = ['4', 1];
    if (c.lora) {
        const st = Number.isFinite(+c.loraStrength) ? Math.max(-2, Math.min(2, +c.loraStrength)) : 0.8;
        g['10'] = { class_type: 'LoraLoader', inputs: { lora_name: c.lora, strength_model: st, strength_clip: st, model, clip } };
        model = ['10', 0]; clip = ['10', 1];
    }
    g['6'] = { class_type: 'CLIPTextEncode', inputs: { text: v.prompt, clip } };
    g['7'] = { class_type: 'CLIPTextEncode', inputs: { text: v.negative, clip } };
    g['5'] = { class_type: 'EmptyLatentImage', inputs: { width: v.w, height: v.h, batch_size: 1 } };
    const steps = Math.max(1, Math.min(150, Math.round(+c.steps) || 26));
    const cfgv = Math.max(1, Math.min(30, +c.cfg || 6));
    const ks = (latent, denoise, nSteps) => ({
        class_type: 'KSampler',
        inputs: {
            seed: v.seed, steps: nSteps, cfg: cfgv, sampler_name: c.sampler || 'euler_ancestral',
            scheduler: c.scheduler || 'normal', denoise, model, positive: ['6', 0], negative: ['7', 0], latent_image: latent
        }
    });
    g['3'] = ks(['5', 0], 1, steps);
    let last = ['3', 0];
    /* Второй проход: увеличить картинку в латенте и пройтись ещё раз слабым шумом.
       Лицо и глаза при этом прорисовываются заметно лучше — это ровно та беда, ради
       которой в Линзе появлялся FaceDetailer. Только здесь без сторонних узлов. */
    if (c.hires) {
        g['11'] = { class_type: 'LatentUpscaleBy', inputs: { upscale_method: 'nearest-exact', scale_by: 1.5, samples: last } };
        g['12'] = ks(['11', 0], 0.45, Math.max(8, Math.round(steps * 0.6)));
        last = ['12', 0];
    }
    g['8'] = { class_type: 'VAEDecode', inputs: { samples: last, vae: ['4', 2] } };
    g['9'] = { class_type: 'SaveImage', inputs: { filename_prefix: 'rpg_dungeons', images: ['8', 0] } };
    return g;
}

/* Свой воркфлоу (формат API). Подстановка идёт по РАЗОБРАННОМУ графу, а не по тексту:
   кавычка или перевод строки в промпте не ломают JSON. Плейсхолдер, стоящий целиком
   в числовом поле, становится числом. */

export function comfyFillCustom(text, v) {
    let g;
    try { g = JSON.parse(text); } catch (e) { throw comfyErr('comfy-badjson', 'bad json'); }
    if (!g || typeof g !== 'object' || Array.isArray(g)) throw comfyErr('comfy-badjson', 'bad json');
    if (!JSON.stringify(g).includes('%prompt%')) throw comfyErr('comfy-noprompt', 'no %prompt%');
    const c = comfyCfg();
    const map = {
        '%prompt%': v.prompt, '%negative%': v.negative, '%seed%': v.seed, '%width%': v.w, '%height%': v.h,
        '%ckpt%': v.ckpt, '%lora%': c.lora, '%lora_strength%': +c.loraStrength || 0.8
    };
    // лора не выбрана, а в воркфлоу её узел — вырезаем и переподключаем соседей напрямую
    if (!c.lora) {
        for (const [id, n] of Object.entries(g)) {
            if (!n || n.class_type !== 'LoraLoader' || n.inputs?.lora_name !== '%lora%') continue;
            const src = [n.inputs.model, n.inputs.clip];
            for (const m of Object.values(g)) {
                for (const [k, val] of Object.entries(m?.inputs || {})) {
                    if (Array.isArray(val) && String(val[0]) === id) m.inputs[k] = src[val[1]] ?? val;
                }
            }
            delete g[id];
        }
    }
    const sub = (val) => {
        if (typeof val !== 'string') return val;
        if (COMFY_PH.includes(val)) return map[val];               // целиком — со своим типом
        let s = val;
        for (const p of COMFY_PH) if (s.includes(p)) s = s.split(p).join(String(map[p] ?? ''));
        return s;
    };
    for (const n of Object.values(g)) {
        if (!n || !n.inputs) continue;
        for (const k of Object.keys(n.inputs)) n.inputs[k] = sub(n.inputs[k]);
    }
    return g;
}

/* Списки моделей, лор и сэмплеров — у самого ComfyUI, по узлу за раз (это дешевле
   полного /object_info). Держим в памяти, кнопка «Проверить» перечитывает. */
export async function comfyInfo(force) {
    if (rt.comfyInfoCache && !force) return rt.comfyInfoCache;
    const base = comfyBaseUrl();
    if (!base) throw comfyErr('comfy-noaddr', 'no address');
    const pick = async (node, field) => {
        try {
            const r = await fetch(`${base}/object_info/${node}`);
            if (!r.ok) return [];
            const j = await r.json();
            const opt = j?.[node]?.input?.required?.[field];
            return Array.isArray(opt?.[0]) ? opt[0].map(String) : [];
        } catch (e) { if (e instanceof TypeError) throw comfyErr('comfy-net', 'unreachable', { base }); return []; }
    };
    const [ckpts, loras, samplers, schedulers] = await Promise.all([
        pick('CheckpointLoaderSimple', 'ckpt_name'), pick('LoraLoader', 'lora_name'),
        pick('KSampler', 'sampler_name'), pick('KSampler', 'scheduler')
    ]);
    rt.comfyInfoCache = { ckpts, loras, samplers, schedulers, base, at: Date.now() };
    return rt.comfyInfoCache;
}
// PNG в dataURL без FileReader — так одинаково работает и в браузере, и в тестах
export async function blobToDataUrl(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return `data:${blob.type || 'image/png'};base64,${btoa(bin)}`;
}

export async function callComfy(prompt) {
    const base = comfyBaseUrl();
    if (!base) throw comfyErr('comfy-noaddr', 'no address');
    const c = comfyCfg();
    const { w, h } = comfySize();
    const seed = Math.floor(Math.random() * 2 ** 32);
    /* Одна отмена на всю работу: и на отправку, и на ожидание, и на скачивание.
       «Остановить» дёргает imgAbort — как у облачного пути. */
    const ctrl = new AbortController();
    rt.imgAbort = ctrl; rt.imgCancelled = false;
    const sig = ctrl.signal;
    let promptId = null;
    const giveUp = async () => {
        // снимаем свою задачу и с очереди, и с исполнения — иначе ComfyUI дорисует её впустую
        try { if (promptId) await fetch(`${base}/queue`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delete: [promptId] }) }); } catch (e) { }
        try { await fetch(`${base}/interrupt`, { method: 'POST' }); } catch (e) { }
    };
    try {
        let ckpt = c.ckpt;
        if (!c.workflow.trim() && !ckpt) {
            const info = await comfyInfo();
            ckpt = info.ckpts[0] || '';
            if (!ckpt) throw comfyErr('comfy-nockpt', 'no checkpoints');
        }
        const v = { prompt, negative: c.negative || '', seed, w, h, ckpt };
        const graph = c.workflow.trim() ? comfyFillCustom(c.workflow, v) : comfyBuildGraph(v);

        let r;
        try {
            r = await fetch(`${base}/prompt`, {
                method: 'POST', signal: sig, headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt: graph, client_id: 'rpg_dungeons' })
            });
        } catch (e) {
            if (e.name === 'AbortError') throw e;
            throw comfyErr('comfy-net', 'unreachable', { base });
        }
        if (!r.ok) {
            // ComfyUI говорит, какой узел и чем недоволен — это и надо показать
            let j = null; try { j = await r.json(); } catch (e) { }
            const ne = j?.node_errors && Object.values(j.node_errors)[0];
            const first = ne?.errors?.[0];
            const msg = first ? `${ne.class_type || ''}: ${first.message}${first.details ? ' — ' + first.details : ''}` : (j?.error?.message || `HTTP ${r.status}`);
            throw comfyErr('comfy-node', msg.slice(0, 220), { status: r.status });
        }
        promptId = (await r.json())?.prompt_id;
        if (!promptId) throw comfyErr('comfy-node', 'no prompt_id', { status: 500 });

        /* Ждём. Локальной генерации нужно больше, чем облачной: первая загрузка
           чекпойнта сама по себе занимает полминуты. Нижняя граница 5 минут, и при этом
           задача видна в очереди ComfyUI, а «Остановить» работает в любой момент. */
        const limit = Math.max(Number(settings.timeoutSec || 120), 300) * 1000;
        const t0 = Date.now();
        let entry = null;
        while (Date.now() - t0 < limit) {
            await new Promise((res, rej) => {
                const t = setTimeout(res, 1000);
                sig.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true });
            });
            let hr;
            try { hr = await fetch(`${base}/history/${encodeURIComponent(promptId)}`, { signal: sig }); }
            catch (e) { if (e.name === 'AbortError') throw e; continue; }   // мигнула сеть — спросим ещё раз
            if (!hr.ok) continue;
            const hj = await hr.json();
            entry = hj?.[promptId];
            if (!entry) continue;
            const st = entry.status;
            if (st?.status_str === 'error') {
                const m = (st.messages || []).find(x => x?.[0] === 'execution_error')?.[1];
                throw comfyErr('comfy-exec', `${m?.node_type || ''}: ${m?.exception_message || 'execution error'}`.trim().slice(0, 220), { status: 400 });
            }
            if (st?.completed || Object.keys(entry.outputs || {}).length) break;
        }
        if (!entry || !Object.keys(entry.outputs || {}).length) {
            await giveUp();
            throw comfyErr('comfy-timeout', 'timeout', { secs: Math.round(limit / 1000), status: 400 });
        }
        const outs = entry.outputs;
        const img = (outs['9']?.images || []).concat(...Object.values(outs).map(o => o?.images || []))[0];
        if (!img) throw comfyErr('comfy-exec', T('в ответе нет картинки'), { status: 400 });
        const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder || '', type: img.type || 'output' });
        const vr = await fetch(`${base}/view?${q}`, { signal: sig });
        if (!vr.ok) throw comfyErr('comfy-exec', `view HTTP ${vr.status}`, { status: vr.status });
        return await blobToDataUrl(await vr.blob());
    } catch (e) {
        if (e.name === 'AbortError') await giveUp();
        throw e;
    } finally {
        if (rt.imgAbort === ctrl) rt.imgAbort = null;
    }
}

export async function callImageAI(prompt) {
    if (detectImageMode() === 'comfy') return callComfy(prompt);
    const cfg = imgUse();
    if (!cfg.apiUrl || !cfg.model) throw new Error('no-img-cfg');
    const base = cfg.apiUrl.replace(/\/$/, '');
    const mode = detectImageMode();
    if (mode === 'openrouter') {
        const body = { model: cfg.model, prompt, n: 1 };
        const ar = aspectFromSize(cfg.size);
        if (ar) body.aspect_ratio = ar;
        const resp = await imgFetch(base + '/images', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${(cfg.apiKey || '').trim()}`, 'Content-Type': 'application/json',
                'HTTP-Referer': (typeof location !== 'undefined' ? location.origin : 'https://sillytavern.app'),
                'X-Title': 'SillyTavern RPG Dungeons'
            },
            body: JSON.stringify(body)
        });
        if (!resp.ok) {
            let d = ''; try { d = (await resp.json())?.error?.message || ''; } catch (e) { }
            const err = new Error(`Image API ${resp.status} ${d}`.trim());
            err.status = resp.status;                 // нужен, чтобы отличить «провайдер икнул» от «запрос неверный»
            throw err;
        }
        const data = await resp.json();
        const item = data?.data?.[0] || {};
        if (item.b64_json) return `data:${item.media_type || 'image/png'};base64,${item.b64_json}`;
        if (item.url) return item.url;
        throw new Error(T('пустой ответ'));
    }
    const doPost = withSize => imgFetch(base + '/images/generations', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${(cfg.apiKey || '').trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(withSize && cfg.size ? { model: cfg.model, prompt, n: 1, size: cfg.size } : { model: cfg.model, prompt, n: 1 })
    });
    let resp = await doPost(true);
    if (!resp.ok && (resp.status === 400 || resp.status === 422)) {
        let txt = ''; try { txt = JSON.stringify(await resp.clone().json()); } catch (e) { }
        if (/size|dimension|resolution/i.test(txt)) resp = await doPost(false);   // часть прокси не любит нестандартный размер
    }
    if (!resp.ok) {
        let d = '';
        try { const j = await resp.json(); d = j?.error?.message || j?.message || JSON.stringify(j).slice(0, 160); }
        catch (e) { try { d = (await resp.text()).slice(0, 160); } catch (_) { } }
        const err = new Error(`Image API ${resp.status} ${d}`.trim());
        err.status = resp.status;
        throw err;
    }
    const data = await resp.json();
    const item = (Array.isArray(data?.data) && data.data[0]) || (Array.isArray(data?.images) && data.images[0]) ||
        (Array.isArray(data?.output) && data.output[0]) || {};
    const b64 = item.b64_json || item.b64 || (typeof item === 'string' && item.startsWith('data:') ? item : null);
    const url = item.url || (item.image_url && (item.image_url.url || item.image_url)) || data.url ||
        (typeof item === 'string' && /^https?:\/\//.test(item) ? item : null);
    if (b64) return String(b64).startsWith('data:') ? b64 : 'data:image/png;base64,' + b64;
    if (url) return url;
    throw new Error(T('в ответе нет картинки'));
}
export function fillTpl(tpl, map) { return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => map[k] !== undefined ? map[k] : m); }

/* BUG FIX (4.6.1). Текстовые запросы получили повторы с паузами ещё в 4.3, а запросы
   на картинку — нет: одна-единственная попытка, и провайдерская «500 An unexpected
   provider error» роняла портрет насмерть. Жать «перерисовать» было почти бесполезно —
   каждое нажатие делало ровно один новый запрос в тот же неудачный момент, без паузы,
   на которой у провайдера обычно всё и проходит. Отсюда «кликаю, и никак».

   Теперь тот же isTransient и те же паузы, что у текста. Не повторяем то, что от
   повтора не исправится: отмену, неверный ключ, неверный запрос, несуществующую
   модель — на них повтор только жжёт деньги и время. */
export async function drawWithRetry(prompt, onRetry) {
    const tries = Math.max(1, (Number.isFinite(Number(settings.retries)) ? Number(settings.retries) : 2) + 1);
    let lastErr = null;
    for (let attempt = 0; attempt < tries; attempt++) {
        try {
            return await callImageAI(prompt);
        } catch (e) {
            lastErr = e;
            if (rt.imgCancelled) { const c = new Error('cancelled'); c.name = 'AbortError'; throw c; }
            const permanent = e.name === 'AbortError' || e.message === 'no-img-cfg'
                || String(e.code || '').startsWith('comfy-')       // ComfyUI отвечает по существу — повтор не поможет
                || (e.status !== undefined && !isTransient(e.status));
            if (permanent || attempt === tries - 1) break;
            tokenUse.retried++;
            const wait = [1500, 4000, 10000][Math.min(attempt, 2)];
            if (typeof onRetry === 'function') onRetry(attempt + 1, tries - 1, wait);
            console.warn(`[Dungeons] картинка: попытка ${attempt + 1}/${tries} не удалась (${e.message}) — повтор через ${wait}ms`);
            await sleep(wait);
        }
    }
    throw lastErr || new Error('failed');
}
/* Человеческий текст вместо голого исключения: по нему должно быть понятно,
   что делать дальше, а не только что всё плохо. */
export function drawErrText(e) {
    if (!e) return T('ИИ не ответил.');
    switch (e.code) {
        case 'comfy-noaddr': return T('Впиши адрес ComfyUI в «URL API картинок», например http://127.0.0.1:8188');
        case 'comfy-net': return `${T('Не достучалась до ComfyUI по адресу')} ${e.base || ''}. ${T('Он запущен? Нужен флаг --enable-cors-header, иначе браузер его не пустит.')}`;
        case 'comfy-nockpt': return T('В ComfyUI не нашлось ни одной модели — положи чекпойнт в models/checkpoints.');
        case 'comfy-node': return `${T('ComfyUI отказался:')} ${e.message}`;
        case 'comfy-exec': return `${T('ComfyUI упал во время рисования:')} ${e.message}`;
        case 'comfy-timeout': return `${T('ComfyUI не закончил за')} ${e.secs} ${T('с. Задачу сняла с очереди.')}`;
        case 'comfy-badjson': return T('Свой воркфлоу — не JSON. В ComfyUI нужно «Save (API Format)».');
        case 'comfy-noprompt': return T('В своём воркфлоу нет %prompt% — каждая картинка вышла бы одинаковой.');
    }
    if (e.message === 'no-img-cfg') return T('Заполни URL и модель в настройках портретов.');
    if (e.name === 'AbortError') return `${T('Не дождались картинки за')} ${Number(settings.timeoutSec || 120)} ${T('с. Картинки рисуются дольше текста — подними «Ожидание ответа» в настройках.')}`;
    const st = e.status;
    if (st === 401 || st === 403) return T('Ключ не подошёл — проверь API-ключ для портретов.');
    if (st === 404) return T('Провайдер не знает такой модели — проверь название модели.');
    if (st === 429) return T('Провайдер ограничил частоту запросов. Подожди минуту и повтори.');
    if (st >= 500) return `${T('Провайдер отвечает ошибкой')} ${st}. ${T('Повторяли несколько раз — не помогло. Это на его стороне, попробуй позже или смени модель.')}`;
    return T('Не вышло нарисовать: ') + (e.message || '');
}
export async function genHeroArt(id, quiet) {
    const p = profile(), h = heroById(p, id), cfg = imgCfg();
    if (!p || !h) return;
    if (!cfg.enabled) { if (!quiet) toast('info', T('Включи портреты в настройках расширения.')); return; }
    /* Раньше тут был молчаливый return: если рисование уже шло (или флаг «занят»
       где-то залип), нажатие не делало ВООБЩЕ ничего — ни тоста, ни движения.
       Со стороны это выглядит как сломанная кнопка. Теперь говорим, что происходит. */
    if (h.imgBusy) {
        if (!quiet) toast('info', `${esc(h.name)}: ${T('портрет уже рисуется. Если это зависло — нажми «Остановить» на чёрной полоске.')}`);
        return;
    }
    h.imgBusy = true; delete h.imgErr; hooks.render();
    try {
        const prompt = fillTpl(cfg.heroTpl, {
            NAME: h.name, LOOK: canonLine(h, 'en') || h.look || 'mysterious figure', ROLE: h.role || '',
            SUIT: I18N.en[h.suit] || h.suit || '', STYLE: cfg.style, SIZE: cfg.size
        });
        h.img = await drawWithRetry(prompt, quiet ? null : (n, of) => toast('info', `${esc(h.name)}: ${T('провайдер икнул — повтор')} ${n}/${of}…`));
        h.stale = false;
        h.imgBusy = false;
        delete h.imgErr;
        saveSettings(true);
        if (!quiet) toast('success', T('Портрет готов.'));
    } catch (e) {
        h.imgBusy = false;
        if (e && e.name === 'AbortError' && rt.imgCancelled) { hooks.render(); return; }
        // запоминаем отказ на самом герое: иначе в Досье просто пустая рамка и гадание
        h.imgErr = String(drawErrText(e)).slice(0, 160);
        console.error('[Dungeons] портрет', e);
        if (!quiet) toast('warning', `${esc(h.name)}: ${drawErrText(e)}`);
    }
    hooks.render();
}
export async function genArtArt(id, quiet) {
    const p = profile(), a = artById(p, id), cfg = imgCfg();
    if (!p || !a) return;
    if (!cfg.enabled) { if (!quiet) toast('info', T('Включи портреты в настройках расширения.')); return; }
    if (a.imgBusy) {
        if (!quiet) toast('info', `${esc(a.name)}: ${T('картинка уже рисуется. Если это зависло — нажми «Остановить» на чёрной полоске.')}`);
        return;
    }
    a.imgBusy = true; delete a.imgErr; hooks.render();
    try {
        a.img = await drawWithRetry(fillTpl(cfg.artTpl, { NAME: a.name, DESC: a.desc || '', STYLE: cfg.style, SIZE: cfg.size }),
            quiet ? null : (n, of) => toast('info', `${esc(a.name)}: ${T('провайдер икнул — повтор')} ${n}/${of}…`));
        a.imgBusy = false; delete a.imgErr; saveSettings(true); if (!quiet) toast('success', T('Карточка реликвии готова.'));
    } catch (e) {
        a.imgBusy = false;
        if (e && e.name === 'AbortError' && rt.imgCancelled) { hooks.render(); return; }
        a.imgErr = String(drawErrText(e)).slice(0, 160);
        console.error('[Dungeons] реликвия', e);
        if (!quiet) toast('warning', `${esc(a.name)}: ${drawErrText(e)}`);
    }
    hooks.render();
}
export async function afterForge() {
    const p0 = profile();
    if (!p0) return;
    if (settings.autoArtHeroes !== false || settings.autoArtRelics !== false) await autoDrawAll();
    if (settings.autoCards) {
        for (const h of p0.heroes) { if (profile() !== p0) break; if (!h.cardFull) await genFullCard(h.id); }
    }
    if (settings.autoLore) {
        for (const h of p0.heroes) { if (profile() !== p0) break; await addToLorebook(h.id); }
    }
}
export async function autoDrawAll() {
    const cfg = imgCfg();
    if (!cfg.enabled || !imgReady()) return;   // выключено или не настроено — молча пропускаем
    if (rt.drawQueue) return;
    const p = profile();
    if (!p) return;
    const myKey = profileKey();
    const jobs = [
        ...(settings.autoArtHeroes !== false ? p.heroes.filter(h => !h.img).map(h => ({ kind: 'h', id: h.id })) : []),
        ...(settings.autoArtRelics !== false ? p.artifacts.filter(a => !a.img).map(a => ({ kind: 'a', id: a.id })) : [])
    ];
    if (!jobs.length) return;
    rt.drawQueue = { done: 0, total: jobs.length };
    rt.drawCancel = false;
    hooks.render();
    let stopped = false, failed = 0;
    for (const j of jobs) {
        if (profileKey() !== myKey) break;                   // сменили чат — бросаем очередь
        if (rt.drawCancel) { stopped = true; break; }           // нажали «Остановить»
        try { await (j.kind === 'h' ? genHeroArt(j.id, true) : genArtArt(j.id, true)); }
        catch (e) { console.warn('[Dungeons] рисование', e); }
        /* BUG FIX (4.6.1): очередь считала КАЖДУЮ задачу удачной и рапортовала
           «Нарисовано: 6», даже когда половина отвалилась по ошибке провайдера.
           Рисуют тихо (quiet), так что об отказах не узнать было вообще никак —
           просто оставались пустые рамки. Теперь считаем по факту. */
        const o = j.kind === 'h' ? heroById(profile(), j.id) : artById(profile(), j.id);
        if (o && !o.img) failed++;
        rt.drawQueue.done++;
        hooks.render();
    }
    const n = Math.max(0, rt.drawQueue.done - failed);
    rt.drawQueue = null;
    rt.drawCancel = false;
    hooks.render();
    if (stopped) toast('info', `${T('Рисование остановлено. Готово:')} ${n}.`);
    else if (failed) toast('warning', `${T('Нарисовано:')} ${n}. ${T('Не получилось:')} ${failed} — ${T('причина написана в досье у каждого; повтори их по одному.')}`);
    else if (n) toast('success', `${T('Нарисовано:')} ${n}.`);
}
export function pickImageFile(onDone) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = () => {
        const f = inp.files && inp.files[0];
        if (!f) return;
        if (f.size > 3.5 * 1024 * 1024) { toast('warning', T('Картинка тяжелее 3.5 МБ — возьми поменьше.')); return; }
        const r = new FileReader();
        r.onload = () => { onDone(String(r.result)); };
        r.readAsDataURL(f);
    };
    inp.click();
}
// портрет там, где раньше была безликая иконка
export function portrait(obj, cls) {
    if (obj && obj.img) return `<img class="rdg-pimg ${cls || ''}" src="${esc(obj.img)}" alt="">`;
    return '';
}
