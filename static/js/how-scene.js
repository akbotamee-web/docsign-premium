/*
 * "How it works": one document goes through the service.
 * One 15-second timeline, two ways to run it:
 *   computers         the block stays on screen, scrolling moves the time;
 *   phones, tablets   the scene plays by itself in a loop while it is visible.
 * It is an illustration: no file is read, nothing is sent.
 */
(() => {
    'use strict';

    const section = document.getElementById('how');
    const kit = window.DocSignKit;
    const gsap = window.gsap;
    if (!section || !kit || !gsap || !window.ScrollTrigger || kit.reduced) return; // the finished state stays

    const $ = (selector) => section.querySelector(selector);
    const $$ = (selector) => [...section.querySelectorAll(selector)];
    const rig = $('.how-rig'), app = $('.demo-app'), track = $('.how-track'), stage = $('.how-stage');
    const people = $$('.demo-person'), fields = $$('.sheet-field'), threads = $('.how-threads');
    const steps = $$('.how-step'), bars = $$('.how-step__bar i');
    const device = '.how-device';
    const END = 14.3, LOOP = 15;
    const SHOW = { 1: 3.6, 2: 7.3, 3: 11.55 }; // moments that show the result of each step

    const REST = { x: -.16, y: .2, z: 0 };
    const sealTurn = Object.assign(kit.object3D($('.sheet-seal__wax'), 'seal'), REST);

    section.classList.add('how--live');

    // Position inside the scene, free of 3D transforms.
    function place(el) {
        let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
        for (let node = el; node && node !== rig; node = node.offsetParent) { x += node.offsetLeft + (node === el ? 0 : node.clientLeft); y += node.offsetTop + (node === el ? 0 : node.clientTop); }
        return [x, y];
    }

    function drawThreads() {
        const u = rig.offsetWidth / 1160;
        threads.setAttribute('viewBox', `0 0 ${rig.offsetWidth} ${rig.offsetHeight}`);
        threads.innerHTML = people.map((person, i) => {
            const [px, py] = place(person), [fx, fy] = place(fields[i]);
            const x1 = px - person.offsetWidth / 2, x2 = fx + fields[i].offsetWidth * .5, y2 = fy + 10 * u, bend = 90 * u;
            return `<path pathLength="1" d="M${x1} ${py}C${x1 - bend} ${py} ${x2 + bend} ${y2} ${x2} ${y2}"/><circle cx="${x2}" cy="${y2}" r="${4.5 * u}"/>`;
        }).join('');
    }

    function build(wide) {
        const unit = () => rig.offsetWidth / (wide ? 1160 : 350);
        const n = (value) => () => value * unit();
        const move = '.how-sheet__move';
        // the sheet above the upload field, and shrunk onto the file icon
        const hover = wide
            ? { x: n(690), y: n(26), z: 170, rotationX: 10, rotationY: -20, rotationZ: 9, scale: .74 }
            : { x: n(88), y: n(46), z: 60, rotationX: 14, rotationY: -16, rotationZ: 9, scale: .84 };
        const chip = wide ? { x: n(290), y: n(-86) } : { x: n(-126), y: n(224) };
        const front = wide
            ? { x: n(48), y: n(-14), z: 130, rotationY: 13, rotationX: 3, rotationZ: -3, scale: 1.05 }
            : { x: n(0), y: n(6), z: 40, rotationY: 12, rotationX: 4, rotationZ: -4, scale: 1.12 };

        gsap.set('.demo-scene--upload', { autoAlpha: 1, x: 0 });
        drawThreads();
        const threadPaths = threads.querySelectorAll('path'), threadDots = threads.querySelectorAll('circle');
        const scene = (name, from, to) => tl
            .fromTo(`.demo-scene--${name}`, { autoAlpha: 0, x: n(wide ? 40 : 16) }, { autoAlpha: 1, x: 0, duration: .4, ease: 'power2.out' }, from)
            .to(`.demo-scene--${name}`, { autoAlpha: 0, x: n(wide ? -40 : -16), duration: .3, ease: 'power2.in' }, to);
        const press = (target, at) => tl.to(target, { scale: .93, duration: .1, ease: 'power1.in' }, at).to(target, { scale: 1, duration: .28, ease: 'back.out(3)' }, at + .1);

        const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });

        // the "camera" goes around the window
        tl.fromTo(rig, { rotationY: wide ? 9 : 5, rotationX: wide ? 5 : 2 }, { rotationY: wide ? 5 : 2, rotationX: 2, duration: 3.6, ease: 'none' }, 0)
            .to(rig, { rotationY: wide ? -9 : -5, rotationX: 3, duration: 1.2 }, 3.8)
            .to(rig, { rotationY: wide ? -5 : -2, duration: 2.6, ease: 'none' }, 5)
            .to(rig, { rotationY: wide ? 10 : 5, rotationX: 2, duration: 1.3 }, 7.8)
            .to(rig, { rotationY: wide ? 6 : 2, duration: 2.6, ease: 'none' }, 9.1)
            .to(rig, { rotationY: 0, rotationX: 0, duration: 1, ease: 'power2.out' }, 11.8);

        // 1. the document drops into the service, becomes a file and opens
        tl.fromTo(bars[0], { scaleX: 0 }, { scaleX: 1, duration: 4, ease: 'none' }, 0)
            .to('.demo-scene--upload', { autoAlpha: 0, x: n(wide ? -40 : -16), duration: .3, ease: 'power2.in' }, 3.85)
            .fromTo('.demo-bay__empty', { opacity: 1 }, { opacity: 0, duration: .3 }, 2.5)
            .fromTo(move, { ...hover, transformOrigin: '50% 50%' }, { x: wide ? n(590) : 0, y: wide ? n(36) : n(224), z: 60, rotationX: 24, rotationY: -6, rotationZ: 3, duration: 1.15, ease: 'power2.in' }, .15)
            .fromTo('.demo-pick', { scale: 1, borderColor: 'rgba(74,34,212,.42)' }, { scale: 1.02, borderColor: 'rgba(74,34,212,1)', duration: .6 }, .6)
            .to(move, { ...chip, z: 4, rotationX: 0, rotationY: 0, rotationZ: 0, scale: .12, duration: .5, ease: 'power3.in' }, 1.3)
            .to(move, { autoAlpha: 0, duration: .1 }, 1.72)
            .to('.demo-pick', { autoAlpha: 0, scale: .96, duration: .25 }, 1.5)
            .fromTo('.demo-file', { autoAlpha: 0, y: n(22) }, { autoAlpha: 1, y: 0, duration: .35, ease: 'power2.out' }, 1.65)
            .fromTo('.demo-drop__bar i', { scaleX: 0 }, { scaleX: 1, duration: .7, ease: 'power1.inOut' }, 1.8)
            .fromTo('.demo-drop__ok', { scale: 0 }, { scale: 1, duration: .35, ease: 'back.out(2.4)' }, 2.45)
            .to(move, { autoAlpha: 1, duration: .1 }, 2.45)
            .to(move, { x: 0, y: 0, z: 14, scale: 1, duration: .85, ease: 'power3.out' }, 2.45)
            .fromTo(move, { rotationY: -80, rotationZ: -10 }, { rotationY: 0, rotationZ: 0, duration: .95, ease: 'power3.out', immediateRender: false }, 2.45)
            .fromTo('.demo-file .demo-row', { autoAlpha: 0, y: n(14) }, { autoAlpha: 1, y: 0, duration: .3, stagger: .22, ease: 'power2.out' }, 2.85)
            .fromTo('.sheet-scan', { yPercent: -100 }, { yPercent: 330, duration: .85, ease: 'sine.inOut' }, 3.05)
            .fromTo('.sheet-scan', { opacity: 0 }, { keyframes: [{ opacity: 1, duration: .12 }, { opacity: 1, duration: .55 }, { opacity: 0, duration: .18 }] }, 3.05);

        // 2. every participant gets a place on the document
        tl.fromTo(bars[1], { scaleX: 0 }, { scaleX: 1, duration: 4, ease: 'none' }, 4);
        scene('team', 4.05, 7.75);
        const arrive = [4.35, 4.8, 5.25, 5.7, 6.55];
        tl.fromTo('.demo-add', { autoAlpha: 0 }, { autoAlpha: 1, duration: .25 }, 5.95);
        press('.demo-add', 6.3);
        tl.to('.demo-add', { autoAlpha: 0, duration: .15 }, 6.5);
        people.forEach((person, i) => {
            const at = arrive[i];
            tl.fromTo(person, { autoAlpha: 0, x: n(wide ? 70 : 26), rotationY: -28, transformPerspective: 700 }, { autoAlpha: 1, x: 0, rotationY: 0, duration: .45, ease: 'power3.out' }, at)
                .fromTo(threadPaths[i], { strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, duration: .45, ease: 'power1.inOut' }, at + .18)
                .fromTo(threadDots[i], { opacity: 0 }, { opacity: 1, duration: .08 }, at + .58)
                .fromTo(fields[i], { opacity: 0, y: n(6) }, { opacity: 1, y: 0, duration: .25, ease: 'power2.out' }, at + .56);
        });
        tl.to([...threadPaths, ...threadDots], { opacity: 0, duration: .3 }, 7.6);

        // 3. confirmation by phone or key, then all signatures appear
        tl.fromTo(bars[2], { scaleX: 0 }, { scaleX: 1, duration: 4, ease: 'none' }, 8);
        scene('sign', 8.05, 11.8);
        tl.fromTo(rig, { '--pick': 0 }, { '--pick': 1, duration: .25 }, 9.15)
            .fromTo('.demo-signing', { autoAlpha: 0, y: n(10) }, { autoAlpha: 1, y: 0, duration: .3, ease: 'power2.out' }, 9.45)
            .fromTo(device, { x: n(wide ? 260 : 120), y: n(wide ? 120 : 40), z: 260, rotationY: -78, rotationZ: 14 }, { x: 0, y: 0, z: 90, rotationY: wide ? -20 : -14, rotationZ: 3, duration: 1.2, ease: 'power3.out' }, 8.4)
            .to(device, { autoAlpha: 1, duration: .2, ease: 'none' }, 8.4)
            .to(device, { rotationY: wide ? -12 : -8, duration: 1.4, ease: 'none' }, 9.6)
            .fromTo('.how-key__pass i', { scale: 0 }, { scale: 1, duration: .12, stagger: .09, ease: 'back.out(2)' }, 9.3);
        press('.how-phone__btn', 10.15);
        tl.fromTo('.how-ok', { opacity: 0 }, { opacity: 1, duration: .25 }, 10.35)
            .fromTo('.how-ok .icon', { scale: .3, rotation: -20 }, { scale: 1, rotation: 0, duration: .45, ease: 'back.out(2.2)' }, 10.38)
            .fromTo('.sheet-field path', { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, duration: .55, stagger: .16, ease: 'sine.inOut' }, 10.6)
            .to('.sheet-field path', { opacity: 1, duration: .02, stagger: .16 }, 10.62)
            .to(device, { x: n(wide ? 240 : 130), y: n(70), rotationY: -64, autoAlpha: 0, duration: .6, ease: 'power2.in' }, 11.55);

        // 4. the seal
        tl.fromTo(bars[3], { scaleX: 0 }, { scaleX: 1, duration: 1.9, ease: 'none' }, 12)
            .to(move, { ...front, duration: .9, ease: 'power3.out' }, 11.7)
            .fromTo('.demo-scene--done', { autoAlpha: 0 }, { autoAlpha: 1, duration: .3 }, 12)
            .fromTo('.demo-scene--done > *', { y: n(26), autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .5, stagger: .13, ease: 'power3.out' }, 12.1)
            .fromTo('.sheet-seal__wax', { x: n(wide ? 210 : 80), y: n(wide ? -260 : -110), scale: 2.1, autoAlpha: 0 }, { x: 0, y: 0, scale: 1, duration: .6, ease: 'power3.in' }, 12.2)
            .to('.sheet-seal__wax', { autoAlpha: 1, duration: .15, ease: 'none' }, 12.2)
            .fromTo(sealTurn, { x: 1.5, y: -1.5, z: -1.2 }, { ...REST, duration: .6, ease: 'power2.in' }, 12.2)
            .to(move, { z: front.z - 60, rotationX: -3, duration: .1, ease: 'power1.out' }, 12.8)
            .to(move, { z: front.z, rotationX: front.rotationX, duration: .7, ease: 'elastic.out(1, .4)' }, 12.9)
            .fromTo('.sheet-seal__ring', { scale: .9, opacity: .8 }, { scale: 2.3, opacity: 0, duration: .8, ease: 'power2.out', immediateRender: false }, 12.82)
            .fromTo('.sheet-seal__label', { autoAlpha: 0, scale: .6, xPercent: -50, x: 0 }, { autoAlpha: 1, scale: 1, duration: .35, ease: 'back.out(2)' }, 13)
            .to({}, { duration: .01 }, END - .01);
        return tl;
    }

    const mark = (time) => {
        const active = time < 4 ? 0 : time < 8 ? 1 : 2;
        steps.forEach((step, i) => step.classList.toggle('is-active', i === active));
    };

    // seal hits the paper: the ribbon behind gets the wave
    function waves(tl, ribbon) {
        let before = 0;
        return () => {
            const time = tl.time();
            if (ribbon && before < 12.8 && time >= 12.8) ribbon.waves.push(performance.now() / 1000);
            before = time;
            mark(time);
        };
    }

    const media = gsap.matchMedia();

    /* ------------------------------------------------------------------ */
    /*  Computers                                                          */
    /* ------------------------------------------------------------------ */
    media.add('(min-width: 1024px) and (min-height: 620px)', () => {
        section.classList.add('how--scroll');
        rig.dataset.method = 'egov';
        const HEADER = 70;
        const ribbon = window.__howRibbon || (window.__howRibbon = kit.ribbon({
            canvas: $('.how-ribbon'),
            shade: $('.how-ribbon-shadow'),
            wave: .5,
            threads: [[1.9, .12, .2], [-2.1, .1, .7]],
            steps: 24,
            gap: 28,
            measure() {
                const box = $('.how-light'), w = box.offsetWidth, h = box.offsetHeight, top = h - stage.offsetHeight, s = stage.offsetHeight;
                // continues the ribbon of the hero, goes behind the window and comes out on the other side
                return {
                    w, h, band: Math.min(66, w * .042),
                    points: [[1.14, -.58], [.94, -.5], [.68, -.34], [.68, -.1], [.96, .02], [1.04, .3], [.86, .58], [.5, .5], [.12, .24], [-.03, .36], [0, .6], [.14, .66], [.34, .56]]
                        .map(([x, y]) => [x * w, top + y * s]),
                };
            },
        }));

        const tl = build(true);
        const watch = waves(tl, ribbon);
        ribbon.grow = 0;

        // The sheet comes from beside the heading: the same document as in the hero.
        const sheet = $('.how-sheet'), copy = $('.how-copy');
        const offset = () => {
            const u = rig.offsetWidth / 1160, demo = $('.how-demo').getBoundingClientRect(), text = copy.getBoundingClientRect();
            const rigLeft = demo.left + (demo.width - rig.offsetWidth) / 2, rigTop = demo.top + (demo.height - rig.offsetHeight) / 2;
            const hoverX = rigLeft + (59 + 165 + 690) * u, hoverY = rigTop + (98 + 231 + 26) * u;
            return { x: Math.min(text.right - 230, window.innerWidth * .8) - hoverX, y: text.top + text.height * .5 - hoverY };
        };
        const enter = gsap.timeline({ scrollTrigger: { trigger: copy, start: 'top 75%', endTrigger: track, end: `top ${HEADER}px`, scrub: .5, invalidateOnRefresh: true }, defaults: { ease: 'none' } })
            .fromTo(sheet, { x: () => offset().x, y: () => offset().y, rotationZ: -13, rotationY: 14, scale: 1.12 }, { x: 0, y: 0, rotationZ: 0, rotationY: 0, scale: 1, duration: 1, ease: 'power1.inOut' }, 0)
            .fromTo(app, { rotationX: 42, y: 90, scale: .9, transformOrigin: '50% 0%' }, { rotationX: 0, y: 0, scale: 1, duration: .75, ease: 'power1.out' }, .25)
            .to(ribbon, { grow: .42, duration: 1 }, 0);

        const run = gsap.timeline({
            scrollTrigger: { trigger: track, start: `top ${HEADER}px`, end: 'bottom bottom', scrub: .55, invalidateOnRefresh: true },
        });
        run.fromTo(tl, { time: 0 }, { time: END, duration: 1, ease: 'none', onUpdate: watch, immediateRender: false }, 0)
            .to(ribbon, { grow: 1, scroll: .8, duration: 1, ease: 'none' }, 0);
        tl.time(0);
        mark(0);
        window.DocSignHow = tl; // for tests

        const goto = (time) => {
            const start = track.getBoundingClientRect().top + window.scrollY - HEADER;
            const length = track.offsetHeight - window.innerHeight + HEADER;
            window.scrollTo({ top: start + length * (time / END), behavior: 'smooth' });
        };

        // a new size of the window moves every place in the scene
        let width = rig.offsetWidth;
        const resized = () => {
            if (Math.abs(rig.offsetWidth - width) < 1) return;
            width = rig.offsetWidth;
            const time = tl.time();
            drawThreadsInPlace();
            tl.time(0).invalidate().time(time);
        };
        function drawThreadsInPlace() {
            const old = threads.querySelectorAll('path, circle'), keep = [...old];
            const u = rig.offsetWidth / 1160;
            threads.setAttribute('viewBox', `0 0 ${rig.offsetWidth} ${rig.offsetHeight}`);
            people.forEach((person, i) => {
                const [px, py] = place(person), [fx, fy] = place(fields[i]);
                const x1 = px - person.offsetWidth / 2, x2 = fx + fields[i].offsetWidth * .5, y2 = fy + 10 * u, bend = 90 * u;
                keep[i * 2].setAttribute('d', `M${x1} ${py}C${x1 - bend} ${py} ${x2 + bend} ${y2} ${x2} ${y2}`);
                keep[i * 2 + 1].setAttribute('cx', x2);
                keep[i * 2 + 1].setAttribute('cy', y2);
            });
        }
        window.addEventListener('resize', resized);

        /* Interaction */
        const listeners = [];
        const on = (el, type, fn) => { el.addEventListener(type, fn); listeners.push(() => el.removeEventListener(type, fn)); };
        $$('[data-how-step]').forEach((button) => on(button, 'click', () => goto(SHOW[button.dataset.howStep])));
        $$('[data-how-method]').forEach((method) => on(method, 'click', () => {
            rig.dataset.method = method.dataset.howMethod;
            goto(SHOW[3]);
        }));
        on($('.demo-pick__btn'), 'click', () => goto(SHOW[1]));

        // take the document with the mouse and drop it on the window
        const paper = $('.how-sheet__drag');
        let from = null, moved = 0;
        on(paper, 'pointerdown', (event) => {
            if (event.pointerType !== 'mouse' || tl.time() > 1.3) return;
            event.preventDefault();
            from = [event.clientX, event.clientY];
            moved = 0;
            paper.setPointerCapture(event.pointerId);
            gsap.to(paper, { rotationZ: -6, scale: 1.05, duration: .3 });
        });
        on(paper, 'pointermove', (event) => {
            if (!from) return;
            const x = event.clientX - from[0], y = event.clientY - from[1];
            moved = Math.max(moved, Math.hypot(x, y));
            gsap.to(paper, { x, y, duration: .18, overwrite: 'auto' });
        });
        const drop = (event) => {
            if (!from) return;
            from = null;
            const box = app.getBoundingClientRect();
            const inside = event.clientX > box.left && event.clientX < box.right && event.clientY > box.top && event.clientY < box.bottom;
            gsap.to(paper, { x: 0, y: 0, rotationZ: 0, scale: 1, duration: .7, ease: inside ? 'power2.out' : 'elastic.out(1, .6)', overwrite: true });
            if (inside && moved > 12) goto(SHOW[1]);
        };
        on(paper, 'pointerup', drop);
        on(paper, 'pointercancel', drop);

        // depth: the whole scene and the wax react to the cursor
        if (kit.finePointer) {
            const turnY = gsap.quickTo('.how-tilt', 'rotationY', { duration: 1, ease: 'power3.out' }), turnX = gsap.quickTo('.how-tilt', 'rotationX', { duration: 1, ease: 'power3.out' });
            on(stage, 'pointermove', (event) => {
                const nx = event.clientX / window.innerWidth * 2 - 1, ny = event.clientY / window.innerHeight * 2 - 1;
                turnY(nx * 5);
                turnX(ny * -3.5);
                if (tl.time() > 12.9) gsap.to(sealTurn, { x: REST.x + ny * .5, y: REST.y + nx * .8 + .3, duration: .8, ease: 'power3.out', overwrite: 'auto' });
            });
            on(stage, 'pointerleave', () => { turnY(0); turnX(0); });
        }

        return () => {
            window.removeEventListener('resize', resized);
            listeners.forEach((off) => off());
            enter.kill();
            run.kill();
            tl.revert();
            section.classList.remove('how--scroll');
        };
    });

    /* ------------------------------------------------------------------ */
    /*  Phones, tablets and very low windows                               */
    /* ------------------------------------------------------------------ */
    media.add('(max-width: 1023px), (max-height: 619px)', () => {
        const wide = window.innerWidth > 1023;
        const tl = build(wide);
        tl.fromTo('.how-sheet', { autoAlpha: 0 }, { autoAlpha: 1, duration: .5, ease: 'none' }, 0)
            .fromTo('.demo-scene--upload', { x: 0, opacity: 0 }, { opacity: 1, duration: .4, ease: 'none', immediateRender: false }, 0)
            .to(['.demo-scene--done', '.how-sheet'], { autoAlpha: 0, duration: .35, ease: 'power1.in' }, LOOP - .4)
            .fromTo('.demo-bay__empty', { opacity: 0 }, { opacity: 1, duration: .3, immediateRender: false }, LOOP - .32);
        bars.forEach((bar) => tl.to(bar, { scaleX: 0, duration: .3 }, LOOP - .35));
        tl.repeat(-1).eventCallback('onUpdate', () => mark(tl.time()));

        const seen = new IntersectionObserver(([entry]) => (entry.isIntersecting ? tl.play() : tl.pause()), { threshold: .15 });
        seen.observe($('.how-demo'));

        const clicks = $$('[data-how-step]').map((button) => {
            const fn = () => {
                tl.time([0, 0, 4, 8][button.dataset.howStep]);
                $('.how-demo').scrollIntoView({ behavior: 'smooth', block: 'center' });
            };
            button.addEventListener('click', fn);
            return () => button.removeEventListener('click', fn);
        });
        const methods = $$('[data-how-method]').map((method) => {
            const fn = () => { rig.dataset.method = method.dataset.howMethod; tl.time(8.4); };
            method.addEventListener('click', fn);
            return () => method.removeEventListener('click', fn);
        });
        let width = rig.offsetWidth;
        const resized = () => {
            if (Math.abs(rig.offsetWidth - width) < 1) return;
            width = rig.offsetWidth;
            const time = tl.time();
            tl.time(0).invalidate().time(time);
        };
        window.addEventListener('resize', resized);
        window.DocSignHow = tl; // for tests

        return () => {
            window.removeEventListener('resize', resized);
            seen.disconnect();
            [...clicks, ...methods].forEach((off) => off());
            tl.revert();
        };
    });
})();
