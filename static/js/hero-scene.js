/* DocSign — hero scene. Five effects, all inside the hero:
     1. a satin ribbon that draws itself once (scene-kit.js);
     2. a 3D document, wax seal and pen that follow the cursor;
     3. a pen that writes the signature and a seal that strikes the paper;
     4. a scroll exit with depth;
     5. responsive buttons.
   "Try to sign" is only an example: the drawing is not stored, not sent and not a legal signature. */
(function () {
    'use strict';

    const hero = document.getElementById('hero');
    const stage = hero && hero.querySelector('.hero-stage');
    const kit = window.DocSignKit;
    if (!hero || !stage || !kit) return;

    const $ = (selector) => hero.querySelector(selector);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gsap = !still && window.gsap && window.ScrollTrigger ? window.gsap : null;
    const finePointer = kit.finePointer;

    /* ------------------------------------------------------------------ */
    /*  1. Ribbon                                                          */
    /* ------------------------------------------------------------------ */
    // Points are in stage units, so the ribbon always ties the document and never crosses the title.
    const PATH = [[1.38, -.36], [1.06, -.1], [.66, .08], [.2, .2], [.02, .46], [.16, .72], [.5, .72], [.84, .5], [1.12, .42], [1.42, .56]];
    const ribbon = kit.ribbon({
        canvas: $('.hero-ribbon'),
        shade: $('.hero-ribbon-shadow'),
        threads: [[1.75, 0, .93], [-1.9, .45, .2], [2.5, .8]],
        hidden: Boolean(gsap),
        wave: .72, // where the seal touches the ribbon, 0..1 along it
        steps: stage.offsetWidth > 500 ? 30 : 20,
        measure() {
            // offset* ignores the 3D tilt, which would otherwise shift the ribbon on resize
            let x = 0, y = 0;
            for (let el = stage; el && el !== hero; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
            const w = stage.offsetWidth, h = stage.offsetHeight;
            return { w: hero.offsetWidth, h: hero.offsetHeight, band: w * .092, points: PATH.map(([px, py]) => [x + px * w, y + py * h]) };
        },
    });

    /* ------------------------------------------------------------------ */
    /*  3. Pen and seal                                                    */
    /* ------------------------------------------------------------------ */
    const signature = $('.signature-path');
    const nib = $('.sig-nib');
    const penFloat = $('.pen-float');
    const penTip = $('.pen-tip');
    const seal = $('.seal-float');
    // angles of the real 3D objects; the pictures were taken at exactly these
    const REST = { x: -.16, y: .2, z: 0 };
    const sealTurn = Object.assign(kit.object3D($('.seal-3d'), 'seal'), REST);
    const signatureLength = signature.getTotalLength();
    signature.style.setProperty('--sig-len', signatureLength);

    const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    // Moves the pen until its tip is at a screen point: works at any tilt of the scene.
    function penTo(x, y, pull) {
        const tip = centre(penTip);
        gsap.set(penFloat, { x: `+=${(x - tip[0]) * pull}`, y: `+=${(y - tip[1]) * pull}` });
    }
    const penHome = () => gsap.to(penFloat, { x: 0, y: 0, rotation: 0, duration: 1.1, ease: 'power3.inOut', overwrite: true });

    function writeSignature() {
        const pos = { p: 0 };
        const point = (p) => {
            const at = signature.getPointAtLength(p * signatureLength);
            nib.setAttribute('cx', at.x);
            nib.setAttribute('cy', at.y);
            return centre(nib);
        };
        const start = { pull: .06 };
        return gsap.timeline()
            .set(signature, { strokeDasharray: signatureLength, strokeDashoffset: signatureLength, opacity: 1 }, .56)
            .to(penFloat, { rotation: 9, duration: .55, ease: 'power2.out' }, 0)
            .to(start, { pull: .5, duration: .55, onUpdate: () => penTo(...point(0), start.pull) }, 0)
            .to(pos, {
                p: 1, duration: 1.35, ease: 'sine.inOut',
                onUpdate: () => {
                    signature.style.strokeDashoffset = signatureLength * (1 - pos.p);
                    penTo(...point(pos.p), .8);
                },
            }, .55);
    }

    function strike() {
        return gsap.timeline()
            .set(seal, { autoAlpha: 1 })
            // falls: a wide soft shadow gathers under it
            .fromTo('.seal-3d', { y: '-130%', x: '30%', scale: 1.9, rotation: -46, autoAlpha: 0 },
                { y: 0, x: 0, scale: 1, rotation: 0, duration: .5, ease: 'power3.in' }, 0)
            .fromTo(sealTurn, { x: 1.1, y: -1.2, z: -.6 }, { ...REST, duration: .5, ease: 'power2.in' }, 0)
            .to('.seal-3d', { autoAlpha: 1, duration: .16, ease: 'none' }, 0)
            .fromTo('.seal-shadow', { x: '70%', y: '70%', scale: 1.9, opacity: 0 }, { x: 0, y: 0, scale: 1, opacity: 1, duration: .5, ease: 'power3.in' }, 0)
            // strikes: wax gives way, the paper dips and springs back
            .add(ribbon.hit, .5)
            .to('.seal-3d', { scaleX: 1.09, scaleY: .92, duration: .07, ease: 'power1.out' }, .5)
            .to('.seal-3d', { scaleX: 1, scaleY: 1, duration: .75, ease: 'elastic.out(1, .42)' }, .57)
            .to('.paper-press', { y: 9, rotationX: -5, rotationY: 4, duration: .08, ease: 'power1.out' }, .5)
            .to('.paper-press', { y: 0, rotationX: 0, rotationY: 0, duration: 1.1, ease: 'elastic.out(1, .38)' }, .58)
            .fromTo('.seal-ring', { scale: .9, opacity: .75 }, { scale: 2, opacity: 0, duration: .95, ease: 'power2.out', immediateRender: false }, .52);
    }

    /* ------------------------------------------------------------------ */
    /*  Try to sign                                                        */
    /* ------------------------------------------------------------------ */
    const ink = $('.paper-ink');
    const button = $('[data-hero-sign]');
    const label = $('[data-hero-sign-label]');
    const pen = ink.getContext('2d');
    let intro = null, stroke = null, timer = 0, drawn = 0, level = () => {}, endOpening = () => {};

    const setState = (state, text) => { stage.dataset.sign = state; label.textContent = text; };

    function begin() {
        window.clearTimeout(timer);
        endOpening(); // signing early simply finishes the opening
        const k = 2.5;
        ink.width = ink.offsetWidth * k;
        ink.height = ink.offsetHeight * k;
        pen.scale(k, k);
        pen.lineCap = pen.lineJoin = 'round';
        pen.strokeStyle = '#4a22d4';
        drawn = 0;
        level(); // the document holds still while you sign
        setState('ready', 'Распишитесь на документе');
        if (gsap) gsap.to(seal, { autoAlpha: 0, y: -40, duration: .3, overwrite: true, onComplete: () => gsap.set(seal, { y: 0 }) });
    }
    function finish() {
        setState('done', 'Подписать ещё раз');
        if (!gsap) return;
        penHome();
        gsap.killTweensOf(seal);
        gsap.set(seal, { y: 0 });
        strike();
    }

    ink.addEventListener('pointerdown', (event) => {
        // Touch signs only after the button, so that scrolling over the document keeps working.
        if (event.pointerType !== 'mouse' && stage.dataset.sign !== 'ready') return;
        if (stage.dataset.sign !== 'ready') begin();
        event.preventDefault();
        window.clearTimeout(timer);
        ink.setPointerCapture(event.pointerId);
        stroke = [event.offsetX, event.offsetY];
        if (gsap) gsap.killTweensOf(penFloat);
    });
    ink.addEventListener('pointermove', (event) => {
        if (!stroke) return;
        const next = [event.offsetX, event.offsetY];
        const step = Math.hypot(next[0] - stroke[0], next[1] - stroke[1]);
        if (step < 1.5) return;
        pen.lineWidth = Math.max(1.6, 3.4 - step * .09); // quick strokes are thinner, like a real nib
        pen.beginPath();
        pen.moveTo(stroke[0], stroke[1]);
        pen.lineTo(next[0], next[1]);
        pen.stroke();
        stroke = next;
        drawn += step;
        if (gsap) penTo(event.clientX, event.clientY, .55); // the pen follows your hand
    });
    const lift = () => {
        if (!stroke) return;
        stroke = null;
        if (drawn > 40) timer = window.setTimeout(finish, 800);
    };
    ink.addEventListener('pointerup', lift);
    ink.addEventListener('pointercancel', lift);

    button.addEventListener('click', (event) => {
        begin();
        if (event.detail !== 0) return;
        // Keyboard: nobody can draw with keys, so the sample signature signs itself.
        stage.dataset.sign = 'auto';
        if (gsap) writeSignature().eventCallback('onComplete', finish);
        else timer = window.setTimeout(finish, 0);
    });

    if (!gsap) { hero.dataset.opening = 'still'; return; }

    /* ------------------------------------------------------------------ */
    /*  Opening                                                            */
    /* ------------------------------------------------------------------ */
    document.documentElement.classList.add('hero-motion');
    gsap.set(seal, { autoAlpha: 0 });
    gsap.set(signature, { opacity: 0 });
    const swoosh = $('.title-swoosh path'), swooshLength = swoosh.getTotalLength();
    gsap.set(swoosh, { strokeDasharray: swooshLength, strokeDashoffset: swooshLength, opacity: 0 });

    // The scene is costly to draw for the very first time, and the browser stands still meanwhile. So the opening goes in turns:
    // the page with its background, the words, the scene once unseen while nothing moves (docsign.css), the scene in motion, live 3D.
    const words = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
        .fromTo('.hero-copy .hero-anim:not(.hero-title)', { y: 26 }, { opacity: 1, y: 0, duration: .9, stagger: .1 }, 0)
        .set('.hero-title', { opacity: 1, y: 0 }, 0)
        .fromTo('.hero-title__line, .hero-title__accent', { y: '.55em', rotationX: -62, opacity: 0, transformPerspective: 700, transformOrigin: '0 100%' },
            { y: 0, rotationX: 0, opacity: 1, duration: 1.05, stagger: .1, clearProps: 'transform' }, 0)
        .add(prepare, .9)
        .set(swoosh, { opacity: 1 }, .94)
        .to(swoosh, { strokeDashoffset: 0, duration: .9, ease: 'power2.inOut' }, .92);

    intro = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' }, onComplete: () => { intro = null; kit.start3D(); } })
        .to(ribbon, { grow: 1, duration: 2, ease: 'power2.inOut' }, 0)
        .set(stage, { opacity: 1 }, 0)
        .fromTo('.podium-float', { y: 70, scale: .8, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 1.1 }, 0)
        .fromTo('.slab-float', { y: 130, rotationX: -50, opacity: 0 }, { y: 0, rotationX: 0, opacity: 1, duration: 1.3 }, .15)
        .fromTo('.paper-float', { y: 190, rotationX: -72, rotationY: 34, opacity: 0 }, { y: 0, rotationX: 0, rotationY: 0, duration: 1.5 }, .25)
        .to('.paper-float', { opacity: 1, duration: .35, ease: 'none' }, .25)
        .fromTo('.pen-svg-wrap', { x: 90, y: -60, opacity: 0 }, { x: 0, y: 0, opacity: 1, duration: 1 }, .65)
        .fromTo('.tile-float', { scale: .3, opacity: 0 }, { scale: 1, opacity: 1, duration: .8, stagger: .12, ease: 'back.out(1.6)' }, .85)
        .fromTo('.security-pill', { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .8 }, 1.15)
        .add(writeSignature(), 1.3)
        .add(penHome, 3.25)
        .add(strike(), 3.2);

    const frames = (count, run) => window.requestAnimationFrame(() => (count > 1 ? frames(count - 1, run) : run()));
    const showScene = () => { hero.dataset.opening = 'play'; };
    function prepare() {
        if (!intro) return;
        hero.dataset.opening = 'draw';
        const parts = [...stage.children]; // one by one, so the page can be scrolled in between
        const next = () => {
            if (parts.length) { parts.shift().classList.add('is-drawn'); frames(1, next); return; }
            frames(1, () => { showScene(); if (intro) intro.play(); });
        };
        next();
    }
    endOpening = () => {
        if (!intro) return;
        words.progress(1, true);
        showScene();
        intro.progress(1);
    };
    hero.dataset.opening = 'wait';
    frames(2, () => words.play());

    /* ------------------------------------------------------------------ */
    /*  2. Depth and cursor                                                */
    /* ------------------------------------------------------------------ */
    // Real distance between layers: the tilt itself makes them slide past each other.
    [['.art-slab', -60], ['.art-podium', -20], ['.art-paper', 30], ['.art-pen', 120], ['.art-seal', 74], ['.tile--lock', 130], ['.tile--cloud', -30]]
        .forEach(([layer, z]) => gsap.set(layer, { z }));

    if (finePointer) {
        const to = (target, prop, duration) => gsap.quickTo(target, prop, { duration, ease: 'power3.out' });
        const rotateY = to(stage, 'rotationY', 1), rotateX = to(stage, 'rotationX', 1);
        const lightX = to('.hero-light', 'x', 1.6), lightY = to('.hero-light', 'y', 1.6);
        const spotX = to('.hero-spot', 'x', .9), spotY = to('.hero-spot', 'y', .9);
        const glareX = to('.paper-glare', 'xPercent', .9), glareY = to('.paper-glare', 'yPercent', .9);
        const clamp = gsap.utils.clamp(-1, 1);
        const soft = { duration: .9, ease: 'power3.out', overwrite: 'auto' };
        level = () => { rotateX(0); rotateY(0); };
        hero.addEventListener('pointermove', (event) => {
            const r = hero.getBoundingClientRect();
            const nx = clamp((event.clientX - r.left - r.width * .72) / (r.width * .5)), ny = clamp((event.clientY - r.top) / r.height * 2 - 1);
            spotX(event.clientX - r.left);
            spotY(event.clientY - r.top);
            lightX(nx * -18);
            lightY(ny * -12);
            glareX(nx * 34);
            glareY(ny * 26);
            if (stage.dataset.sign === 'ready') return;
            rotateY(nx * 15);
            rotateX(ny * -10);
            if (intro) return;
            gsap.to(sealTurn, { x: REST.x + ny * .5, y: REST.y + nx * .75, ...soft });
        });
        hero.addEventListener('pointerleave', () => {
            level();
            lightX(0);
            lightY(0);
            gsap.to(sealTurn, { ...REST, ...soft });
        });
        seal.addEventListener('click', () => { if (!intro && !stroke && seal.style.visibility !== 'hidden') strike(); });

        /* 5. The main button leans towards the cursor */
        const cta = $('.hero-actions .btn--primary');
        const pullX = to(cta, 'x', .5), pullY = to(cta, 'y', .5);
        cta.addEventListener('pointermove', (event) => {
            const r = cta.getBoundingClientRect();
            pullX((event.clientX - r.left - r.width / 2) * .14);
            pullY((event.clientY - r.top - r.height / 2) * .24);
        });
        cta.addEventListener('pointerleave', () => { pullX(0); pullY(0); });
    }

    /* ------------------------------------------------------------------ */
    /*  4. Scroll exit                                                     */
    /* ------------------------------------------------------------------ */
    const exit = { trigger: hero, start: 'top top', end: 'bottom top', scrub: .7 };
    let leaving = null; // for browsers that cannot do it in css
    if (!kit.scrollInCss && window.matchMedia('(min-width: 1024px)').matches) {
        leaving = gsap.timeline({ scrollTrigger: exit, defaults: { ease: 'none' } })
            .to('.hero-visual', { y: 56, scale: .88, rotationX: 16, transformPerspective: 1300, transformOrigin: '50% 45%', duration: 1 }, 0)
            .to('.hero-sign', { autoAlpha: 0, duration: .22 }, .04)
            .to('.hero-copy', { y: -70, duration: 1 }, 0)
            .to('.hero-copy', { opacity: 0, duration: .5 }, .4);
    }
    kit.onCalm(() => {
        endOpening();
        if (!leaving) return;
        leaving.scrollTrigger.kill();
        leaving.progress(0).kill();
    });
})();
