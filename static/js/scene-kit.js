/*
 * Shared parts of the animated scenes:
 *   DocSignKit.ribbon(...)  living satin ribbon on a canvas
 *   DocSignKit.load3D()     real 3D objects (scene3d.js), only where they run fast
 */
(() => {
    'use strict';

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;

    /* ------------------------------------------------------------------ */
    /*  Ribbon                                                             */
    /* ------------------------------------------------------------------ */
    const TINTS = 28; // colour samples across the band, the outer two on each side are spare
    const STOPS = [[0, 24, 8, 62], [.3, 44, 16, 112], [.58, 74, 34, 212], [.8, 112, 80, 232], [.93, 178, 163, 247], [1, 240, 234, 255]];
    const SHADES = Array.from({ length: 256 }, (_, n) => {
        const v = n / 255;
        let i = 1;
        while (i < STOPS.length - 1 && v > STOPS[i][0]) i++;
        const a = STOPS[i - 1], b = STOPS[i], k = (v - a[0]) / (b[0] - a[0]);
        return [1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * k));
    });
    const bump = (distance, width) => Math.exp(-(distance * distance) / (width * width));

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
    // pointed: the start is cut to a point too (the growing end always is)
    // threads: [offset, speed, phase] of the thin light lines beside the ribbon
    function ribbon({ canvas, shade, measure, threads = [], wave = .5, steps = 30, pointed = false, gap = finePointer ? 14 : 32 }) { // phones draw half as often
        const ctx = canvas.getContext('2d'), shadeCtx = shade.getContext('2d');
        const satin = document.createElement('canvas'), satinCtx = satin.getContext('2d');
        const state = { grow: 1, scroll: 0, waves: [], draw, refresh };
        let size = { w: 0, h: 0 }, line = [], pixels = null, d = 1;

        function refresh() {
            size = measure();
            d = Math.min(1.5, window.devicePixelRatio || 1);
            canvas.width = Math.round(size.w * d);
            canvas.height = Math.round(size.h * d);
            shade.width = Math.round(size.w / 9);
            shade.height = Math.round(size.h / 9);
            line = curve(size.points, steps);
            satin.width = line.length;
            satin.height = TINTS;
            pixels = satinCtx.createImageData(line.length, TINTS);
            pixels.data.fill(255);
            state.size = size;
        }

        function draw(time) {
            const n = line.length, end = Math.max(2, Math.ceil((n - 1) * state.grow)), band = size.band;
            const P = [], X = [], Y = [], T = [], G = [];
            const glint = (time * .11) % 1.5 - .25;
            state.waves = state.waves.filter((start) => time - start < 1.5);
            for (let i = 0; i < n; i++) {
                const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
                const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, t = i / n;
                let sway = Math.sin(time * .75 + t * 9) * .17 + Math.sin(time * .46 - t * 5) * .13;
                let light = .3 * bump(t - glint, .055);
                state.waves.forEach((start) => { // the seal sends a wave both ways
                    const age = time - start, hit = bump(Math.abs(t - wave) - age * .6, .05) * (1 - age / 1.5);
                    light += hit * .5;
                    sway += hit * .3;
                });
                const turn = t * 7.6 + .5 + Math.sin(time * .5 + t * 4) * .38 + state.scroll * 2.2;
                const tip = Math.min(1, Math.max(0, (end - i) / 26), pointed ? (i + 1) / 26 : 1); // the growing end is cut to a point
                const w = band * (.72 + .28 * Math.sin(t * 5 + 1)) * (.3 + .7 * Math.abs(Math.cos(turn))) * tip * (2 - tip);
                P[i] = [line[i][0] + nx * sway * band, line[i][1] + ny * sway * band];
                X[i] = nx * w; Y[i] = ny * w; T[i] = turn; G[i] = light;
            }
            ctx.setTransform(d, 0, 0, d, 0, 0);
            ctx.clearRect(0, 0, size.w, size.h);
            ctx.lineCap = 'round';

            // the satin is painted flat (along x across), then bent along the ribbon
            for (let s = 0; s < TINTS; s++) {
                const u = Math.max(-1, Math.min(1, (s - 2) / (TINTS - 5) * 2 - 1));
                for (let i = 0; i < n; i++) {
                    const lit = Math.sin(T[i] * 1.55 + u * 1.15);
                    const v = .4 + .3 * lit + .34 * Math.pow(Math.max(0, lit), 9) + G[i] * (.55 + .45 * lit);
                    pixels.data.set(SHADES[Math.max(0, Math.min(255, Math.round(v * 255)))], (s * n + i) * 4);
                }
            }
            satinCtx.putImageData(pixels, 0, 0);
            const cloth = ctx.createPattern(satin, 'repeat');
            ctx.fillStyle = cloth;
            for (let i = 0; i < end; i++) {
                const k = Math.min(n - 1, i + 2); // overlaps the next step, so no seams show
                const [x, y] = P[i], next = P[Math.min(n - 1, i + 1)];
                const ax = next[0] - x || .01, ay = next[1] - y, bx = X[i] * 2 / (TINTS - 5), by = Y[i] * 2 / (TINTS - 5);
                cloth.setTransform(new DOMMatrix([ax, ay, bx, by,
                    x - ax * (i + .5) - bx * TINTS / 2, y - ay * (i + .5) - by * TINTS / 2]));
                ctx.beginPath();
                ctx.moveTo(x - X[i], y - Y[i]);
                ctx.lineTo(x + X[i], y + Y[i]);
                ctx.lineTo(P[k][0] + X[k], P[k][1] + Y[k]);
                ctx.lineTo(P[k][0] - X[k], P[k][1] - Y[k]);
                ctx.fill();
            }
            // lit edges give the band thickness
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = 'rgba(227, 219, 253, .5)';
            [-1, 1].forEach((side) => {
                ctx.beginPath();
                for (let i = 0; i <= end && i < n; i++) ctx.lineTo(P[i][0] + X[i] * side, P[i][1] + Y[i] * side);
                ctx.stroke();
            });
            shadeCtx.clearRect(0, 0, shade.width, shade.height);
            // tiny and stretched, so it is soft by itself: a css blur over a moving canvas is slow
            if ('filter' in shadeCtx) {
                shadeCtx.filter = 'blur(2.2px)';
                shadeCtx.drawImage(canvas, 0, 0, shade.width, shade.height);
            } else { // Safari
                shadeCtx.globalAlpha = .34;
                [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].forEach(([x, y]) => shadeCtx.drawImage(canvas, x, y, shade.width, shade.height));
            }
            shadeCtx.globalAlpha = 1;
            // the shadow is moved aside, so its left end fades out instead of being cut
            const fade = shadeCtx.createLinearGradient(0, 0, 9, 0);
            fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
            fade.addColorStop(1, '#000');
            shadeCtx.globalCompositeOperation = 'destination-in';
            shadeCtx.fillStyle = fade;
            shadeCtx.fillRect(0, 0, shade.width, shade.height);
            shadeCtx.globalCompositeOperation = 'source-over';

            // thin light lines that fly along the ribbon
            // (stacked layout: only the inner one, the outer ones would cross the text above)
            threads.filter(([offset]) => window.innerWidth > 1023 || offset < 0).forEach(([offset, speed, phase]) => {
                const at = (i) => {
                    const t = i / n, k = offset * (.62 + .38 * Math.sin(t * 6 + time * .5 + phase * 9));
                    return [P[i][0] + X[i] * k, P[i][1] + Y[i] * k];
                };
                ctx.lineWidth = 1;
                ctx.strokeStyle = 'rgba(95, 58, 226, .2)';
                ctx.beginPath();
                for (let i = 0; i < end; i += 2) ctx.lineTo(...at(i));
                ctx.stroke();
                const head = ((time * speed + phase) % 1.35 - .15) * n, tail = n * .15;
                for (let i = Math.max(0, Math.floor(head - tail)); i < Math.min(end - 2, head); i += 2) {
                    const k = 1 - (head - i) / tail, a = at(i), b = at(i + 2);
                    [[7, `rgba(255, 138, 115, ${.16 * k})`], [2, `rgba(238, 106, 85, ${.9 * k})`]].forEach(([width, stroke]) => {
                        ctx.lineWidth = width;
                        ctx.strokeStyle = stroke;
                        ctx.beginPath();
                        ctx.moveTo(...a);
                        ctx.lineTo(...b);
                        ctx.stroke();
                    });
                }
            });
        }

        refresh();
        draw(0);
        let last = 0, running = false, sleepy = 0;
        new ResizeObserver(() => {
            const next = measure();
            if (Math.abs(next.w - size.w) < 1 && Math.abs(next.h - size.h) < 1) return;
            refresh();
            draw(running ? last / 1000 : 0);
        }).observe(canvas.parentElement);
        if (window.gsap && !reduced) {
            const frame = (ms) => {
                if (!running) return;
                if (ms - last > gap) { last = ms; draw(ms / 1000); }
                sleepy = window.requestAnimationFrame(frame);
            };
            new IntersectionObserver(([entry]) => { // costs nothing off screen
                running = entry.isIntersecting;
                window.cancelAnimationFrame(sleepy);
                if (running) sleepy = window.requestAnimationFrame(frame);
            }).observe(canvas);
        }
        return state;
    }

    /* ------------------------------------------------------------------ */
    /*  Real 3D                                                            */
    /* ------------------------------------------------------------------ */
    // Phones, slow graphics, "save data" and reduced motion keep the ready-made pictures of the same objects.
    function can3D() {
        if (reduced || !finePointer || !window.gsap || (navigator.connection && navigator.connection.saveData)) return false;
        try {
            return !!document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
        } catch (error) {
            return false;
        }
    }
    let promise = null;
    function load3D() {
        promise = promise || new Promise((resolve, reject) => {
            if (!can3D()) { reject(new Error('3D is off')); return; }
            const start = () => (window.requestIdleCallback || window.setTimeout)(() => {
                const script = document.createElement('script');
                script.src = '/static/js/scene3d.js';
                script.onload = () => resolve(window.DocSign3D);
                script.onerror = reject;
                document.head.append(script);
            });
            if (document.readyState === 'complete') start();
            else window.addEventListener('load', start, { once: true });
        });
        return promise;
    }

    // the objects are prepared one by one in spare moments, so the page never stutters
    let queue = Promise.resolve();
    const nextIdle = (lib) => {
        queue = queue.then(() => new Promise((done) => (window.requestIdleCallback || window.setTimeout)(done, { timeout: 1500 })));
        return queue.then(() => lib);
    };

    // Swaps a picture for the live object as soon as it is ready. Returns its angles, usable at once.
    function object3D(holder, kind) {
        const image = holder.querySelector('img');
        const turn = { x: 0, y: 0, z: 0, roll: 0 };
        load3D().then(nextIdle).then((lib) => {
            const canvas = document.createElement('canvas');
            image.after(canvas);
            const live = lib.mount(canvas, kind);
            let seen = false;
            new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }, { rootMargin: '120px' }).observe(holder);
            const draw = () => { Object.assign(live.turn, turn); live.draw(); };
            draw();
            image.style.opacity = 0;
            window.gsap.ticker.add(() => { if (seen) draw(); });
        }).catch(() => {});
        return turn;
    }

    window.DocSignKit = { ribbon, object3D, reduced, finePointer };
})();
