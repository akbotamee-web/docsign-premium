import ncaWebSocketManager from './ncaWebSocketManager.js';
import { signData } from './ncalayer.js';
import { fetchNonce, sign } from './auth_service.js';

/**
 * DocSign — ECP (ЭЦП) authentication.
 *
 * Flow preserved from production:
 *   1. open WebSocket to NCALayer (wss://127.0.0.1:13579/)
 *   2. POST /get             -> { nonce }
 *   3. NCALayer sign(nonce)  -> CMS signature
 *   4. POST /check           -> { user_id }
 *   5. redirect to /user/dashboard?user_id=...
 *
 * Every button with id="ecp-login" or data-auth="ecp" starts the same flow.
 * eGov Mobile entry points are opened through Bootstrap modals and handled by
 * egovmobile_auth.js, so no click handler is attached to them here.
 */
const ECP_SELECTOR = '#ecp-login, [data-auth="ecp"]';
let ecpInFlight = false;

function setAuthStatus(message, state = 'info') {
    const status = document.getElementById('auth-status');
    if (!status) return;
    status.textContent = message || '';
    status.dataset.state = state;
    status.classList.toggle('is-visible', Boolean(message));
}

function emitToast(message, type = 'error') {
    document.dispatchEvent(new CustomEvent('docsign:toast', { detail: { message, type } }));
}

function setButtonBusy(button, busy) {
    if (!button) return;
    if (busy) {
        if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        button.classList.add('is-busy');
        const label = button.dataset.busyLabel || 'Подключение к NCALayer…';
        button.innerHTML = `<span class="ds-spinner" aria-hidden="true"></span><span class="auth-option-text"><strong>${label}</strong><small>Подтвердите подпись в открывшемся окне</small></span>`;
    } else {
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.classList.remove('is-busy');
        if (button.dataset.originalHtml) {
            button.innerHTML = button.dataset.originalHtml;
            delete button.dataset.originalHtml;
        }
    }
}

export async function handleEcpLogin(event) {
    const button = event?.currentTarget || document.getElementById('ecp-login');
    if (ecpInFlight) return;
    ecpInFlight = true;

    document.querySelectorAll(ECP_SELECTOR).forEach((btn) => setButtonBusy(btn, true));
    setAuthStatus('Подключаемся к NCALayer и запрашиваем одноразовый код…', 'info');

    try {
        await ncaWebSocketManager.connect();

        const nonce = await fetchNonce();
        const signature = await signData(nonce);
        const userId = await sign(signature, nonce);

        setAuthStatus('Подпись подтверждена. Открываем личный кабинет…', 'success');
        window.location.href = `/user/dashboard?user_id=${encodeURIComponent(userId)}`;
    } catch (error) {
        console.error('Ошибка аутентификации:', error);
        const message = 'Не удалось войти через ЭЦП. Проверьте, что NCALayer запущен, и попробуйте снова.';
        setAuthStatus(message, 'error');
        emitToast(message, 'error');
    } finally {
        ncaWebSocketManager.disconnect();
        document.querySelectorAll(ECP_SELECTOR).forEach((btn) => setButtonBusy(btn, false));
        ecpInFlight = false;
    }
}

/**
 * Kept for backwards compatibility with older templates that may still call it.
 * The eGov Mobile flow itself is driven by Bootstrap data-attributes and
 * egovmobile_auth.js.
 */
export function handleEgovLogin() {
    const modal = document.getElementById('egovSignModal');
    if (modal && window.bootstrap?.Modal) {
        window.bootstrap.Modal.getOrCreateInstance(modal).show();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll(ECP_SELECTOR).forEach((button) => {
        if (button.dataset.ecpBound === '1') return;
        button.dataset.ecpBound = '1';
        button.addEventListener('click', handleEcpLogin);
    });
});
