/* DocSign — слой демонстрации. Подключается только в Demo.
   Подменяет вход и оплату имитацией: NCALayer, eGov Mobile, Kaspi.kz и сервер DocSign не вызываются. */
(() => {
    const KEY = 'docsign_demo_login';
    const DASHBOARD = 'dashboard.html';
    const toast = (message, type = 'info') => document.dispatchEvent(new CustomEvent('docsign:toast', { detail: { message, type } }));
    const isIn = () => sessionStorage.getItem(KEY) === '1';

    function login() {
        sessionStorage.setItem(KEY, '1');
        window.location.href = DASHBOARD;
    }

    // Capture phase on window: runs before the site's own handlers, so NCALayer is never contacted.
    let busy = false;
    window.addEventListener('click', (event) => {
        const ecp = event.target.closest?.('#ecp-login, [data-auth="ecp"]');
        const app = event.target.closest?.('[data-egov-app]');
        if (!ecp && !app) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (busy) return;
        busy = true;
        toast(ecp ? 'Демо: так проходит вход по ЭЦП. Ключ не запрашивается.' : 'Демо: здесь откроется приложение eGov Mobile.', 'success');
        setTimeout(() => { busy = false; login(); }, 1600);
    }, true);

    document.addEventListener('DOMContentLoaded', () => {
        const badge = document.createElement('div');
        badge.className = 'demo-badge';
        badge.setAttribute('role', 'note');
        badge.innerHTML = '<strong>Демо</strong><span>вход и оплата имитируются</span>';
        document.body.appendChild(badge);

        // eGov dialog: a way to go on without scanning the QR code.
        const footer = document.querySelector('#egovSignModal .modal-footer');
        if (footer) {
            const go = document.createElement('button');
            go.type = 'button';
            go.className = 'btn btn--primary btn--sm';
            go.dataset.demoEgov = '';
            go.textContent = 'Войти в демо';
            go.addEventListener('click', login);
            footer.appendChild(go);
        }

        // Payment: same dialogs, but no order, no Kaspi.kz link and no status polling.
        const pay = window.DocSignPayment;
        if (!pay) return;
        pay.checkUserAuth = async () => (isIn() ? { authenticated: true, userId: 0 } : { authenticated: false });
        pay.createPayment = async () => ({ order_id: 'DEMO' });
        pay.checkPaymentStatus = async () => false;
        pay.handlePaymentFlow = async () => pay.showQRPayment('Демо DocSign: это не настоящая оплата');
        pay.completePayment = async () => {
            pay.stopPaymentFlow();
            toast('Демо: оплата прошла, тариф активирован.', 'success');
        };
        const payFooter = document.querySelector('#paymentModal .modal-footer');
        if (payFooter) {
            const ok = document.createElement('button');
            ok.type = 'button';
            ok.className = 'btn btn--primary btn--sm';
            ok.dataset.demoPay = '';
            ok.textContent = 'Имитировать оплату';
            ok.addEventListener('click', () => pay.completePayment());
            payFooter.appendChild(ok);
        }
    });
})();
