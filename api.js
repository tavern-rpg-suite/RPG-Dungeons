import { extension_settings } from '../../../extensions.js';
import { MODULE_NAME, KEY_SOURCES } from './constants.js';
import { settings, ui, tokenUse, rt, hooks, T, numLocale, profile, saveSettings } from './state.js';

/* ---------- api (borrows the suite's key so nothing is typed twice) ---------- */
/* Brought in line with the rest of the suite: the same ten sources in the same order,
   the same treatment of local backends, and the same rule that a URL you typed always
   wins even when the key is borrowed. Previously only three extensions were consulted
   and a local endpoint was not recognised at all, so pointing this at LM Studio meant
   filling in a key that does not exist. */

export function isLocalEndpoint(url) {
    const u = String(url || '').toLowerCase();
    if (!u) return false;
    return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal)([:/]|$)/.test(u)
        || /:(5001|5000|8080|8000|1234|11434|5002)(\/|$)/.test(u)
        || /192\.168\.|10\.\d+\.|172\.(1[6-9]|2\d|3[01])\./.test(u);
}

export function normalizeBase(url) {
    let u = String(url || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/(chat\/)?completions$/.test(u)) u = u.replace(/\/(chat\/)?completions$/, '');
    if (!/\/v\d+$/.test(u)) u += '/v1';
    return u;
}

export function borrowedRaw() {
    for (const src of KEY_SOURCES) {
        if (src === MODULE_NAME) continue;          // never borrow from ourselves
        const x = extension_settings[src];
        if (x && x.apiKey && x.model) return { url: x.baseUrl, key: x.apiKey, model: x.model, from: src };
    }
    return null;
}

export function apiConf() {
    const own = String(settings.baseUrl || '').trim();
    const local = isLocalEndpoint(own);

    // A local backend needs no key: a placeholder keeps the header well-formed.
    if (local) return { url: own, key: settings.apiKey || 'local', model: settings.model || '', from: null };

    if (settings.apiKey && settings.model) {
        return { url: own, key: settings.apiKey, model: settings.model, from: null };
    }
    const b = borrowedRaw();
    if (!b) return { url: own, key: settings.apiKey || '', model: settings.model || '', from: null };

    // A URL typed here wins even when the key comes from elsewhere.
    return { url: own || b.url, key: settings.apiKey || b.key, model: settings.model || b.model, from: b.from };
}

/* The stop button. currentAbort existed before but nothing ever called it, so a call
   that hung held the UI until its own 120s timeout expired. */
export function cancelAI() {
    let hit = false;
    if (rt.currentAbort) { rt.cancelledByUser = true; try { rt.currentAbort.abort(); } catch (e) { } hit = true; }
    if (rt.imgAbort) { rt.imgCancelled = true; try { rt.imgAbort.abort(); } catch (e) { } hit = true; }
    return hit;
}

/* Аварийный выход. Если флаг занятости всё-таки где-то застрял — а именно это и
   запирало расширение намертво, — одна кнопка возвращает его в рабочее состояние,
   не трогая ни добычу, ни спутников. */
export function clearAllBusy() {
    ui.busy = false;
    rt.drawQueue = null;
    rt.drawCancel = false;
    const p = profile();
    if (p) for (const o of [...(p.heroes || []), ...(p.artifacts || [])]) { delete o.imgBusy; delete o.imgErr; }
    rt.heroForgeState = rt.heroForgeState === 'busy' ? '' : rt.heroForgeState;
    hooks.render();
}
export function isCancel(e) {
    return !!e && (e.message === 'cancelled' || e.name === 'AbortError');
}

/* What a run of generation has cost. Kept per session rather than persisted: the
   point is to answer "what did that just spend", not to keep accounts. */
export function noteUsage(u) {
    tokenUse.calls++;
    if (u) {
        tokenUse.prompt += Number(u.prompt_tokens) || 0;
        tokenUse.completion += Number(u.completion_tokens) || 0;
    }
    try { paintUsage(); } catch (e) { }
}
export function usageTotal() { return tokenUse.prompt + tokenUse.completion; }

/* Расход показывается цифрами, которые вернул сам провайдер. Если он их не шлёт,
   честнее сказать об этом, чем печатать выдуманную оценку. */
export function paintUsage() {
    const el = document.getElementById('rdg-usage');
    if (!el) return;
    // BUG FIX (аудит 2026-10): локаль была зашита русской, и в английском интерфейсе
    // счётчик расхода печатался с русской группировкой разрядов
    const n = (x) => Number(x || 0).toLocaleString(numLocale());
    const total = usageTotal();
    el.textContent = !tokenUse.calls
        ? '—'
        : `${T('Потрачено за сессию')}: ${total ? '~' + n(total) + ' ' + T('токенов') : '—'} · `
        + `${n(tokenUse.calls)} ${T('запросов')} · ${n(tokenUse.retried)} ${T('повторов')} · ${n(tokenUse.failed)} ${T('неудач')}`;
}

/* Retried: the provider is having a moment (rate limit, gateway, dropped socket).
   Not retried: the request itself is wrong, and repeating it only spends money. */
export function isTransient(status) {
    return status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function callAI(system, user, maxTokens = 2200, opts = {}) {
    const cfg = apiConf();
    if (!cfg.key) throw new Error('no-key');
    // normalizeBase adds the missing /v1 and strips a trailing /chat/completions, so
    // "http://localhost:1234" typed by hand works the same way it does everywhere else
    // in the suite.
    const url = (normalizeBase(cfg.url) || 'https://openrouter.ai/api/v1') + '/chat/completions';
    // вторая страховка к лечению при загрузке: сюда NaN не должен доходить вообще,
    // но если дойдёт — лучше один запрос, чем ни одного (см. loadSettings, класс 2.4)
    const retr = Number(settings.retries);
    const tries = Math.max(1, (Number.isFinite(retr) ? retr : 2) + 1);
    let lastErr = null;

    for (let attempt = 0; attempt < tries; attempt++) {
        const ctrl = new AbortController();
        rt.currentAbort = ctrl;
        rt.cancelledByUser = false;
        /* A local model (KoboldCpp, LM Studio, Ollama) writes slower than a hosted one, and
           KoboldCpp turns response_format into a grammar that can cut the answer off after a few
           tokens — the description never came. Local endpoints get no such flag (parseJSON finds
           the object in whatever comes back) and at least five minutes. */
        const local = isLocalEndpoint(url);
        const secs = Math.max(Number(settings.timeoutSec || 120), local ? 300 : 0);
        const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) { } }, secs * 1000);
        try {
            const res = await fetch(url, {
                method: 'POST', signal: ctrl.signal,
                headers: { 'Authorization': `Bearer ${String(cfg.key).trim()}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: cfg.model, temperature: settings.temperature,
                    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
                    max_tokens: maxTokens, max_completion_tokens: maxTokens,
                    ...(local ? {} : { response_format: { type: 'json_object' } })
                })
            });
            if (!res.ok) {
                const err = new Error('HTTP ' + res.status);
                err.status = res.status;
                throw err;
            }
            const data = await res.json();
            noteUsage(data.usage);
            return parseJSON(data.choices?.[0]?.message?.content || '');
        } catch (e) {
            lastErr = e;
            // the person pressed stop: that is an answer, not a failure to retry past
            if (rt.cancelledByUser) { const c = new Error('cancelled'); c.name = 'AbortError'; throw c; }
            const retryable = e.name === 'AbortError' ? false : (e.status === undefined || isTransient(e.status));
            if (!retryable || attempt === tries - 1) break;
            tokenUse.retried++;
            // 1.5s, 4s, 10s — long enough for a rate limit to clear, short enough to sit through
            const wait = [1500, 4000, 10000][Math.min(attempt, 2)];
            if (typeof opts.onRetry === 'function') opts.onRetry(attempt + 1, tries - 1, wait);
            console.warn(`[Dungeons] попытка ${attempt + 1}/${tries} не удалась (${e.message}) — повтор через ${wait}ms`);
            await sleep(wait);
        } finally { clearTimeout(timer); rt.currentAbort = null; }
    }
    tokenUse.failed++;
    throw lastErr || new Error('failed');
}
export function parseJSON(raw) {
    let s = String(raw || '').trim();
    s = s.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    try { return JSON.parse(s); } catch (e) { }
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { } }
    // BUG FIX (opt. audit): a truncated/malformed response silently became `null`
    // everywhere, and every caller's own retry/fallback fired with zero visibility
    // into what actually came back — "raise max_tokens" was a guess, not a diagnosis.
    console.warn('[Dungeons] не удалось распарсить ответ ИИ, сырой текст:', raw);
    return null;
}
