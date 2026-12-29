/**
 * DocSign — eGov Mobile QR authorization.
 *
 * Flow preserved from production:
 *   GET /egovmobile/deeplink -> { deeplink }
 *   build mobileSign:... link -> render QR into #egov-qr-container
 * The QR is requested every time #egovSignModal is opened.
 *
 * Phones and tablets also get an "Открыть eGov Mobile" link. It is the server's
 * deeplink, unchanged: m.egov.kz declares /mobileSign/* as an app link of
 * eGov Mobile and redirects to the app store when the app is not installed.
 */
async function fetchEgovDeeplink() {
    const resp = await fetch('static/demo/deeplink.json', {
        credentials: 'same-origin',
        cache: 'no-store',
    });
    if (!resp.ok) throw new Error(`eGov deeplink request failed: ${resp.status}`);
    const data = await resp.json();
    if (!data || !data.deeplink) throw new Error('eGov deeplink is missing');
    return data.deeplink;
}

function buildQrLink(deeplink) {
    try {
        const url = new URL(deeplink);
        const api1Encoded = url.searchParams.get('link');
        if (!api1Encoded) {
            return deeplink;
        }
        const api1Url = decodeURIComponent(api1Encoded);
        return `mobileSign:${api1Url}`;
    } catch (e) {
        return deeplink;
    }
}

function isPhoneOrTablet() {
    const ua = navigator.userAgent;
    // iPadOS Safari reports itself as a Mac, but has a touch screen.
    return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Only the official eGov app link may become a tappable link.
function isOfficialAppLink(deeplink) {
    try {
        const url = new URL(deeplink);
        return url.protocol === 'https:' && url.hostname === 'm.egov.kz' && url.pathname.startsWith('/mobileSign/');
    } catch (e) {
        return false;
    }
}

// state: loading | ready | no-app | error. A real <a href> is needed: app links
// open the app on a user's tap, not reliably on a scripted redirect.
function setEgovState(state, appLink) {
    const modal = document.getElementById('egovSignModal');
    if (!modal) return;
    modal.dataset.egov = state;
    const link = modal.querySelector('[data-egov-app]');
    if (!link) return;
    if (appLink) {
        link.href = appLink;
        link.removeAttribute('aria-disabled');
    } else {
        link.removeAttribute('href');
        link.setAttribute('aria-disabled', 'true');
    }
}

function setQrOpen(modal, open) {
    modal.classList.toggle('is-qr-open', open);
    const toggle = modal.querySelector('[data-egov-qr-toggle]');
    if (!toggle) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Скрыть QR-код' : 'Показать QR для другого устройства';
}

function renderQrCode(qrContainer, text) {
    if (typeof window.QRCode === 'undefined') {
        throw new Error('QRCode library is not available');
    }
    qrContainer.innerHTML = '';
    // qrcodejs draws a canvas + img and replaces container content.
    new window.QRCode(qrContainer, {
        text: text,
        width: 220,
        height: 220,
        colorDark: '#2a0f66',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.H,
    });
}

async function loadEgovQr(qrContainer) {
    if (!qrContainer) return;
    setEgovState('loading');
    qrContainer.innerHTML = '<div class="egov-qr-loading"><span class="ds-spinner" aria-hidden="true"></span><span>Получаем QR-код…</span></div>';
    try {
        const deeplink = await fetchEgovDeeplink();
        const qrLink = buildQrLink(deeplink);
        console.log('egovMobile deeplink:', deeplink);
        console.log('QR link:', qrLink);
        renderQrCode(qrContainer, qrLink);
        qrContainer.dataset.state = 'ready';
        if (isOfficialAppLink(deeplink)) setEgovState('ready', deeplink);
        else setEgovState('no-app');
    } catch (e) {
        console.error('egovMobile QR error:', e);
        qrContainer.dataset.state = 'error';
        setEgovState('error');
        qrContainer.innerHTML = `
            <div class="egov-qr-error" role="alert">
                <strong>QR-код временно недоступен</strong>
                <span>Проверьте соединение и попробуйте ещё раз.</span>
                <button type="button" class="btn-ghost btn-sm" data-egov-retry>Повторить</button>
            </div>`;
    }
}

window.addEventListener('DOMContentLoaded', function () {
    const egovModal = document.getElementById('egovSignModal');
    if (!egovModal) return;

    if (isPhoneOrTablet()) {
        egovModal.classList.add('is-phone', /Android/i.test(navigator.userAgent) ? 'is-android' : 'is-ios');
    }

    egovModal.addEventListener('show.bs.modal', async function () {
        const qrContainer = document.getElementById('egov-qr-container');
        if (!qrContainer) return;
        await loadEgovQr(qrContainer);
    });

    egovModal.addEventListener('click', function (event) {
        if (event.target.closest('[data-egov-qr-toggle]')) {
            setQrOpen(egovModal, !egovModal.classList.contains('is-qr-open'));
            return;
        }
        const retry = event.target.closest('[data-egov-retry]');
        if (!retry) return;
        const qrContainer = document.getElementById('egov-qr-container');
        loadEgovQr(qrContainer);
    });

    egovModal.addEventListener('hidden.bs.modal', function () {
        setQrOpen(egovModal, false);
    });
});
