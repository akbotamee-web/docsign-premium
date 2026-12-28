/* DocSign Premium — landing interactions (navigation, GSAP motion, tabs, FAQ, toasts).
   Auth and payment logic live in main.js / egovmobile_auth.js / tariff_payment.js. */
(function () {
    'use strict';

    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasGSAP = Boolean(window.gsap && window.ScrollTrigger && !reduceMotion);

    if (window.gsap && window.ScrollTrigger) {
        window.gsap.registerPlugin(window.ScrollTrigger);
    }

    /* ------------------------------------------------------------------ */
    /*  Toasts + global UI helpers                                         */
    /* ------------------------------------------------------------------ */
    let toastHost = null;
    function toast(message, type = 'info', timeout = 5200) {
        if (!message) return;
        if (!toastHost) {
            toastHost = document.createElement('div');
            toastHost.className = 'toast-host';
            toastHost.setAttribute('aria-live', 'polite');
            toastHost.setAttribute('aria-atomic', 'false');
            document.body.appendChild(toastHost);
        }
        const el = document.createElement('div');
        el.className = `toast toast--${type}`;
        el.setAttribute('role', type === 'error' ? 'alert' : 'status');
        const icon = type === 'success'
            ? '<svg class="icon" aria-hidden="true"><use href="#i-check-circle"></use></svg>'
            : type === 'error'
                ? '<svg class="icon" aria-hidden="true"><use href="#i-alert"></use></svg>'
                : '<svg class="icon" aria-hidden="true"><use href="#i-shield"></use></svg>';
        el.innerHTML = `${icon}<span class="toast-text"></span><button type="button" class="toast-close" aria-label="Закрыть уведомление">&times;</button>`;
        el.querySelector('.toast-text').textContent = message;
        const remove = () => {
            el.classList.add('is-leaving');
            window.setTimeout(() => el.remove(), 260);
        };
        el.querySelector('.toast-close').addEventListener('click', remove);
        toastHost.appendChild(el);
        window.setTimeout(remove, timeout);
    }

    window.DocSignUI = Object.assign(window.DocSignUI || {}, { toast });

    document.addEventListener('docsign:toast', (event) => {
        const detail = event.detail || {};
        toast(detail.message, detail.type || 'info');
    });

    /* ------------------------------------------------------------------ */
    /*  Header: scroll state, progress, mobile menu, scroll spy            */
    /* ------------------------------------------------------------------ */
    function initHeader() {
        const header = document.querySelector('[data-header]');
        const progress = document.querySelector('[data-scroll-progress]');
        const nav = document.getElementById('mobileNav');
        const toggle = document.getElementById('navToggle');

        let ticking = false;
        const sections = Array.from(document.querySelectorAll('[data-spy]'));
        const spyLinks = Array.from(document.querySelectorAll('[data-spy-link]'));

        const updateOnScroll = () => {
            const y = window.scrollY || window.pageYOffset;
            if (header) header.classList.toggle('is-scrolled', y > 18);

            if (progress) {
                const max = document.documentElement.scrollHeight - window.innerHeight;
                const ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
                progress.style.transform = `scaleX(${ratio})`;
            }

            if (sections.length && spyLinks.length) {
                const anchor = y + Math.min(window.innerHeight * 0.36, 300);
                let current = '';
                sections.forEach((section) => {
                    if (section.offsetTop <= anchor) current = section.id;
                });
                if (y < 120) current = '';
                spyLinks.forEach((link) => {
                    const active = current && link.getAttribute('href') === `#${current}`;
                    link.classList.toggle('is-active', Boolean(active));
                    if (active) link.setAttribute('aria-current', 'location');
                    else link.removeAttribute('aria-current');
                });
            }
            ticking = false;
        };

        const requestUpdate = () => {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(updateOnScroll);
        };

        window.addEventListener('scroll', requestUpdate, { passive: true });
        window.addEventListener('resize', requestUpdate);
        updateOnScroll();

        const closeMenu = () => {
            if (!nav || !toggle) return;
            nav.classList.remove('is-open');
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-label', 'Открыть меню');
            document.body.classList.remove('nav-open');
            window.setTimeout(() => { if (!nav.classList.contains('is-open')) nav.hidden = true; }, 240);
        };

        const openMenu = () => {
            if (!nav || !toggle) return;
            nav.hidden = false;
            window.requestAnimationFrame(() => nav.classList.add('is-open'));
            toggle.setAttribute('aria-expanded', 'true');
            toggle.setAttribute('aria-label', 'Закрыть меню');
            document.body.classList.add('nav-open');
        };

        if (toggle && nav) {
            toggle.addEventListener('click', () => {
                if (nav.classList.contains('is-open')) closeMenu();
                else openMenu();
            });
            nav.addEventListener('click', (event) => {
                if (event.target.closest('a, button[data-nav-close]')) closeMenu();
            });
            document.addEventListener('keydown', (event) => {
                if (event.key === 'Escape' && nav.classList.contains('is-open')) {
                    closeMenu();
                    toggle.focus();
                }
            });
            window.addEventListener('resize', () => {
                if (window.innerWidth >= 1024) closeMenu();
            });
        }

        // Close the mobile menu before a modal opens, so the body scroll lock stays clean.
        document.querySelectorAll('[data-bs-toggle="modal"]').forEach((trigger) => {
            trigger.addEventListener('click', () => closeMenu());
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Scroll motion (the hero has its own file, hero-scene.js)           */
    /* ------------------------------------------------------------------ */
    function initScrollMotion() {
        if (reduceMotion) {
            document.querySelectorAll('animateMotion').forEach((node) => node.remove());
            return;
        }

        if (!hasGSAP) return;

        const gsap = window.gsap;
        root.classList.add('motion-ready');

        // Scroll-linked soft parallax (desktop and tablet only).
        const parallaxMQ = window.matchMedia('(min-width: 768px)');
        const parallaxItems = gsap.utils.toArray('[data-parallax-y]');
        if (parallaxMQ.matches && parallaxItems.length) {
            parallaxItems.forEach((el) => {
                const amount = parseFloat(el.dataset.parallaxY) || 40;
                gsap.fromTo(el, { y: 0 }, {
                    y: amount,
                    ease: 'none',
                    scrollTrigger: {
                        trigger: el.closest('section') || el,
                        start: 'top bottom',
                        end: 'bottom top',
                        scrub: 0.6,
                    },
                });
            });
        }

        // Scroll reveals: children of [data-stagger] animate together.
        const bound = new Set();
        gsap.utils.toArray('[data-stagger]').forEach((group) => {
            const items = Array.from(group.querySelectorAll(':scope > [data-reveal]'));
            if (!items.length) return;
            items.forEach((item) => bound.add(item));
            gsap.set(items, { y: 36, autoAlpha: 0 });
            window.ScrollTrigger.create({
                trigger: group,
                start: group.closest('.hero') ? 'top 99%' : 'top 84%',
                once: true,
                onEnter: () => gsap.to(items, { y: 0, autoAlpha: 1, duration: 0.85, stagger: 0.1, ease: 'power3.out', clearProps: 'transform' }),
            });
        });

        gsap.utils.toArray('[data-reveal]').forEach((el) => {
            if (bound.has(el) || el.dataset.reveal === 'own') return; // 'own': the scene of the section shows it
            gsap.set(el, { y: 32, autoAlpha: 0 });
            window.ScrollTrigger.create({
                trigger: el,
                start: el.closest('.hero') ? 'top 99%' : 'top 88%',
                once: true,
                onEnter: () => gsap.to(el, { y: 0, autoAlpha: 1, duration: 0.85, ease: 'power3.out', clearProps: 'transform' }),
            });
        });

        // Counters (hero trust stat and benefits).
        gsap.utils.toArray('[data-count]').forEach((el) => {
            const target = Number(el.dataset.count);
            if (!Number.isFinite(target)) return;
            const obj = { value: 0 };
            const suffix = el.dataset.suffix || '';
            const prefix = el.dataset.prefix || '';
            const format = (value) => `${prefix}${Math.round(value).toLocaleString('ru-RU')}${suffix}`;
            el.textContent = format(0);
            window.ScrollTrigger.create({
                trigger: el,
                start: 'top 88%',
                once: true,
                onEnter: () => gsap.to(obj, {
                    value: target,
                    duration: 1.6,
                    ease: 'power2.out',
                    onUpdate: () => { el.textContent = format(obj.value); },
                }),
            });
        });

        // Refresh once fonts/assets settle so trigger positions are accurate.
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => window.ScrollTrigger.refresh());
        }
        window.addEventListener('load', () => window.ScrollTrigger.refresh(), { once: true });
    }

    function initFallbackReveal() {
        if (hasGSAP) return;
        root.classList.add('reveal-fallback');
        const targets = document.querySelectorAll('[data-reveal], .hero-anim, .hero-stage');
        if (!('IntersectionObserver' in window)) {
            targets.forEach((el) => el.classList.add('is-in'));
            return;
        }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                entry.target.classList.add('is-in');
                io.unobserve(entry.target);
            });
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
        targets.forEach((el) => io.observe(el));
    }

    /* ------------------------------------------------------------------ */
    /*  Hover glow for cards                                               */
    /* ------------------------------------------------------------------ */
    function initGlowCards() {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        document.querySelectorAll('.glow-card').forEach((card) => {
            card.addEventListener('pointermove', (event) => {
                const rect = card.getBoundingClientRect();
                card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
                card.style.setProperty('--my', `${event.clientY - rect.top}px`);
            });
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Feature tabs                                                       */
    /* ------------------------------------------------------------------ */
    function initFeatureTabs() {
        const tablist = document.querySelector('[role="tablist"][data-feature-tabs]');
        if (!tablist) return;
        const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
        const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls'))).filter(Boolean);

        const activate = (nextTab, focus = false) => {
            const from = panels.find((panel) => !panel.hidden);
            const to = document.getElementById(nextTab.getAttribute('aria-controls'));
            // the page turn (sections-scene.js) needs the old page while it is still on screen
            if (from && to && from !== to) tablist.dispatchEvent(new CustomEvent('docsign:turn', { detail: { from, to, tab: nextTab } }));
            tabs.forEach((tab) => {
                const selected = tab === nextTab;
                tab.classList.toggle('is-active', selected);
                tab.setAttribute('aria-selected', selected ? 'true' : 'false');
                tab.tabIndex = selected ? 0 : -1;
                const panel = document.getElementById(tab.getAttribute('aria-controls'));
                if (panel) {
                    panel.hidden = !selected;
                    panel.classList.toggle('is-active', selected);
                }
            });
            if (focus) nextTab.focus();
            if (from && to && from !== to) tablist.dispatchEvent(new CustomEvent('docsign:turned', { detail: { to } }));
        };
        window.DocSignUI.openTab = activate;

        tabs.forEach((tab) => {
            tab.addEventListener('click', () => activate(tab));
            tab.addEventListener('keydown', (event) => {
                const index = tabs.indexOf(tab);
                let next = null;
                if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
                else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
                else if (event.key === 'Home') next = tabs[0];
                else if (event.key === 'End') next = tabs[tabs.length - 1];
                if (next) {
                    event.preventDefault();
                    activate(next, true);
                }
            });
        });

        // Ensure initial state is consistent even if markup changes later.
        const initial = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
        if (initial) activate(initial);
    }

    /* ------------------------------------------------------------------ */
    /*  FAQ accordion                                                      */
    /* ------------------------------------------------------------------ */
    function initFaq() {
        const items = Array.from(document.querySelectorAll('.faq-item'));
        if (!items.length) return;

        const setOpen = (item, open) => {
            const button = item.querySelector('.faq-q');
            const panel = item.querySelector('.faq-a');
            if (!button || !panel) return;
            item.classList.toggle('is-open', open);
            button.setAttribute('aria-expanded', open ? 'true' : 'false');
            panel.style.setProperty('--faq-h', open ? `${panel.scrollHeight}px` : '0px');
        };

        items.forEach((item, index) => {
            const button = item.querySelector('.faq-q');
            if (!button) return;
            // First item open by default (unless markup says otherwise).
            const startsOpen = item.hasAttribute('data-open') || (index === 0 && !document.querySelector('.faq-item[data-open]'));
            setOpen(item, startsOpen);
            button.addEventListener('click', () => {
                const willOpen = !item.classList.contains('is-open');
                items.forEach((other) => setOpen(other, other === item ? willOpen : false));
            });
        });

        // Keep heights crisp after fonts load / resize.
        const refresh = () => items.forEach((item) => setOpen(item, item.classList.contains('is-open')));
        window.addEventListener('resize', refresh);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    }

    /* ------------------------------------------------------------------ */
    /*  Legacy links                                                       */
    /* ------------------------------------------------------------------ */
    function initLegacyLinks() {
        const hash = window.location.hash;
        if (hash === '#tariffs' && document.getElementById('pricing')) {
            // Supports legacy links like /#tariffs.
            const target = document.getElementById('pricing');
            window.setTimeout(() => target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }), 60);
        }
    }

    /* ------------------------------------------------------------------ */
    /*  Auth modal → eGov modal handoff                                    */
    /* ------------------------------------------------------------------ */
    function initAuthHandoff() {
        document.querySelectorAll('[data-open-egov]').forEach((trigger) => {
            trigger.addEventListener('click', () => {
                const authEl = document.getElementById('authModal');
                const egovEl = document.getElementById('egovSignModal');
                if (!egovEl || !window.bootstrap?.Modal) return;
                const egov = window.bootstrap.Modal.getOrCreateInstance(egovEl);
                const authOpen = authEl && authEl.classList.contains('show');
                if (authOpen) {
                    authEl.addEventListener('hidden.bs.modal', () => egov.show(), { once: true });
                    window.bootstrap.Modal.getOrCreateInstance(authEl).hide();
                } else {
                    egov.show();
                }
            });
        });
    }

    /* ------------------------------------------------------------------ */
    /*  Comparison table horizontal-scroll hint                            */
    /* ------------------------------------------------------------------ */
    function initCompareHint() {
        const scroller = document.querySelector('.compare-scroll');
        const hint = document.querySelector('.compare-hint');
        if (!scroller || !hint) return;
        const update = () => {
            hint.hidden = scroller.scrollWidth <= scroller.clientWidth + 2;
        };
        update();
        window.addEventListener('resize', update, { passive: true });
        if ('ResizeObserver' in window) new ResizeObserver(update).observe(scroller);
    }

    /* ------------------------------------------------------------------ */
    /*  Misc                                                               */
    /* ------------------------------------------------------------------ */
    function initMisc() {
        document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

        // Native-feeling smooth scrolling respects the OS reduced-motion setting.
        if (reduceMotion) root.classList.add('reduced-motion');

        // Reset auth status when the auth modal is reopened.
        const authModal = document.getElementById('authModal');
        if (authModal) {
            authModal.addEventListener('show.bs.modal', () => {
                const status = document.getElementById('auth-status');
                if (status && status.dataset.state !== 'info') {
                    status.textContent = '';
                    status.classList.remove('is-visible');
                }
            });
        }
    }

    function boot() {
        initHeader();
        initScrollMotion();
        initGlowCards();
        initFeatureTabs();
        initFaq();
        initLegacyLinks();
        initAuthHandoff();
        initCompareHint();
        initMisc();
        initFallbackReveal();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
