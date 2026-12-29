// The login itself is the site's own, unchanged code: NCALayer, POST /get, POST /check.
// On the live site these files are shared with the personal account and are taken from /static/js/.
import ncaWebSocketManager from './ncaWebSocketManager.js';
import { signData } from './ncalayer.js';
import { fetchNonce, sign } from './auth_service.js';

/**
 * DocSign — ECP (ЭЦП) login buttons.
 *
 * The order of steps is the same as before the redesign:
 *   1. WebSocket to NCALayer   2. POST /get -> nonce   3. NCALayer signs the nonce
 *   4. POST /check -> user_id  5. /user/dashboard?user_id=...
 *
 * Added here is only what the visitor sees: the busy state, and a clear message
 * when NCALayer is not running, is closed, or the signing window is cancelled.
 * eGov Mobile buttons are handled by egovmobile_auth.js.
 */
const ECP_SELECTOR = '#ecp-login, [data-auth="ecp"]';
const CONNECT_LIMIT = 15000;
let stop = null; // ends the attempt in progress

function setAuthStatus(message, state = 'info') {
    const status = document.getElementById('auth-status');
    if (!status) return;
    status.textContent = message || '';
    status.dataset.state = state;
    status.classList.toggle('is-visible', Boolean(message));
}

function setButtonBusy(button, busy) {
    if (busy) {
        button.dataset.originalHtml = button.innerHTML;
        button.innerHTML = '<span class="ds-spinner" aria-hidden="true"></span><span class="auth-option-text"><strong>Подключение к NCALayer…</strong><small>Подтвердите подпись в открывшемся окне</small></span>';
    } else if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
    }
    button.disabled = busy;
    button.classList.toggle('is-busy', busy);
    if (busy) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');
}

// NCALayer closed, or an answer without a signature (the window was cancelled).
// Its greeting has neither `status` nor `code` and is not an answer.
function watchForRefusal(refuse) {
    ncaWebSocketManager.ws.addEventListener('close', () => refuse(new Error('NCALayer closed the connection')));
    ncaWebSocketManager.onMessage((data) => {
        let answer = null;
        try { answer = JSON.parse(data); } catch (error) { return; }
        const signed = answer && answer.body && answer.body.result;
        if (answer && !signed && ('status' in answer || 'code' in answer)) refuse(new Error('NCALayer returned no signature'));
    });
}

async function handleEcpLogin() {
    if (stop) return;
    let quiet = false;
    const refused = new Promise((resolve, reject) => { stop = reject; });
    refused.catch(() => {});
    const orRefused = (step) => Promise.race([step, refused]);
    const buttons = document.querySelectorAll(ECP_SELECTOR);
    buttons.forEach((button) => setButtonBusy(button, true));
    setAuthStatus('Подключаемся к NCALayer и запрашиваем одноразовый код…');

    const modal = document.getElementById('authModal');
    const onHide = () => { quiet = true; stop(new Error('The visitor closed the window')); };
    if (modal) modal.addEventListener('hide.bs.modal', onHide);
    const limit = setTimeout(() => stop(new Error('NCALayer did not answer')), CONNECT_LIMIT);

    try {
        await orRefused(ncaWebSocketManager.connect());
        clearTimeout(limit);
        watchForRefusal(stop);

        const nonce = await orRefused(fetchNonce());
        const signature = await orRefused(signData(nonce));
        const userId = await sign(signature, nonce);

        setAuthStatus('Подпись подтверждена. Открываем личный кабинет…', 'success');
        window.location.href = `/user/dashboard?user_id=${userId}`;
    } catch (error) {
        console.error('Ошибка аутентификации:', error);
        if (quiet) {
            setAuthStatus('');
        } else {
            const message = 'Не удалось войти через ЭЦП. Проверьте, что NCALayer запущен, и попробуйте снова.';
            setAuthStatus(message, 'error');
            document.dispatchEvent(new CustomEvent('docsign:toast', { detail: { message, type: 'error' } }));
        }
    } finally {
        clearTimeout(limit);
        stop = null;
        if (modal) modal.removeEventListener('hide.bs.modal', onHide);
        ncaWebSocketManager.disconnect();
        buttons.forEach((button) => setButtonBusy(button, false));
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll(ECP_SELECTOR).forEach((button) => button.addEventListener('click', handleEcpLogin));
});
