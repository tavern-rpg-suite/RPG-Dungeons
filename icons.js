import { settings } from './state.js';

export function I(p, w) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`; }
export const G = {
    nora: '<path d="M4 20V11a8 8 0 0 1 16 0v9M4 20h16M9 20v-4a3 3 0 0 1 6 0v4"/>',
    rabbit: '<path d="M9 13c-3 0-5-4-4-8 .4-1.6 2-1 2.4.6L9 9M15 13c3 0 5-4 4-8-.4-1.6-2-1-2.4.6L15 9"/><path d="M8 13a4 4 0 0 0 8 0c0-2-1.5-3-4-3s-4 1-4 3z"/><circle cx="10.5" cy="15" r=".6" fill="currentColor"/><circle cx="13.5" cy="15" r=".6" fill="currentColor"/>',
    gacha: '<path d="M7 4h7l4 4v12H7zM14 4v4h4"/><path d="M10.5 12.5l1 2.2 2.4.2-1.8 1.6.6 2.3-2.2-1.2-2.2 1.2.6-2.3-1.8-1.6 2.4-.2z"/>',
    sword: '<path d="M6 3l9 9-2 2-9-9zM14 12l6 6-1 3-3-1-6-6"/>',
    roster: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M13 20c0-2.2 1.4-4 3-4.4"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    arrow: '<path d="M5 12h13M13 6l6 6-6 6"/>', back: '<path d="M19 12H6M11 6l-6 6 6 6"/>',
    gem: '<path d="M12 3l7 6-7 12L5 9z"/><path d="M5 9h14M12 3l-3 6 3 12 3-12z"/>',
    coin: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M9.5 10h5M9.5 14h5"/>',
    scroll: '<path d="M6 4h9a3 3 0 0 1 3 3v13H8a2 2 0 0 1-2-2z"/><path d="M9 9h6M9 13h6"/>',
    door: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><circle cx="14.5" cy="12" r="1"/>',
    stairs: '<path d="M4 20h4v-4h4v-4h4V8h4"/>', water: '<path d="M4 14c2-3 4-3 6 0s4 3 6 0 4-3 4 0M4 18c2-3 4-3 6 0s4 3 6 0 4-3 4 0"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>', moon: '<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>',
    book: '<path d="M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M17 7h2v13H8"/>',
    mask: '<path d="M4 7c4-2 12-2 16 0 0 7-3 12-8 12S4 14 4 7z"/><circle cx="9" cy="11" r="1"/><circle cx="15" cy="11" r="1"/>',
    key: '<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9M17 17l2-2M14 14l2-2"/>',
    lamp: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10.5V16H8v-2.5A6 6 0 0 1 12 3z"/>',
    mirror: '<ellipse cx="12" cy="10" rx="6" ry="7"/><path d="M9 21h6M12 17v4"/>',
    crown: '<path d="M4 8l3 9h10l3-9-4.5 3L12 5l-3.5 6z"/>',
    blade: '<path d="M14 3l6 6-9 9H5v-6z"/><path d="M5 19l3-3"/>',
    thread: '<path d="M6 3c8 3 8 15 0 18M18 3c-8 3-8 15 0 18"/>',
    eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    qmark: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 3.4 2.5c-.6.3-.9.8-.9 1.5v.5"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
    ghost: '<path d="M6 20V11a6 6 0 0 1 12 0v9l-2-2-2 2-2-2-2 2-2-2z"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/>',
    board: '<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M6 9h7M6 12h5M8 21h8M12 17v4"/>',
    hole: '<ellipse cx="12" cy="12" rx="9" ry="6"/><ellipse cx="12" cy="12" rx="5" ry="3" opacity=".5"/>',
    stage: '<path d="M3 18h18M5 18V9l7-4 7 4v9M9 18v-5h6v5"/>',
    chair: '<path d="M6 3v8h12V3M6 11l-1 10M18 11l1 10M6 15h12"/>',
    door2: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 3v18M9 12h.01"/>',
    seal: '<path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    star: '<path d="M12 2l2.6 6.6 7 .5-5.4 4.5 1.8 6.8L12 17.2 6 20.9l1.8-6.8L2.4 9.1l7-.5z"/>',
    spin: '<path d="M4 12a8 8 0 0 1 13-6l2 2M20 12a8 8 0 0 1-13 6l-2-2M18 4v4h-4M6 20v-4h4"/>',
    quill: '<path d="M20 4c-8 1-13 6-15 14M4 20c2-6 6-9 12-10"/><path d="M14 6l4 4"/>',
    cardI: '<rect x="4" y="3" width="14" height="18" rx="2"/><path d="M8 8h6M8 12h6M8 16h3"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    check: '<path d="M5 12l4 4 10-10"/>',
    fist: '<path d="M7 11V7a2 2 0 0 1 4 0M11 11V5a2 2 0 0 1 4 0v6M15 11V7a2 2 0 0 1 4 0v6a6 6 0 0 1-6 6H10l-4-4-1.5-2a1.6 1.6 0 0 1 2.4-2L9 11"/>',
    bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7V3M8 21v-6h8v6"/>',
    skull: '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3 6v3h10v-3c1.5-1 3-3 3-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.5"/><circle cx="15" cy="11" r="1.5"/>',
    shield: '<path d="M12 2 4 6v6c0 4.5 3.2 8 8 10 4.8-2 8-5.5 8-10V6z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
};

/* ---------- decorative SVG (узорчики из game-hub) ---------- */
export const DECOR = {
    chain() { return '<svg viewBox="0 0 620 60" preserveAspectRatio="none" fill="none" stroke="currentColor"><path d="M4 8 Q310 62 616 8" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="1.5 6"/><path d="M4 8 Q310 62 616 8" stroke-width="1" opacity=".6"/></svg>'; },
    watch() {
        return `<svg viewBox="0 0 44 74">
            <line x1="22" y1="0" x2="22" y2="10" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="22" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="22" cy="46" r="18" fill="#f3ead2" stroke="currentColor" stroke-width="2"/>
            <circle cx="22" cy="46" r="14.5" fill="none" stroke="currentColor" stroke-width="1"/>
            <g stroke="currentColor" stroke-width="1.2">
                <line x1="22" y1="31" x2="22" y2="34"/><line x1="22" y1="58" x2="22" y2="61"/>
                <line x1="7" y1="46" x2="10" y2="46"/><line x1="34" y1="46" x2="37" y2="46"/></g>
            <line x1="22" y1="46" x2="22" y2="37" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            <line x1="22" y1="46" x2="29" y2="49" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    },
    card() { return '<svg viewBox="0 0 38 54" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2" y="2" width="34" height="50" rx="4" fill="#f3ead2" fill-opacity=".12"/><path d="M19 16l6 9-6 9-6-9z" fill="currentColor" fill-opacity=".5"/><path d="M7 8h3M28 46h3"/></svg>'; },
    vine() { return '<svg viewBox="0 0 130 130" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M126 126C90 122 70 104 60 78 52 58 60 40 44 30"/><path d="M60 78c-14 2-22-6-24-16M78 96c10-2 14-10 12-20"/><circle cx="40" cy="26" r="6" fill="currentColor" fill-opacity=".35"/><circle cx="40" cy="26" r="9"/><path d="M96 116c8-2 12-8 12-16"/><circle cx="108" cy="96" r="5" fill="currentColor" fill-opacity=".3"/></svg>'; },
    rose() { return '<svg viewBox="0 0 110 110" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M106 106C78 102 62 88 55 68 49 52 55 38 42 30"/><circle cx="38" cy="26" r="7" fill="currentColor" fill-opacity=".35"/><circle cx="38" cy="26" r="10"/><path d="M84 98c8-2 12-8 12-16"/><circle cx="96" cy="82" r="5" fill="currentColor" fill-opacity=".3"/></svg>'; },
    fili() { return '<svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6h16M6 6v16"/><path d="M6 6c14 0 22 8 22 22"/><circle cx="10" cy="10" r="2.2"/><path d="M18 6c8 2 12 8 14 16"/></svg>'; },
    rune() {
        let t = '';
        for (let i = 0; i < 12; i++) t += `<line x1="115" y1="10" x2="115" y2="22" transform="rotate(${i * 30} 115 115)"/>`;
        return `<svg viewBox="0 0 230 230" fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="115" cy="115" r="108"/><circle cx="115" cy="115" r="86"/>${t}<path d="M115 30 L175 150 L55 150 Z"/><path d="M115 200 L55 80 L175 80 Z" opacity=".6"/></svg>`;
    }
};
export function filiCorners() {
    return `<span class="rdg-fcc tl">${DECOR.fili()}</span><span class="rdg-fcc tr">${DECOR.fili()}</span><span class="rdg-fcc bl">${DECOR.fili()}</span><span class="rdg-fcc br">${DECOR.fili()}</span>`;
}
export function motes(n) {
    let h = '';
    for (let i = 0; i < n; i++) h += `<i style="left:${(Math.random() * 96).toFixed(1)}%;top:${(Math.random() * 92).toFixed(1)}%;animation-delay:${(Math.random() * 5).toFixed(2)}s;animation-duration:${(4.5 + Math.random() * 4).toFixed(2)}s"></i>`;
    return `<div class="rdg-sky">${h}</div>`;
}
export function viewDecor() {
    return `<div class="rdg-vdecor"><div class="rdg-vchain">${DECOR.chain()}</div>
        <div class="rdg-drose" style="right:-8px;bottom:-8px">${DECOR.rose()}</div>
        <div class="rdg-drose" style="left:-8px;bottom:-8px;transform:scaleX(-1)">${DECOR.rose()}</div></div>`;
}
export function shellDecor() {
    return `<div class="rdg-decor"><div class="rdg-dchain">${DECOR.chain()}</div>
        <div class="rdg-dwatch">${DECOR.watch()}</div>
        <div class="rdg-dcardf" style="top:16px;right:-16px;--r:16deg">${DECOR.card()}</div>
        <div class="rdg-dcardf" style="top:54px;right:-6px;--r:-9deg;animation-delay:1.2s">${DECOR.card()}</div>
        <div class="rdg-dcardf" style="top:98px;right:-20px;--r:22deg;animation-delay:2.4s">${DECOR.card()}</div>
        <div class="rdg-dcardf" style="bottom:20px;left:-18px;--r:-14deg;animation-delay:.6s">${DECOR.card()}</div>
        <div class="rdg-dcardf" style="bottom:64px;left:-6px;--r:8deg;animation-delay:1.8s">${DECOR.card()}</div>
        <div class="rdg-dvine" style="right:-14px;bottom:-14px">${DECOR.vine()}</div>
        <div class="rdg-dvine" style="left:-16px;bottom:-16px;transform:scaleX(-1)">${DECOR.vine()}</div></div>`;
}
export function starBurst(host) {
    try {
        for (let z = 0; z < 14; z++) {
            const s = document.createElement('div');
            s.style.cssText = 'position:absolute;left:50%;top:38%;color:#f4dd97;font-family:Cinzel,serif;font-weight:800;pointer-events:none;font-size:' + (8 + Math.random() * 13) + 'px';
            s.textContent = '✦';
            host.appendChild(s);
            const a = Math.random() * 6.28, r = 90 + Math.random() * 150;
            s.animate([
                { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
                { transform: `translate(calc(-50% + ${Math.cos(a) * r}px),calc(-50% + ${Math.sin(a) * r}px)) scale(1)`, opacity: 0 }
            ], { duration: 1000, easing: 'ease-out' });
            setTimeout(() => s.remove(), 1050);
        }
    } catch (e) { }
}

export const RABBIT_SOLID = `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><ellipse cx="9" cy="7" rx="2.15" ry="5.4" fill="currentColor" transform="rotate(-13 9 7)"/><ellipse cx="15" cy="7" rx="2.15" ry="5.4" fill="currentColor" transform="rotate(13 15 7)"/><ellipse cx="9" cy="7.2" rx="0.85" ry="3.5" fill="#5e1414" opacity=".55" transform="rotate(-13 9 7.2)"/><ellipse cx="15" cy="7.2" rx="0.85" ry="3.5" fill="#5e1414" opacity=".55" transform="rotate(13 15 7.2)"/><circle cx="12" cy="16" r="5.6" fill="currentColor"/><circle cx="9.9" cy="15.2" r="0.95" fill="#5e1414"/><circle cx="14.1" cy="15.2" r="0.95" fill="#5e1414"/><path d="M12 17.4c.62 0 1.05.32 1.05.72 0 .42-.47.72-1.05.72s-1.05-.3-1.05-.72c0-.4.43-.72 1.05-.72z" fill="#5e1414"/><path d="M12 18.85v.9M12 19.75c-.5.55-1.35.55-1.85.1M12 19.75c.5.55 1.35.55 1.85.1" stroke="#5e1414" stroke-width=".62" fill="none" stroke-linecap="round"/></svg>`;

export function sky(n) {
    let h = '';
    for (let i = 0; i < n; i++) h += `<i style="left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;animation-delay:${(Math.random() * 6).toFixed(2)}s"></i>`;
    return `<div class="rdg-sky">${h}</div>`;
}

/* ============================================================
   SOUND — synthesised with the Web Audio API, no audio files.
   Off by default (settings.sound); one checkbox turns it on.
   Every call is defensive — a browser that blocks or lacks Web
   Audio just stays silent, it never breaks the game around it.
   ============================================================ */
export const Sound = (() => {
    let ctx = null;
    function ac() {
        if (!settings.sound) return null;
        try {
            if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
            if (ctx.state === 'suspended') ctx.resume().catch(() => { });
            return ctx;
        } catch (e) { return null; }
    }
    // короткий отфильтрованный шум — читается как удар/шлепок, а не музыкальная нота
    function thump(dur, freq, peak, type) {
        const c = ac(); if (!c) return;
        try {
            const now = c.currentTime;
            const buf = c.createBuffer(1, Math.max(1, Math.round(c.sampleRate * dur)), c.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
            const src = c.createBufferSource(); src.buffer = buf;
            const filt = c.createBiquadFilter(); filt.type = type || 'bandpass'; filt.frequency.value = freq;
            const g = c.createGain(); g.gain.setValueAtTime(peak, now); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
            src.connect(filt); filt.connect(g); g.connect(c.destination);
            src.start(now); src.stop(now + dur);
        } catch (e) { }
    }
    function tone(freq, dur, type, peak, sweepTo) {
        const c = ac(); if (!c) return;
        try {
            const now = c.currentTime;
            const o = c.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, now);
            if (sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, now + dur);
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(peak, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            o.connect(g); g.connect(c.destination);
            o.start(now); o.stop(now + dur);
        } catch (e) { }
    }
    return {
        hit() { thump(.11, 950, .5, 'bandpass'); },
        skill() { thump(.16, 700, .55, 'bandpass'); tone(320, .16, 'triangle', .12); },
        crit() { thump(.15, 1500, .6, 'bandpass'); tone(1400, .13, 'triangle', .16, 2200); },
        guard() { thump(.18, 260, .45, 'lowpass'); },
        ult() { tone(220, .55, 'sawtooth', .1, 880); tone(440, .55, 'sine', .09, 1320); },
        reveal() { tone(700, .16, 'sine', .13, 900); },
        rare() { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone(f, .24, 'triangle', .13), i * 75)); },
        victory() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .28, 'triangle', .13), i * 90)); },
        defeat() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, .55, 'sine', .11, f * .85), i * 220)); }
    };
})();
