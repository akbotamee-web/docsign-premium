/*
 * Shared parts of the animated scenes. The rule: nothing works while nothing changes.
 *   DocSignKit.ribbon(...)   satin ribbon on a canvas: it is drawn while it grows, then stays as a finished picture
 *   DocSignKit.object3D(...) real 3D objects (scene3d.js), only where they run fast
 *   DocSignKit.once(...)     runs something once, when an element comes on screen
 *   DocSignKit.onCalm(...)   "reduce motion" was switched on while the page is open
 */
(() => {
    'use strict';

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = calm.matches;
    const finePointer = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;

    /* ------------------------------------------------------------------ */
    /*  Once on screen                                                     */
    /* ------------------------------------------------------------------ */
    // One observer for each height of the screen (share: 0 top, 1 bottom) instead of a scroll handler for each element.
    // The area reaches far above the screen, so a jump down the page shows everything it has passed.
    const eyes = new Map();
    function once(el, share, run) {
        if (!('IntersectionObserver' in window)) { run(); return; }
        if (!eyes.has(share)) {
            const jobs = new Map();
            const fire = (target) => { const job = jobs.get(target); jobs.delete(target); eye.unobserve(target); if (job) job(); };
            const eye = new IntersectionObserver((entries) => entries.forEach((entry) => entry.isIntersecting && fire(entry.target)),
                { rootMargin: `9999999px 0px ${Math.round((share - 1) * 100)}% 0px` });
            eyes.set(share, { eye, jobs, fire });
        }
        const { eye, jobs } = eyes.get(share);
        jobs.set(el, run);
        eye.observe(el);
    }

    /* ------------------------------------------------------------------ */
    /*  "Reduce motion" switched on while the page is open                 */
    /* ------------------------------------------------------------------ */
    const finishers = [];
    const onCalm = (finish) => finishers.push(finish);
    calm.addEventListener('change', () => {
        document.documentElement.classList.toggle('reduced-motion', calm.matches);
        const { gsap, ScrollTrigger } = window;
        if (!calm.matches || !gsap || !ScrollTrigger) return;
        finishers.forEach((finish) => finish()); // scenes with their own finished state
        eyes.forEach(({ jobs, fire }) => [...jobs.keys()].forEach(fire));
        ScrollTrigger.getAll().forEach((trigger) => {
            const { animation, vars } = trigger;
            if (vars.onEnter) vars.onEnter(trigger);
            trigger.kill();
            if (animation) animation.progress(1);
        });
        gsap.globalTimeline.getChildren(false).forEach((part) => { if (!part.paused()) part.progress(1); });
    });

    /* ------------------------------------------------------------------ */
    /*  Ribbon                                                             */
    /* ------------------------------------------------------------------ */
    const TINTS = 28; // colour samples across the band, the outer two on each side are spare
    const FINE = 3; // the picture is painted once, so it can have three times as many steps as the moving one had
    const TIP = 26 * FINE; // steps in the pointed end
    const STOPS = [[0, 24, 8, 62], [.3, 44, 16, 112], [.58, 74, 34, 212], [.8, 112, 80, 232], [.93, 178, 163, 247], [1, 240, 234, 255]];
    const SHADES = Array.from({ length: 256 }, (_, n) => {
        const v = n / 255;
        let i = 1;
        while (i < STOPS.length - 1 && v > STOPS[i][0]) i++;
        const a = STOPS[i - 1], b = STOPS[i], k = (v - a[0]) / (b[0] - a[0]);
        return [1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * k));
    });

    function curve(points, steps) {
        const out = [];
        for (let i = 0; i < points.length - 1; i++) {
            const p = [points[i - 1] || points[i], points[i], points[i + 1], points[i + 2] || points[i + 1]];
            for (let k = 0; k < steps; k++) {
                const t = k / steps;
                out.push([0, 1].map((n) => .5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * t
                    + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * t * t
                    + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * t * t * t)));
            }
        }
        // evens out the bends at the joints, otherwise the edges and light lines get corners there
        const reach = Math.round(steps * .3);
        for (let pass = 0; pass < 3; pass++) {
            const src = out.map((point) => point.slice());
            for (let i = 1; i < out.length - 1; i++) {
                const m = Math.min(reach, i, out.length - 1 - i);
                [0, 1].forEach((n) => {
                    let sum = 0;
                    for (let k = -m; k <= m; k++) sum += src[i + k][n];
                    out[i][n] = sum / (2 * m + 1);
                });
            }
        }
        return out;
    }

    // canvas: where to draw; shade: small blurred copy used as its shadow
    // measure(): { w, h, band, points } in css pixels of the canvas
    // twist: how far the band is turned; pointed: the start is cut to a point too (the growing end always is)
    // threads: [offset, phase, spark] of the thin light lines beside the ribbon; spark: where the coral light rests, 0..1
    // hidden: nothing is drawn (or counted) until it starts to grow
    function ribbon({ canvas, shade, measure, threads = [], wave = .5, steps = 30, twist = 0, pointed = false, hidden = false }) {
        const ctx = canvas.getContext('2d'), shadeCtx = shade.getContext('2d');
        const body = document.createElement('canvas'), bodyCtx = body.getContext('2d'); // the finished part of a growing ribbon
        let grow = hidden ? 0 : 1, size = null, d = 1, n = 0, P = [], X = [], Y = [], cloth = null;
        let shown = 0, laid = 0, frame = 0, asked = false, castAt = 0, castLater = 0;

        // the shape and the colours are worked out once for a size of the window
        function refresh() {
            size = measure();
            d = Math.min(1.5, window.devicePixelRatio || 1);
            canvas.width = Math.round(size.w * d);
            canvas.height = Math.round(size.h * d);
            shade.width = Math.round(size.w / 9);
            shade.height = Math.round(size.h / 9);
            const line = curve(size.points, steps * FINE), T = [];
            n = line.length;
            P = []; X = []; Y = [];
            for (let i = 0; i < n; i++) {
                const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], t = i / n;
                const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
                const sway = (Math.sin(t * 9) * .17 - Math.sin(t * 5) * .13) * size.band;
                const start = pointed ? Math.min(1, (i + 1) / TIP) : 1;
                T[i] = t * 7.6 + .5 + Math.sin(t * 4) * .38 + twist;
                const w = size.band * (.72 + .28 * Math.sin(t * 5 + 1)) * (.3 + .7 * Math.abs(Math.cos(T[i]))) * start * (2 - start);
                P[i] = [line[i][0] + nx * sway, line[i][1] + ny * sway];
                X[i] = nx * w; Y[i] = ny * w;
            }
            // the satin is painted flat (along x across), then bent along the ribbon
            const satin = document.createElement('canvas'), satinCtx = satin.getContext('2d');
            satin.width = n;
            satin.height = TINTS;
            const pixels = satinCtx.createImageData(n, TINTS);
            pixels.data.fill(255);
            for (let s = 0; s < TINTS; s++) {
                const u = Math.max(-1, Math.min(1, (s - 2) / (TINTS - 5) * 2 - 1));
                for (let i = 0; i < n; i++) {
                    const lit = Math.sin(T[i] * 1.55 + u * 1.15);
                    const v = .4 + .3 * lit + .34 * Math.pow(Math.max(0, lit), 9);
                    pixels.data.set(SHADES[Math.max(0, Math.min(255, Math.round(v * 255)))], (s * n + i) * 4);
                }
            }
            satinCtx.putImageData(pixels, 0, 0);
            cloth = ctx.createPattern(satin, 'repeat');
            shown = laid = 0;
        }

        // how wide the band is at step i while it ends at `end`
        const taper = (i, end) => { const k = Math.min(1, Math.max(0, (end - i) / TIP)); return k * (2 - k); };

        function lay(target, from, to, end) {
            target.setTransform(d, 0, 0, d, 0, 0);
            target.fillStyle = cloth;
            for (let i = from; i < to; i++) {
                const k = Math.min(n - 1, i + 1 + FINE); // overlaps the next steps, so no seams show
                const a = taper(i, end), b = taper(k, end), x1 = X[i] * a, y1 = Y[i] * a, x2 = X[k] * b, y2 = Y[k] * b;
                const [x, y] = P[i], next = P[Math.min(n - 1, i + 1)];
                const ax = next[0] - x || .01, ay = next[1] - y, bx = x1 * 2 / (TINTS - 5), by = y1 * 2 / (TINTS - 5);
                cloth.setTransform(new DOMMatrix([ax, ay, bx, by,
                    x - ax * (i + .5) - bx * TINTS / 2, y - ay * (i + .5) - by * TINTS / 2]));
                target.beginPath();
                target.moveTo(x - x1, y - y1);
                target.lineTo(x + x1, y + y1);
                target.lineTo(P[k][0] + x2, P[k][1] + y2);
                target.lineTo(P[k][0] - x2, P[k][1] - y2);
                target.fill();
            }
        }

        // lit edges give the band thickness, thin light lines go beside it
        // area: [left, top, right, bottom] in css pixels, only what crosses it is drawn
        function trim(end, area) {
            const along = (at, from, to, step) => {
                let before = null, inside = false; // the last point, and whether its line is being drawn
                ctx.beginPath();
                for (let i = from; i <= to && i < n; i += step) {
                    const w = at(i) * taper(i, end), x = P[i][0] + X[i] * w, y = P[i][1] + Y[i] * w;
                    const near = !area || (x > area[0] - 12 && x < area[2] + 12 && y > area[1] - 12 && y < area[3] + 12);
                    if (near && !inside && before) ctx.moveTo(before[0], before[1]);
                    if (near || inside) ctx.lineTo(x, y);
                    before = [x, y];
                    inside = near;
                }
                ctx.stroke();
            };
            ctx.lineCap = 'round';
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = 'rgba(227, 219, 253, .5)';
            [-1, 1].forEach((side) => along(() => side, 0, end, 1));
            // (stacked layout: only the inner line, the outer ones would cross the text above)
            threads.filter(([offset]) => window.innerWidth > 1023 || offset < 0).forEach(([offset, phase, spark]) => {
                const at = (i) => offset * (.62 + .38 * Math.sin(i / n * 6 + phase * 9));
                ctx.lineWidth = 1;
                ctx.strokeStyle = 'rgba(95, 58, 226, .2)';
                along(at, 0, end - 1, 2);
                // a spark of coral on the line
                const head = Math.floor((spark || 0) * n), piece = Math.max(2, Math.round(n * .025));
                ctx.lineCap = 'butt';
                for (let p = 0; p < 6; p++) {
                    const to = Math.min(end - 2, head - p * piece), from = Math.max(0, head - (p + 1) * piece);
                    if (to <= from) continue;
                    [[7, `rgba(255, 138, 115, ${.15 * (1 - p / 6)})`], [2, `rgba(238, 106, 85, ${.85 * (1 - p / 6)})`]].forEach(([width, stroke]) => {
                        ctx.lineWidth = width;
                        ctx.strokeStyle = stroke;
                        along(at, from, to, 1);
                    });
                }
                ctx.lineCap = 'round';
            });
        }

        // tiny and stretched, so it is soft by itself: a css blur of a canvas is slow
        function cast() {
            shadeCtx.clearRect(0, 0, shade.width, shade.height);
            if ('filter' in shadeCtx) {
                shadeCtx.filter = 'blur(2.2px)';
                shadeCtx.drawImage(canvas, 0, 0, shade.width, shade.height);
                shadeCtx.filter = 'none';
            } else { // Safari
                shadeCtx.globalAlpha = .34;
                [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].forEach(([x, y]) => shadeCtx.drawImage(canvas, x, y, shade.width, shade.height));
                shadeCtx.globalAlpha = 1;
            }
            // the shadow is moved aside, so its left end fades out instead of being cut
            const fade = shadeCtx.createLinearGradient(0, 0, 9, 0);
            fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
            fade.addColorStop(1, '#000');
            shadeCtx.globalCompositeOperation = 'destination-in';
            shadeCtx.fillStyle = fade;
            shadeCtx.fillRect(0, 0, shade.width, shade.height);
            shadeCtx.globalCompositeOperation = 'source-over';
        }

        // the shadow is soft, so while the ribbon grows it may be a moment late: each cast copies the whole canvas
        function castSoon(now) {
            window.clearTimeout(castLater);
            if (now || performance.now() - castAt > 140) { castAt = performance.now(); cast(); } else castLater = window.setTimeout(() => castSoon(true), 150);
        }

        const clear = () => { ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, size.w, size.h); };
        const copy = (on) => { body.width = on ? canvas.width : 0; body.height = on ? canvas.height : 0; }; // memory only while it is needed

        // The part of the canvas that changes when the end moves from one step to another: the pointed end, before and after.
        function changed(from, to) {
            const area = [Infinity, Infinity, -Infinity, -Infinity];
            for (let i = Math.max(0, from - TIP - 4); i < Math.min(n, to + FINE + 2); i++) {
                const wx = Math.abs(X[i]) * 2.6 + 10, wy = Math.abs(Y[i]) * 2.6 + 10, [x, y] = P[i];
                area[0] = Math.min(area[0], x - wx); area[1] = Math.min(area[1], y - wy);
                area[2] = Math.max(area[2], x + wx); area[3] = Math.max(area[3], y + wy);
            }
            const px = [Math.floor(area[0] * d), Math.floor(area[1] * d), Math.ceil(area[2] * d), Math.ceil(area[3] * d)];
            return [Math.max(0, px[0]), Math.max(0, px[1]), Math.min(canvas.width, px[2]), Math.min(canvas.height, px[3])];
        }

        // While the ribbon grows, only its new steps and the pointed end are painted: the rest stays as it is.
        const flat = () => !canvas.width || !canvas.height || !shade.width || !shade.height; // not laid out yet: nothing to draw on
        function paint() {
            if (!n || flat()) refresh();
            if (flat()) return;
            const end = Math.max(2, Math.ceil((n - 1) * grow));
            if (end === shown) return;
            const done = end >= n - 1;
            if (done && !laid) { clear(); lay(ctx, 0, end, end); trim(end); } else {
                if (!laid) copy(true);
                const solid = Math.max(laid, end - TIP), [l, t, r, b] = changed(shown, end), w = r - l, h = b - t;
                lay(bodyCtx, laid, solid, Infinity);
                laid = solid;
                if (w > 0 && h > 0) {
                    ctx.save();
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.beginPath();
                    ctx.rect(l, t, w, h);
                    ctx.clip();
                    ctx.clearRect(l, t, w, h);
                    ctx.drawImage(body, l, t, w, h, l, t, w, h);
                    lay(ctx, solid, end, end);
                    trim(end, [l / d, t / d, r / d, b / d]);
                    ctx.restore();
                }
            }
            castSoon(done);
            if (done) { copy(false); laid = 0; }
            shown = end;
        }

        // GSAP moves `grow`, by time or by the scroll. A grown part stays: scrolling back does not redraw it.
        function setGrow(value) {
            const next = Math.min(1, value);
            if (next <= grow) return;
            grow = next;
            if (!asked) { asked = true; window.requestAnimationFrame(() => { asked = false; paint(); }); }
        }

        // the seal sends one wave of light both ways
        function hit() {
            if (grow < 1 || shown < n - 1 || calm.matches) return;
            window.cancelAnimationFrame(frame);
            if (!body.width) { copy(true); bodyCtx.drawImage(canvas, 0, 0); }
            let from = 0;
            const go = (now) => {
                from = from || now;
                const age = (now - from) / 1000;
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(body, 0, 0);
                if (age > 1.2) { copy(false); return; }
                ctx.setTransform(d, 0, 0, d, 0, 0);
                [-1, 1].forEach((way) => {
                    const at = Math.round((wave + way * age * .6) * n), half = Math.round(n * .07), a = Math.max(0, at - half), b = Math.min(n - 1, at + half);
                    if (b - a < 4) return;
                    const shine = ctx.createLinearGradient(...P[a], ...P[b]);
                    [[0, 0], [.5, .6 * (1 - age / 1.2)], [1, 0]].forEach(([stop, light]) => shine.addColorStop(stop, `rgba(243, 238, 255, ${light})`));
                    ctx.fillStyle = shine;
                    ctx.beginPath();
                    for (let i = a; i <= b; i++) ctx.lineTo(P[i][0] + X[i], P[i][1] + Y[i]);
                    for (let i = b; i >= a; i--) ctx.lineTo(P[i][0] - X[i], P[i][1] - Y[i]);
                    ctx.fill();
                });
                frame = window.requestAnimationFrame(go);
            };
            frame = window.requestAnimationFrame(go);
        }

        if (!hidden) paint();
        new ResizeObserver(() => {
            if (!n) return;
            const next = measure();
            if (Math.abs(next.w - size.w) < 1 && Math.abs(next.h - size.h) < 1) return;
            window.cancelAnimationFrame(frame);
            window.clearTimeout(castLater);
            copy(false);
            refresh();
            paint();
        }).observe(canvas.parentElement);
        onCalm(() => setGrow(1));
        return { get grow() { return grow; }, set grow(value) { setGrow(value); }, hit };
    }

    /* ------------------------------------------------------------------ */
    /*  Real 3D                                                            */
    /* ------------------------------------------------------------------ */
    // Phones, slow graphics, "save data" and reduced motion keep the ready-made pictures of the same objects.
    // Everything heavy happens in a worker: the page neither waits for the graphics card nor stops while the objects are prepared.
    const can3D = !reduced && finePointer && Boolean(window.gsap && window.Worker && window.OffscreenCanvas && window.ImageBitmapRenderingContext)
        && !(navigator.connection && navigator.connection.saveData);
    const objects = [];
    let worker = null;
    function stop3D() {
        worker.terminate();
        worker = null;
        objects.forEach((object) => object.drop());
    }
    // The first screen calls this when its opening is over; pages without it start by themselves.
    let started = false;
    function start3D() {
        if (started || !objects.length) return;
        started = true;
        // The first preparation holds the graphics card for a moment, so it waits until the page and the mouse stand still.
        let timer = 0;
        const signs = ['scroll', 'pointermove', 'wheel'];
        const wait = () => { window.clearTimeout(timer); timer = window.setTimeout(go, 450); };
        const go = () => {
            signs.forEach((sign) => window.removeEventListener(sign, wait));
            worker = new Worker('/static/js/scene3d.js');
            worker.onmessage = ({ data }) => { if (data.failed) stop3D(); else objects[data.id].show(data.bitmap); };
            worker.onerror = stop3D;
        };
        signs.forEach((sign) => window.addEventListener(sign, wait, { passive: true }));
        wait();
    }
    if (!document.querySelector('.hero-stage')) window.addEventListener('load', start3D, { once: true });

    // Swaps a picture for the live object as soon as it is ready. Returns its angles, usable at once.
    function object3D(holder, kind) {
        const turn = { x: 0, y: 0, z: 0, roll: 0 };
        if (!can3D) return turn;
        const image = holder.querySelector('img'), canvas = document.createElement('canvas'), id = objects.length;
        let screen = null, seen = false, busy = false, asked = '';
        objects.push({
            show(bitmap) {
                if (!screen) {
                    canvas.width = bitmap.width;
                    canvas.height = bitmap.height;
                    screen = canvas.getContext('bitmaprenderer');
                    image.after(canvas);
                    image.style.opacity = 0;
                }
                screen.transferFromImageBitmap(bitmap);
                busy = false;
            },
            drop() { canvas.remove(); image.style.opacity = ''; },
        });
        new IntersectionObserver((entries) => { seen = entries[entries.length - 1].isIntersecting; }, { rootMargin: '120px' }).observe(holder);
        window.gsap.ticker.add(() => {
            if (!worker || !seen || busy) return;
            const angles = [turn.x, turn.y, turn.z, turn.roll].map((v) => Number(v.toFixed(3))), key = angles.join();
            if (key === asked) return;
            asked = key;
            busy = true;
            worker.postMessage({ id, kind, turn: angles });
        });
        return turn;
    }

    // the browser moves simple things with the scroll by itself, without scripts (end of docsign.css)
    const scrollInCss = Boolean(window.CSS && CSS.supports('animation-timeline: view()'));

    window.DocSignKit = { ribbon, object3D, start3D, once, onCalm, scrollInCss, reduced, finePointer };
})();
