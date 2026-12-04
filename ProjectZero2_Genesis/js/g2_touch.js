'use strict';
/**
 * G2 TOUCH: the game on a phone or tablet.
 *   - A floating joystick on the left half (left/right to move, up to look up or aim, down to crouch/drop).
 *   - Action buttons on the right: attack, jump, dodge, heavy, skills 1-2-3 and the ultimate 4 (with cooldowns).
 *   - A small row on top: interact (E), party (C), weapon (Q), form (F), command Zero (N), terminal and pause.
 *   - While a cutscene runs, a SKIP button (hold) replaces the controls.
 *   - In portrait, a card asks you to turn the phone sideways. The first tap tries fullscreen and landscape.
 * Touches feed the same actions as the keyboard, so every system (skill buffer, hold-E, dialogue) works unchanged.
 * Turns itself on with the first touch, or on a coarse pointer; Settings.touch = 'on' | 'off' | 'auto' overrides.
 */
const Touch = {
    on: false, held: {}, pressed: {}, el: null, stick: null, btns: {},
    want() { const m = Settings.touch || 'auto'; if (m === 'on') return true; if (m === 'off') return false; return this.seen || (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches); },
    press(a) { if (!this.held[a]) this.pressed[a] = true; this.held[a] = true; Sound.resume && Sound.resume(); },
    release(a) { this.held[a] = false; },
    init() {
        if (HEADLESS || typeof document === 'undefined') return;
        const css = document.createElement('style'); css.textContent = this.CSS; document.head.appendChild(css);
        const vp = document.querySelector('meta[name=viewport]'); if (vp) vp.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
        const el = this.el = document.createElement('div'); el.id = 'touch'; el.innerHTML = this.HTML; document.body.appendChild(el);
        el.addEventListener('contextmenu', e => e.preventDefault());
        // buttons: one finger per button; sliding off releases
        el.querySelectorAll('[data-a]').forEach(b => {
            const a = b.dataset.a; this.btns[a] = b;
            const down = e => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId); b.classList.add('on'); this.tap(a); };
            const up = e => { e.preventDefault(); b.classList.remove('on'); this.untap(a); };
            b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
        });
        // the joystick appears where the left thumb lands
        const zone = el.querySelector('.tz-stick'), knob = el.querySelector('.tk'), base = el.querySelector('.tb');
        const S = this.stick = { id: null, x: 0, y: 0 };
        const R = () => 46 * this.k();
        const move = e => {
            const r = R(); let dx = e.clientX - S.x, dy = e.clientY - S.y; const d = Math.hypot(dx, dy);
            if (d > r) { // drag the base along so the thumb never runs off it
                S.x += dx * (1 - r / d); S.y += dy * (1 - r / d); dx = e.clientX - S.x; dy = e.clientY - S.y;
                base.style.left = S.x + 'px'; base.style.top = S.y + 'px';
            }
            knob.style.transform = `translate(${dx}px, ${dy}px)`;
            const nx = dx / r, ny = dy / r;
            this.set('left', nx < -.35); this.set('right', nx > .35); this.set('up', ny < -.6); this.set('down', ny > .6);
        };
        zone.addEventListener('pointerdown', e => {
            if (S.id !== null) return; e.preventDefault(); S.id = e.pointerId; zone.setPointerCapture && zone.setPointerCapture(e.pointerId);
            S.x = e.clientX; S.y = e.clientY; base.style.left = S.x + 'px'; base.style.top = S.y + 'px'; base.classList.add('on'); knob.style.transform = '';
            this.firstTap();
        });
        zone.addEventListener('pointermove', e => { if (e.pointerId === S.id) { e.preventDefault(); move(e); } });
        const end = e => { if (e.pointerId !== S.id) return; S.id = null; base.classList.remove('on'); knob.style.transform = ''; ['left', 'right', 'up', 'down'].forEach(a => this.set(a, false)); };
        zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);
        // the first touch anywhere turns the controls on
        window.addEventListener('touchstart', () => { if (!this.seen) { this.seen = true; this.firstTap(); } }, { passive: true, capture: true });
        // menus: bigger buttons for fingers, and no double-tap zoom
        document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
        this.update();
    },
    k() { return Math.max(.75, Math.min(1.25, Math.min(innerWidth, innerHeight) / 400)); },
    set(a, v) { if (v) this.press(a); else this.release(a); },
    tap(a) {
        this.firstTap();
        if (a === 'pause') { if (Game.state === 'play' && !G.dialog) Game.pause(); else if (Game.state === 'pause') Game.resume(); return; }
        if (a === 'fs') { this.fullscreen(); return; }
        if (a === 'term') { G2.term && G2.term.toggle(); return; }
        this.press(a);
    },
    untap(a) { if (a !== 'pause' && a !== 'term' && a !== 'fs') this.release(a); },
    firstTap() {
        if (this.tried) return; this.tried = true; this.seen = true;
        // fullscreen and landscape where the browser allows it (an embedded page often does not)
        try {
            const d = document.documentElement, rq = d.requestFullscreen || d.webkitRequestFullscreen;
            if (rq && !document.fullscreenElement && matchMedia('(pointer: coarse)').matches) {
                const p = rq.call(d); const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not allowed */ } };
                if (p && p.then) p.then(lock).catch(() => {}); else lock();
            }
        } catch (e) { /* not allowed here */ }
    },
    fullscreen() {
        const d = document.documentElement;
        if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
        const rq = d.requestFullscreen || d.webkitRequestFullscreen, no = () => this.hint();
        try { const p = rq ? rq.call(d) : null; if (!rq) no(); else if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* fine */ } }).catch(no); } catch (e) { no(); }
    },
    hint() {
        const h = this.el.querySelector('.tz-hint'); h.classList.add('show'); clearTimeout(this.hT); this.hT = setTimeout(() => h.classList.remove('show'), 6000);
    },
    // every frame: show the right controls and the cooldowns
    update() {
        requestAnimationFrame(() => this.update());
        const on = this.want(); if (on !== this.on) { this.on = on; document.body.classList.toggle('touch', on); if (!on) { this.held = {}; } }
        if (!on) return;
        const cine = (typeof Cine !== 'undefined' && Cine.active) || (typeof Stage !== 'undefined' && Stage.active);
        const play = Game.state === 'play' && !(G2.term && G2.term.open);
        const mode = (cine || Game.state === 'cine') && !(G2.term && G2.term.open) ? 'cine' : !play ? 'menu' : 'play';
        if (mode !== this.mode) { this.mode = mode; this.el.dataset.mode = mode; if (mode !== 'play') { this.held = {}; this.el.querySelectorAll('.on').forEach(b => b.classList.remove('on')); this.stick.id = null; } }
        if (mode !== 'play') return;
        const P = G.player; if (!P || ++this.tick % 4) return;
        const sk = P.def && P.def.skills || {};
        for (const [a, s] of [['skill1', 's1'], ['skill2', 's2'], ['skill3', 's3']]) {
            const b = this.btns[a], d = sk[s]; if (!b) continue;
            b.hidden = !d;
            if (!d) continue;
            const cd = P.cds ? P.cds[s] || 0 : 0, f = cd > 0 ? Math.min(1, cd / (d.cd || 1)) : 0;
            b.style.setProperty('--cd', (f * 360).toFixed(0) + 'deg'); b.classList.toggle('low', cd <= 0 && P.energy < d.cost);
        }
        const u = this.btns.ult; if (u) { const v = Math.min(100, P.ult || 0); u.style.setProperty('--cd', ((1 - v / 100) * 360).toFixed(0) + 'deg'); u.classList.toggle('ready', v >= 100); }
        const ch = (Save.data && Save.data.g2 && Save.data.g2.chapter) || 1;
        if (this.btns.party) this.btns.party.hidden = ch < 6 || (G.level && G.level.noSwap);
        if (this.btns.form) this.btns.form.hidden = !P.form;
        if (this.btns.nyx) this.btns.nyx.hidden = !G.ally;
    },
    tick: 0, mode: null, seen: false, tried: false,
    HTML: `<div class="tz-stick"><div class="tb"><div class="tk"></div></div></div>
        <div class="tz-top"><button data-a="interact">E</button><button data-a="party">C</button><button data-a="weapon">Q</button><button data-a="form">F</button><button data-a="nyx">N</button><button data-a="term" class="sm">&gt;_</button><button data-a="pause" class="sm">II</button></div>
        <div class="tz-act">
            <button data-a="attack" class="big">⚔</button><button data-a="jump" class="mid j">▲</button><button data-a="dodge" class="mid d">»</button><button data-a="heavy" class="mid h">✦</button>
            <button data-a="skill1" class="sk s1">1</button><button data-a="skill2" class="sk s2">2</button><button data-a="skill3" class="sk s3">3</button><button data-a="ult" class="sk s4">4</button>
        </div>
        <button data-a="fs" class="tz-fs">⛶</button><div class="tz-hint">Trang này không cho phép toàn màn hình. Hãy mở bằng Chrome/Safari, bấm ⋮ → <b>Thêm vào màn hình chính</b> để chơi toàn màn hình như app.</div>
        <button data-a="skip" class="tz-skip">SKIP ▸▸</button>
        <div class="tz-rot"><b>⟳</b><span>Xoay ngang điện thoại để chơi<br><small>Turn your phone sideways</small></span></div>`,
    CSS: `
#touch { display: none; position: fixed; inset: 0; z-index: 60; pointer-events: none; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; font-family: 'Courier New', monospace; --k: 1; }
body.touch #touch { display: block; }
body.touch, body.touch #stage, body.touch canvas { touch-action: none; }
#touch button { pointer-events: auto; touch-action: none; position: absolute; border-radius: 50%; border: 2px solid rgba(160,240,255,.45); background: rgba(10,20,40,.38); color: #dff; font: bold calc(18px * var(--k)) 'Courier New', monospace; display: flex; align-items: center; justify-content: center; padding: 0; -webkit-tap-highlight-color: transparent; backdrop-filter: blur(2px); }
#touch button.on { background: rgba(120,220,255,.45); border-color: #fff; transform: scale(.94); }
#touch button[hidden] { display: none; }
#touch[data-mode="menu"] .tz-stick, #touch[data-mode="menu"] .tz-act, #touch[data-mode="menu"] .tz-top, #touch[data-mode="menu"] .tz-skip,
#touch[data-mode="cine"] .tz-stick, #touch[data-mode="cine"] .tz-act, #touch[data-mode="cine"] .tz-top { display: none; }
#touch:not([data-mode="cine"]) .tz-skip { display: none; }
.tz-stick { position: absolute; left: 0; top: 18%; bottom: 0; width: 45%; pointer-events: auto; touch-action: none; }
.tb { position: fixed; left: calc(110px + env(safe-area-inset-left)); top: 72%; width: calc(104px * var(--k)); height: calc(104px * var(--k)); margin: calc(-52px * var(--k)) 0 0 calc(-52px * var(--k)); border-radius: 50%; border: 2px solid rgba(160,240,255,.3); background: radial-gradient(rgba(10,20,40,.15), rgba(10,20,40,.4)); opacity: .55; }
.tb.on { opacity: 1; }
.tk { position: absolute; left: 50%; top: 50%; width: calc(48px * var(--k)); height: calc(48px * var(--k)); margin: calc(-24px * var(--k)) 0 0 calc(-24px * var(--k)); border-radius: 50%; background: rgba(170,240,255,.5); border: 2px solid rgba(255,255,255,.7); }
.tz-act { position: absolute; right: calc(14px + env(safe-area-inset-right)); bottom: 12px; width: calc(250px * var(--k)); height: calc(230px * var(--k)); }
.tz-act .big { width: calc(78px * var(--k)); height: calc(78px * var(--k)); right: calc(10px * var(--k)); bottom: calc(14px * var(--k)); font-size: calc(30px * var(--k)); border-color: rgba(255,210,140,.6); }
.tz-act .mid { width: calc(56px * var(--k)); height: calc(56px * var(--k)); }
.tz-act .j { right: calc(98px * var(--k)); bottom: calc(4px * var(--k)); }
.tz-act .d { right: calc(160px * var(--k)); bottom: calc(10px * var(--k)); }
.tz-act .h { right: calc(28px * var(--k)); bottom: calc(100px * var(--k)); }
.tz-act .sk { width: calc(46px * var(--k)); height: calc(46px * var(--k)); background: conic-gradient(rgba(0,0,0,.6) var(--cd, 0deg), rgba(10,20,40,.38) 0); border-color: rgba(200,160,255,.55); }
.tz-act .sk.low { color: #889; }
.tz-act .s1 { right: calc(96px * var(--k)); bottom: calc(76px * var(--k)); }
.tz-act .s2 { right: calc(150px * var(--k)); bottom: calc(80px * var(--k)); }
.tz-act .s3 { right: calc(88px * var(--k)); bottom: calc(132px * var(--k)); }
.tz-act .s4 { right: calc(28px * var(--k)); bottom: calc(160px * var(--k)); border-color: rgba(255,200,80,.6); }
.tz-act .s4.ready { border-color: #ffd36a; box-shadow: 0 0 12px #ffb03a; color: #ffe9a0; }
.tz-top { position: absolute; top: calc(6px + env(safe-area-inset-top)); right: calc(10px + env(safe-area-inset-right)); display: flex; gap: 8px; }
#touch .tz-top button { position: relative; width: calc(38px * var(--k)); height: calc(38px * var(--k)); font-size: calc(15px * var(--k)); }
#touch .tz-top button.sm { border-radius: 8px; }
#touch .tz-skip { right: 14px; bottom: 14px; width: auto !important; padding: 0 16px !important; height: 40px; border-radius: 20px !important; font-size: 13px !important; letter-spacing: .1em; }
.tz-rot { display: none; position: fixed; inset: 0; background: #050208; color: #9ef; flex-direction: column; align-items: center; justify-content: center; gap: 18px; text-align: center; font-size: 18px; pointer-events: auto; z-index: 99; }
.tz-rot b { font-size: 64px; animation: tzrot 2s ease-in-out infinite; }
.tz-rot small { color: #678; font-size: 13px; }
#touch .tz-fs { left: calc(8px + env(safe-area-inset-left)); top: calc(8px + env(safe-area-inset-top)); width: 40px; height: 40px; border-radius: 10px; font-size: 20px; z-index: 2; }
#touch[data-mode="play"] .tz-fs { top: auto; bottom: 8px; }
.tz-hint { display: none; position: absolute; left: 50%; top: 14px; transform: translateX(-50%); max-width: 80%; padding: 10px 14px; background: rgba(5,2,8,.92); border: 1px solid #6ae; border-radius: 10px; color: #dff; font-size: 13px; text-align: center; }
.tz-hint.show { display: block; }
@keyframes tzrot { 0%, 30% { transform: rotate(0); } 60%, 100% { transform: rotate(90deg); } }
@media (orientation: portrait) { body.touch .tz-rot { display: flex; } }
body.touch #screens button { min-height: calc(30px * var(--ui) + 14px); }
`
};
(function () {
    // touches count as the same actions as the keys
    const down = Input.down.bind(Input), pressed = Input.pressed.bind(Input), end = Input.endTick.bind(Input);
    Input.down = function (a) { if (!this.simulated && Touch.held[a]) return true; return down(a); };
    Input.pressed = function (a) { if (!this.simulated && Touch.pressed[a]) return true; return pressed(a); };
    // keep a tap through hitstop and slow-motion frames, like the keyboard (g2_input)
    Input.endTick = function () { const keep = G._skipInput && Game.state === 'play'; const r = end(); if (!keep) Touch.pressed = {}; return r; };
    // the joystick size follows the screen
    const fit = () => { if (Touch.el) Touch.el.style.setProperty('--k', Touch.k().toFixed(2)); };
    if (typeof window !== 'undefined' && !HEADLESS) {
        window.addEventListener('resize', fit);
        const start = () => { Touch.init(); fit(); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    }
    // a "Touch controls" switch in the settings
    if (UI.screens && UI.screens.settings) {
        const st = UI.screens.settings;
        UI.screens.settings = function () {
            const h = st.apply(this, arguments), m = Settings.touch || 'auto', lab = { auto: tr('AUTO'), on: tr('ON'), off: tr('OFF') }[m];
            const row = `<button data-do="g2touch">${tr('TOUCH CONTROLS')}: ${lab}</button>`;
            const i = h.lastIndexOf('<nav'); return i >= 0 ? h.slice(0, i) + row + h.slice(i) : h + row;
        };
        const act = UI.act.bind(UI);
        UI.act = function (w, arg, el) {
            if (w === 'g2touch') { const o = ['auto', 'on', 'off']; Settings.touch = o[(o.indexOf(Settings.touch || 'auto') + 1) % 3]; Store.saveSettings(); return this.show('settings', this.args); }
            return act(w, arg, el);
        };
    }
})();
Object.assign(VI, { 'TOUCH CONTROLS': 'ĐIỀU KHIỂN CẢM ỨNG', 'AUTO': 'TỰ ĐỘNG', 'ON': 'BẬT', 'OFF': 'TẮT' });
