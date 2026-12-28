/*
 * Scenes of the sections below "How it works" and of the tariffs page.
 * One main movement per section:
 *   advantages: six small scenes come alive on scroll and under the cursor
 *   features:   pages of a folder turn
 *   security:   a glass shield is put together around the document
 *   pricing:    plans are dealt from one pile
 *   questions:  the ribbon draws a question mark, the seal is its dot
 *   final:      the ribbon signs, the seal strikes
 * Without GSAP or with reduced motion everything is shown finished.
 */
(() => {
    'use strict';

    const kit = window.DocSignKit, gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
    if (!kit) return;
    const $ = (selector, host = document) => host.querySelector(selector);
    const $$ = (selector, host = document) => [...host.querySelectorAll(selector)];
    const alive = Boolean(gsap && ScrollTrigger && !kit.reduced);
    const REST = { x: -.16, y: .2, z: 0, roll: 0 }; // the angle of the seal in the picture

    /* ------------------------------------------------------------------ */
    /*  Protective pattern                                                 */
    /* ------------------------------------------------------------------ */
    $$('[data-guilloche]').forEach((svg) => {
        [[64, 22, 18, 5], [86, 9, 36, 3]].forEach(([radius, swing, petals, copies]) => {
            for (let c = 0; c < copies; c++) {
                let d = '';
                for (let i = 0; i <= 420; i++) {
                    const a = i / 420 * Math.PI * 2, r = radius + swing * Math.sin(petals * a + c / copies * Math.PI * 2);
                    d += `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
                }
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', `${d}Z`);
                svg.append(path);
            }
        });
    });

    /* ------------------------------------------------------------------ */
    /*  Ribbons between the sections                                       */
    /* ------------------------------------------------------------------ */
    // points are fractions of the canvas: [wide screens, screens below 1024 px or below `narrow`]
    const FLOWS = {
        features: {
            steps: 17,
            band: [46, 24],
            points: [
                [[1.06, .02], [.9, .1], [.74, .13], [.665, .27], [.74, .42], [.87, .41], [.935, .29], [.86, .19], [.74, .27], [.7, .5], [.56, .72], [.28, .86], [-.06, .74]],
                [[1.14, .0], [.84, .04], [.62, .12], [.7, .22], [.92, .22], [.98, .12], [.8, .09], [.4, .17], [-.1, .13]],
            ],
        },
        pricing: { band: [44, 24], points: [[[-.05, .1], [.12, .3], [.3, .16], [.5, .34], [.7, .74], [.88, .62], [1.05, .82]], [[-.1, .06], [.3, .16], [.95, .3], [.5, .5], [.02, .66], [.6, .82], [1.1, .9]]] },
        faq: { band: [40, 23], pointed: true, points: [[[.15, .29], [.17, .18], [.36, .1], [.66, .12], [.82, .25], [.75, .4], [.56, .52], [.47, .64], [.465, .77]]], dot: [.455, .9] },
        final: {
            band: [40, 22],
            narrow: 768,
            steps: 14,
            points: [
                [[1.06, .16], [.93, .1], [.78, .15], [.68, .33], [.64, .55], [.7, .66], [.8, .5], [.86, .28], [.8, .2], [.74, .36], [.76, .6], [.84, .64], [.9, .5], [.96, .42], [.97, .56], [.9, .74], [.87, .8]],
                [[1.1, .02], [.8, .05], [.86, .12], [1.12, .2], [1.35, .5], [1.12, .79], [.62, .805], [.3, .845], [.46, .905], [.74, .87]],
            ],
        },
        tariffs: { steps: 17, band: [48, 25], points: [[[1.06, .05], [.88, .1], [.7, .2], [.68, .36], [.8, .44], [.92, .35], [.9, .23], [.78, .27], [.72, .45], [.64, .66], [.4, .8], [.18, .76], [-.06, .9]], [[1.1, .03], [.84, .06], [.92, .13], [1.12, .2], [1.3, .4], [1.05, .62], [.5, .66], [-.1, .72]]] },
    };
    const flows = {};
    Object.entries(FLOWS).forEach(([name, flow]) => {
        const box = $(`.flow--${name}`);
        if (!box) return;
        const measure = () => {
            const w = box.clientWidth, h = box.clientHeight, n = flow.points[1] && window.innerWidth < (flow.narrow || 1024) ? 1 : 0;
            return { w, h, band: window.innerWidth < 1024 ? flow.band[1] : flow.band[0] * Math.min(1.15, window.innerWidth / 1440), points: flow.points[n].map(([x, y]) => [x * w, y * h]) };
        };
        flows[name] = kit.ribbon({ canvas: $('.flow__ribbon', box), shade: $('.flow__shade', box), measure, pointed: flow.pointed, wave: .96, steps: flow.steps || 20, gap: 28 /* every second frame: calm cloth needs no more */, threads: name === 'faq' ? [] : [[1.7, .16, .1], [-1.8, .13, .6]] });
        flows[name].box = box;
    });
    const mark = $('.faq-mark'), dot = $('.faq-mark__dot');
    if (mark && dot) {
        const [x, y] = FLOWS.faq.dot;
        dot.style.left = `${x * 100}%`;
        dot.style.top = `${y * 100}%`;
    }

    if (!alive) return;

    /* ------------------------------------------------------------------ */
    /*  Tools                                                              */
    /* ------------------------------------------------------------------ */
    const wide = window.matchMedia('(min-width: 1024px)'), hover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    // runs once when the element's own place in the page (its moves do not count) rises to `share` of the screen
    const placeOf = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
    const once = (el, share, onEnter, edge = 0) => el && ScrollTrigger.create({ trigger: el, start: () => placeOf(el) + el.offsetHeight * edge - window.innerHeight * share, end: 'max', once: true, onEnter });
    const seen = (el, change, rootMargin = '0px') => new IntersectionObserver(([entry]) => change(entry.isIntersecting), { rootMargin }).observe(el);

    // endless little movements (scan lines and the like) run only while their section is on screen
    $$('.advantages, .features, .tariffs-how').forEach((section) => seen(section, (on) => section.classList.toggle('is-seen', on)));

    // headings: words rise from behind an edge
    function splitWords(host) {
        [...host.childNodes].forEach((node) => {
            if (node.nodeType === 1 && node.tagName !== 'BR') splitWords(node);
            if (node.nodeType !== 3) return;
            const parts = node.textContent.split(/([ \n]+)/).map((text) => {
                if (!text.trim()) return document.createTextNode(text);
                const outer = document.createElement('span'), inner = document.createElement('span');
                outer.className = 'rise';
                inner.textContent = text;
                outer.append(inner);
                return outer;
            });
            node.replaceWith(...parts);
        });
    }
    $$('[data-rise]').forEach((title) => {
        splitWords(title);
        const words = $$('.rise > span', title);
        gsap.set(words, { yPercent: 118, rotation: 5 });
        once(title, .88, () => gsap.to(words, { yPercent: 0, rotation: 0, duration: 1.15, stagger: .075, ease: 'expo.out', clearProps: 'all' }));
    });

    // cards lean towards the cursor, their scene moves a little on its own
    function lean(card, scene, power = 5) {
        if (!hover) return;
        const rx = gsap.quickTo(card, 'rotationX', { duration: .7, ease: 'power3.out' }), ry = gsap.quickTo(card, 'rotationY', { duration: .7, ease: 'power3.out' });
        const sx = scene && gsap.quickTo(scene, 'x', { duration: .9, ease: 'power3.out' }), sy = scene && gsap.quickTo(scene, 'y', { duration: .9, ease: 'power3.out' });
        const go = (x, y) => { rx(-y * power); ry(x * power); if (scene) { sx(x * 16); sy(y * 12); } };
        card.addEventListener('pointermove', (event) => {
            const r = card.getBoundingClientRect();
            card.style.setProperty('--mx', `${event.clientX - r.left}px`);
            card.style.setProperty('--my', `${event.clientY - r.top}px`);
            go((event.clientX - r.left) / r.width - .5, (event.clientY - r.top) / r.height - .5);
        });
        card.addEventListener('pointerleave', () => go(0, 0));
    }
    const ink = (host) => $$('.ink path', host);
    const strike = (tl, seal, turn, at) => tl // a stamp falls, sinks in and settles
        .fromTo(seal, { scale: 2.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .5, ease: 'power3.in' }, at)
        .fromTo(turn, { x: 1.3, y: -2.6, z: .8 }, { ...REST, duration: .5, ease: 'power3.in' }, at)
        .to(seal, { scale: .93, duration: .08, ease: 'power1.out' }, at + .5)
        .to(seal, { scale: 1, duration: .7, ease: 'elastic.out(1, .45)' }, at + .58);

    /* ------------------------------------------------------------------ */
    /*  Advantages                                                         */
    /* ------------------------------------------------------------------ */
    const scenes = {
        security(card) {
            const seal = $('.adv-seal', card), code = $('[data-cipher]', card), rest = code.textContent;
            const turn = Object.assign(kit.object3D(seal, 'seal'), REST), hex = '0123456789ABCDEF';
            const scramble = { n: 0 };
            const tl = gsap.timeline({ paused: true });
            strike(tl, seal, turn, .1);
            tl.fromTo($('.guilloche', card), { rotation: -38, scale: .8, autoAlpha: 0 }, { rotation: 0, scale: 1, autoAlpha: 1, duration: 1.6, ease: 'power3.out' }, .2)
                .fromTo($('.adv-cipher', card), { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .7, ease: 'power3.out' }, .75)
                .fromTo(scramble, { n: 0 }, { n: 1, duration: 1.5, ease: 'none', onUpdate() {
                    const done = scramble.n * rest.length;
                    code.textContent = [...rest].map((c, i) => (c === ' ' || i < done ? c : hex[Math.floor(Math.random() * 16)])).join('');
                }, onComplete() { code.textContent = rest; } }, .8);
            if (hover) {
                const tx = gsap.quickTo(turn, 'x', { duration: 1, ease: 'power3.out' }), ty = gsap.quickTo(turn, 'y', { duration: 1, ease: 'power3.out' });
                card.addEventListener('pointermove', (event) => {
                    if (tl.isActive()) return;
                    const r = card.getBoundingClientRect();
                    ty(REST.y + ((event.clientX - r.left) / r.width - .7) * 1.5);
                    tx(REST.x + ((event.clientY - r.top) / r.height - .5) * 1.1);
                });
                card.addEventListener('pointerleave', () => { if (!tl.isActive()) { tx(REST.x); ty(REST.y); } });
            }
            return tl;
        },
        fast(card) {
            const run = $('.dial__run', card), hand = $('.dial__hand', card), time = $('[data-dial]', card), stops = $$('.dial__stop', card), state = { p: 0 };
            const show = () => { // 300 units round, three parts of 93 with gaps of 7
                const dash = [];
                [0, 100, 200].forEach((from) => { const v = Math.min(93, state.p - from); if (v > .2) dash.push(v, 100 - v); });
                run.style.strokeDasharray = dash.length ? [...dash.slice(0, -1), 300].join(' ') : '0 300';
                run.style.opacity = dash.length ? 1 : 0;
                gsap.set(hand, { rotation: 4.2 + state.p * 1.2, svgOrigin: '200 200' });
                const s = Math.round(state.p / 293 * 180);
                time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
            };
            return gsap.timeline({ paused: true })
                .fromTo(state, { p: 0 }, { p: 293, duration: 2.8, ease: 'power2.inOut', onUpdate: show }, .1)
                .fromTo(stops, { scale: .6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .6, stagger: .62, ease: 'back.out(2.4)' }, .65);
        },
        team(card) {
            const tl = gsap.timeline({ paused: true });
            tl.fromTo($('.mini-doc', card), { y: 90, rotation: -14, autoAlpha: 0 }, { y: 0, rotation: -4, autoAlpha: 1, duration: .9, ease: 'expo.out' }, .1)
                .fromTo($('.orbit', card), { autoAlpha: 0 }, { autoAlpha: 1, duration: .9 }, .5);
            $$('.mate', card).forEach((mate, n) => tl
                .fromTo(mate, { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .55, ease: 'back.out(1.9)' }, .4 + n * .1)
                .fromTo(ink(card)[n], { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .45, ease: 'power1.inOut' }, 1 + n * .3)
                .fromTo($('em', mate), { scale: 0 }, { scale: 1, duration: .4, ease: 'back.out(3)' }, 1.35 + n * .3));
            return tl;
        },
        mobile(card) {
            return gsap.timeline({ paused: true })
                .fromTo($('.phone', card), { y: 340, rotation: 20 }, { y: 0, rotation: 6, duration: 1.2, ease: 'expo.out' }, .1)
                .fromTo($('.adv-qr', card), { x: 130, scale: .5, rotation: 14, autoAlpha: 0 }, { x: 0, scale: 1, rotation: -9, autoAlpha: 1, duration: .9, ease: 'expo.out' }, .55)
                .fromTo($('.phone__finger', card), { scale: .4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .6, ease: 'back.out(2)' }, 1)
                .fromTo(ink(card), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .8, ease: 'power1.inOut' }, 1.5)
                .fromTo($('.phone__btn', card), { backgroundColor: '#2a0f66' }, { backgroundColor: '#5f3ae2', duration: .4 }, 2.1);
        },
        cloud(card) {
            const word = $('[data-typing]', card), text = word.textContent, typed = { n: 0 }, off = $('.shelf__row--off', card);
            return gsap.timeline({ paused: true })
                .fromTo($$('.shelf > span', card), { x: 120, autoAlpha: 0 }, { x: 0, autoAlpha: (i, el) => (el === off ? 1 : 1), duration: .8, stagger: .09, ease: 'expo.out' }, .1)
                .fromTo(typed, { n: 0 }, { n: text.length, duration: .9, ease: 'none', onUpdate() { word.textContent = text.slice(0, Math.round(typed.n)); }, onComplete() { word.textContent = text; } }, .9)
                .to(off, { opacity: .3, duration: .5 }, 1.9);
        },
        pdf(card) {
            const pages = $$('.page', card), sign = pages.pop();
            return gsap.timeline({ paused: true })
                .fromTo(pages, { rotation: 0, y: 70, autoAlpha: 0 }, { rotation: (i) => [-13, -6, 1][i], y: 0, autoAlpha: 1, duration: .95, stagger: .08, ease: 'expo.out' }, .1)
                .fromTo(sign, { x: 150, y: -70, rotation: 44, autoAlpha: 0 }, { x: 0, y: 0, rotation: 9, autoAlpha: 1, duration: .9, ease: 'back.out(1.25)' }, .85)
                .fromTo($('em', sign), { scale: 0 }, { scale: 1, duration: .5, ease: 'back.out(3)' }, 1.4)
                .fromTo(ink(card), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .45, stagger: .22, ease: 'power1.inOut' }, 1.5);
        },
    };
    $$('.adv-card').forEach((card) => {
        const name = Object.keys(scenes).find((key) => card.classList.contains(`adv-card--${key}`));
        const tl = scenes[name](card), left = ['security', 'team', 'cloud'].includes(name);
        tl.progress(0);
        gsap.set(card, { autoAlpha: 0, y: 130, rotationX: -24, rotationY: left ? 9 : -9, scale: .93, transformOrigin: '50% 100%' });
        once(card, .92, () => {
            gsap.to(card, { autoAlpha: 1, y: 0, rotationX: 0, rotationY: 0, scale: 1, duration: 1.25, ease: 'expo.out', onComplete: () => lean(card, $('.adv-scene', card)) });
            tl.play(0);
        });
        if (hover) card.addEventListener('pointerenter', () => { if (tl.progress() === 1) tl.restart(); });
    });

    /* ------------------------------------------------------------------ */
    /*  Features                                                           */
    /* ------------------------------------------------------------------ */
    const folder = $('.folder');
    if (folder) {
        const list = $('.feature-tabs', folder), tabs = $$('.feature-tab', folder), panels = $('.feature-panels', folder);
        const shows = {
            'fv-auth': (v, tl) => tl
                .from($('.fv-card--ecp', v), { x: -190, autoAlpha: 0, duration: .9, ease: 'expo.out' }, 0)
                .from($('.fv-card--egov', v), { x: 190, autoAlpha: 0, duration: .9, ease: 'expo.out' }, .1)
                .from($$('.fv-pass i', v), { scale: 0, duration: .25, stagger: .07 }, .7)
                .from($$('.fv-wires path', v), { strokeDashoffset: 1, duration: .8, ease: 'power2.inOut' }, 1)
                .from($('.fv-card__ok', v), { scale: 0, autoAlpha: 0, duration: .4, ease: 'back.out(2)' }, 1.3)
                .from($('.fv-chip', v), { scale: .6, autoAlpha: 0, duration: .5, ease: 'back.out(2)' }, 1.5),
            'fv-qr': (v, tl) => tl
                .from($('.fv-win', v), { x: -160, autoAlpha: 0, duration: .9, ease: 'expo.out' }, 0)
                .from($('.fv-phone', v), { y: 260, autoAlpha: 0, duration: 1, ease: 'expo.out' }, .2)
                .from($('.fv-beam', v), { scaleX: 0, transformOrigin: '100% 50%', autoAlpha: 0, duration: .5 }, .9)
                .from($('.fv-phone .fv-code', v), { autoAlpha: 0, scale: .8, duration: .5 }, 1.1)
                .from($$('.fv-chip', v), { scale: .6, autoAlpha: 0, duration: .5, stagger: .15, ease: 'back.out(2)' }, 1.3)
                .from($('.fv-phone__pill', v), { scale: .7, autoAlpha: 0, duration: .5, ease: 'back.out(2.4)' }, 1.7),
            'fv-pdf': (v, tl) => tl
                .from($('.fv-drop', v), { y: -90, autoAlpha: 0, duration: .7, ease: 'expo.out' }, 0)
                .from($('.fv-drop .fv-member__bar i', v), { scaleX: 0, duration: .8, ease: 'power2.inOut' }, .4)
                .from($('.fv-drop__ok', v), { scale: 0, duration: .4, ease: 'back.out(3)' }, 1.15)
                .from($$('.fv-page:not(.fv-page--sign)', v), { x: -120, autoAlpha: 0, duration: .8, stagger: .1, ease: 'expo.out' }, .3)
                .from($('.fv-page--sign', v), { x: 200, y: -60, rotation: 20, autoAlpha: 0, duration: .9, ease: 'back.out(1.2)' }, 1.05)
                .from(ink(v), { strokeDashoffset: 1, duration: .4, stagger: .16 }, 1.6)
                .from($$('.fv-chip', v), { scale: .6, autoAlpha: 0, duration: .5, stagger: .15, ease: 'back.out(2)' }, 1.4),
            'fv-team': (v, tl) => tl
                .from($('.fv-win', v), { x: -160, autoAlpha: 0, duration: .9, ease: 'expo.out' }, 0)
                .from($('.fv-contract', v), { x: 170, autoAlpha: 0, duration: .9, ease: 'expo.out' }, .1)
                .from($$('.fv-member', v), { y: 34, autoAlpha: 0, duration: .5, stagger: .1, ease: 'power3.out' }, .35)
                .from($$('.fv-member__bar i', v), { scaleX: 0, duration: .5, stagger: .3 }, .8)
                .from(ink(v).slice(0, 3), { strokeDashoffset: 1, duration: .45, stagger: .3 }, 1.05)
                .set(ink(v)[3], { strokeDashoffset: 1 }, 0)
                .from($$('.fv-member__status', v), { scale: 0, duration: .4, stagger: .3, ease: 'back.out(3)' }, 1.25)
                .from($$('.fv-chip', v), { scale: .6, autoAlpha: 0, duration: .5, stagger: .15, ease: 'back.out(2)' }, 1.5),
            'fv-cloud': (v, tl) => tl
                .from($('.fv-win', v), { x: -160, autoAlpha: 0, duration: .9, ease: 'expo.out' }, 0)
                .from($('.fv-phone', v), { y: 260, autoAlpha: 0, duration: 1, ease: 'expo.out' }, .2)
                .from($$('.fv-win .fv-file', v), { x: -60, autoAlpha: 0, duration: .5, stagger: .11, ease: 'power3.out' }, .5)
                .from($('.fv-cloud-main', v), { scale: 0, duration: .7, ease: 'back.out(1.8)' }, .9)
                .from($$('.fv-phone .fv-file', v), { x: -90, autoAlpha: 0, duration: .5, stagger: .11, ease: 'power3.out' }, 1.1)
                .from($('.fv-chip', v), { scale: .6, autoAlpha: 0, duration: .5, ease: 'back.out(2)' }, 1.5),
        };
        let show = null, turning = null;
        const play = (panel, delay = 0) => {
            if (show) show.progress(1).kill();
            const visual = $('.feature-visual', panel), name = Object.keys(shows).find((key) => visual.classList.contains(key));
            show = gsap.timeline({ delay, onComplete: () => gsap.set($$('.fv-rig, .fv-rig *', visual).filter((el) => el.style.length && el !== ink(visual)[3]), { clearProps: 'all' }) });
            shows[name](visual, show);
            show.from($$('.feature-copy > *', panel), { x: 34, autoAlpha: 0, duration: .6, stagger: .07, ease: 'power3.out', clearProps: 'all' }, .05);
        };
        gsap.set(folder, { autoAlpha: 0, y: 160, rotationX: 24, transformPerspective: 2200, transformOrigin: '50% 100%' });
        once(folder, .86, () => {
            gsap.to(folder, { autoAlpha: 1, y: 0, rotationX: 0, duration: 1.4, ease: 'expo.out', clearProps: 'transform' });
            play($('.feature-panel.is-active', folder), .35);
        });

        // the old page turns over, the new one is already under it
        list.addEventListener('docsign:turn', ({ detail: { from, tab } }) => {
            if (turning) turning.progress(1);
            if (show) show.progress(1);
            const page = document.createElement('div');
            page.className = 'folder__turn';
            page.setAttribute('aria-hidden', 'true');
            [...from.children].forEach((child) => page.append(child.cloneNode(true)));
            page.style.height = `${from.offsetHeight}px`;
            panels.append(page);
            turning = gsap.timeline({ onComplete: () => { page.remove(); turning = null; } });
            if (wide.matches) turning.fromTo(page, { rotationY: 0, '--shade': 0 }, { rotationY: -104, '--shade': 1, duration: .95, ease: 'power2.inOut' }, 0);
            else turning.fromTo(page, { xPercent: 0, rotation: 0 }, { xPercent: -112, rotation: -7, duration: .6, ease: 'power2.in' }, 0);
            turning.to(page, { autoAlpha: 0, duration: .12 }, wide.matches ? .83 : .5);
            if (!wide.matches) list.scrollTo({ left: tab.offsetLeft - 40, behavior: 'smooth' });
        });
        list.addEventListener('docsign:turned', ({ detail: { to } }) => play(to, .3));

        // on computers the pages turn by themselves until the visitor takes over
        if (hover && wide.matches) {
            const time = document.createElement('span');
            time.className = 'feature-tab__time';
            time.append(document.createElement('i'));
            let current = 0, watched = false, over = false;
            const clock = gsap.fromTo(time.firstChild, { scaleX: 0 }, { scaleX: 1, duration: 7, ease: 'none', paused: true, onComplete() {
                current = (current + 1) % tabs.length;
                window.DocSignUI.openTab(tabs[current]);
                tabs[current].append(time);
                clock.restart();
            } });
            tabs[0].append(time);
            const sync = () => clock.paused(!watched || over || document.hidden);
            seen(panels, (on) => { watched = on; sync(); }, '-30% 0px');
            folder.addEventListener('pointerenter', () => { over = true; sync(); });
            folder.addEventListener('pointerleave', () => { over = false; sync(); });
            document.addEventListener('visibilitychange', sync);
            ['pointerdown', 'keydown', 'focusin', 'click'].forEach((type) => folder.addEventListener(type, () => { clock.kill(); time.remove(); }, { once: true }));
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Security                                                           */
    /* ------------------------------------------------------------------ */
    const vault = $('.vault');
    if (vault) {
        const turn = $('.vault__turn', vault), section = $('.security'), parts = $$('.vault__layer', vault), k = vault.offsetWidth / 560;
        const lines = $$('.security-point');
        gsap.set(lines, { '--line': 0 });
        const build = gsap.timeline({ scrollTrigger: { trigger: vault, start: 'top 92%', end: 'center 56%', scrub: .7 } });
        // the layers come together along the line the shield looks at
        [[150, -96, .84, 0], [-10, 120, .84, .06], [-90, 20, .96, .1], [-190, 96, 1.12, .16]].forEach(([x, y, scale, at], n) => build
            .fromTo(parts[n], { x: x * k, y: y * k, scale, autoAlpha: 0 }, { x: 0, y: 0, scale: 1, duration: .8, ease: 'power2.inOut' }, at)
            .to(parts[n], { autoAlpha: 1, duration: .25, ease: 'none' }, at));
        build.fromTo(turn, { rotationY: 34, rotationX: -8 }, { rotationY: 0, rotationX: 0, duration: 1, ease: 'power1.out' }, 0)
            .fromTo('.vault__halo', { scale: .4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1 }, 0);
        const glint = () => gsap.fromTo(parts[4], { '--glint': '130%' }, { '--glint': '-30%', duration: 1.5, ease: 'power2.inOut', overwrite: true });
        const pills = $$('.vault-pill');
        gsap.set(pills, { scale: .5, autoAlpha: 0 });
        once(vault, .6, () => {
            glint();
            gsap.to(pills, { scale: 1, autoAlpha: 1, duration: .8, stagger: .14, delay: .3, ease: 'back.out(1.8)' });
            gsap.to(lines, { '--line': 1, duration: .9, stagger: .1, delay: .4, ease: 'power2.inOut' });
            gsap.fromTo(ink(vault), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1, delay: .5 });
        }, .5);
        const pattern = $('.security__guilloche');
        gsap.fromTo(pattern, { xPercent: -50, yPercent: -50, rotation: -26 }, { rotation: 26, ease: 'none', scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 1 } });
        if (hover) {
            const inner = document.createElement('div'); // the cursor turns the shield, the scroll builds it
            inner.className = 'vault__turn';
            turn.before(inner);
            inner.append(turn);
            const rx = gsap.quickTo(inner, 'rotationX', { duration: 1, ease: 'power3.out' }), ry = gsap.quickTo(inner, 'rotationY', { duration: 1, ease: 'power3.out' });
            section.addEventListener('pointermove', (event) => { ry((event.clientX / window.innerWidth - .5) * 26); rx((.5 - event.clientY / window.innerHeight) * 14); });
            section.addEventListener('pointerleave', () => { rx(0); ry(0); });
            vault.addEventListener('pointerenter', glint);
            lines.forEach((point) => point.addEventListener('pointerenter', () => { glint(); gsap.fromTo(point, { '--line': 0 }, { '--line': 1, duration: .7, ease: 'power2.inOut', overwrite: 'auto' }); }));
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Pricing                                                            */
    /* ------------------------------------------------------------------ */
    const deck = $('[data-plans]');
    if (deck) {
        const plans = $$('.plan', deck), piles = $$('.plan__pile', deck), top = deck.closest('.tariffs-plans');
        const count = (plan) => { // the price runs up to its value
            const el = $('.plan__amount', plan), text = el.textContent, value = Number(text.replace(/\D/g, '')), state = { n: value * .4 };
            el.style.width = `${el.offsetWidth}px`; // the tenge sign stays in place while the digits run
            gsap.to(state, { n: value, duration: 1.3, ease: 'power3.out', onUpdate() { el.textContent = Math.round(state.n).toLocaleString('ru-RU'); }, onComplete() { el.textContent = text; el.style.width = ''; } });
        };
        const settle = (plan, n) => {
            count(plan);
            gsap.fromTo(piles[n], { '--gap': '30px' }, { '--gap': '5px', duration: .1, delay: .15, clearProps: '--gap' });
        };
        gsap.matchMedia().add({ dealt: '(min-width: 921px)', stacked: '(max-width: 920px)' }, ({ conditions }) => {
            if (conditions.dealt) {
                const step = plans[1].offsetLeft + plans[1].offsetWidth / 2 - plans[0].offsetLeft - plans[0].offsetWidth / 2;
                gsap.set(plans, { autoAlpha: 0 });
                once(deck, top ? .96 : .74, () => {
                    gsap.timeline({ onComplete: () => plans.forEach((plan) => lean(plan, $('.plan__stack', plan), 4)) })
                        .set(plans, { autoAlpha: 1 })
                        .from(plans[1], { y: 220, rotationX: -30, duration: 1.1, ease: 'expo.out' }, 0)
                        .from(plans[0], { x: step, y: 230, rotation: -4, scale: .9, duration: 1.1, ease: 'expo.out' }, .06)
                        .from(plans[2], { x: -step, y: 230, rotation: 4, scale: .9, duration: 1.1, ease: 'expo.out' }, .06)
                        .fromTo(plans[1], { scale: .94 }, { scale: 1.035, duration: 1, ease: 'back.out(1.6)' }, .5);
                    plans.forEach((plan, n) => gsap.delayedCall(.45 + n * .12, settle, [plan, n]));
                });
            } else {
                plans.forEach((plan, n) => {
                    gsap.set(plan, { autoAlpha: 0, y: 110, rotationX: -22, scale: .95 });
                    once(plan, .9, () => { gsap.to(plan, { autoAlpha: 1, y: 0, rotationX: 0, scale: 1, duration: 1.1, ease: 'expo.out', clearProps: 'transform' }); settle(plan, n); });
                });
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Ribbons grow with the scroll                                       */
    /* ------------------------------------------------------------------ */
    const grow = (name, start, end, from = 0) => {
        const flow = flows[name];
        if (!flow) return;
        flow.grow = from;
        gsap.fromTo(flow, { grow: from, scroll: 0 }, { grow: 1, scroll: .5, ease: 'none', scrollTrigger: { trigger: flow.box, start, end, scrub: .8 } });
    };
    grow('features', 'top 88%', 'center 46%', .08);
    grow('pricing', 'top 84%', 'center 40%', .05);
    if (flows.tariffs) { flows.tariffs.grow = 0; gsap.to(flows.tariffs, { grow: 1, duration: 2.4, delay: .2, ease: 'power2.inOut' }); }

    if (flows.faq) {
        flows.faq.grow = 0;
        const turn = Object.assign(kit.object3D(dot, 'seal'), REST), tl = gsap.timeline({ paused: true });
        tl.fromTo(flows.faq, { grow: 0 }, { grow: 1, duration: 1.7, ease: 'power2.inOut' }, 0);
        strike(tl, dot, turn, 1.35);
        tl.call(() => flows.faq.waves.push(performance.now() / 1000), null, 1.85).progress(0);
        once(mark, .7, () => tl.play(0));
        gsap.set('.faq-mark__dot', { autoAlpha: 0 });
        gsap.fromTo(mark, { y: 60 }, { y: -30, ease: 'none', scrollTrigger: { trigger: mark, start: 'top bottom', end: 'bottom top', scrub: 1 } });
    }

    /* ------------------------------------------------------------------ */
    /*  Final scene and footer                                             */
    /* ------------------------------------------------------------------ */
    const stamp = $('[data-cta-seal]');
    if (stamp) {
        const holder = $('span', stamp), ring = $('i', stamp), turn = Object.assign(kit.object3D(holder, 'seal'), REST), tl = gsap.timeline({ paused: true });
        strike(tl, holder, turn, 0);
        tl.fromTo(ring, { scale: .8, autoAlpha: 1 }, { scale: 1.9, autoAlpha: 0, duration: .9, ease: 'power2.out' }, .5)
            .call(() => flows.final.waves.push(performance.now() / 1000), null, .52).progress(0);
        grow('final', 'top 72%', 'bottom 104%');
        once($('.cta-final'), 1.12, () => tl.play(0), 1);
        stamp.addEventListener('click', () => tl.restart());
    }
    const footer = $('.footer-mark span');
    if (footer) gsap.fromTo(footer, { yPercent: 46 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.footer-mark', start: 'top bottom', end: 'bottom bottom', scrub: .5 } });

    /* ------------------------------------------------------------------ */
    /*  Tariffs page                                                       */
    /* ------------------------------------------------------------------ */
    const pay = $('[data-pay]');
    if (pay) {
        gsap.fromTo('.pay-path path', { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: pay, start: 'top 82%', end: 'top 30%', scrub: .6 } });
        $$('.pay-step', pay).forEach((step, n) => {
            gsap.set(step, { autoAlpha: 0, y: 90 });
            once(step, .9, () => gsap.timeline({ delay: wide.matches ? n * .22 : 0 })
                .to(step, { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out', clearProps: 'transform' }, 0)
                .from($('.pay-step__art > span', step), { rotationY: n % 2 ? 60 : -70, y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, .1)
                .from($('.pay-step__num', step), { scale: 0, duration: .6, ease: 'back.out(2.2)' }, .5));
        });
    }
})();

/* Comparison table: the column under the cursor lights up (works without GSAP). */
(() => {
    const table = document.querySelector('.compare-table');
    if (!table) return;
    const light = (n) => table.querySelectorAll('tr').forEach((row) => [...row.children].forEach((cell, i) => cell.classList.toggle('is-lit', i > 0 && i === n)));
    table.addEventListener('pointerover', (event) => { const cell = event.target.closest('td, th'); if (cell && event.pointerType === 'mouse') light(cell.cellIndex); });
    table.addEventListener('pointerleave', () => light(-1));
})();
