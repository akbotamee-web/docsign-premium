/**
 * DocSign — tariff selection and Kaspi.kz payment flow.
 *
 * Production contract (audited from https://docsign.kz/openapi.json):
 *   GET  /tariffs/api/check-auth          -> { user_id } | 401
 *   POST /tariffs/api/create-payment      -> { order_id }
 *   GET  https://nscomp.kz/checkord/{id}  -> paid flag
 *   POST /tariffs/api/update-subscription -> { order_id }
 *   Kaspi payment page: https://kaspi.kz/pay/NSCompany?service_id=6692&10661={order_id}
 *
 * UI notes: buttons use data-plan="Basic|Standart|Premium" (the API spelling
 * "Standart" is intentional). Clicking any child element inside the button now
 * resolves the button via event.currentTarget, and the original label is
 * restored after a request instead of being overwritten with a hardcoded word.
 */
class TariffPaymentManager {
    constructor() {
        this.paymentCheckInterval = null;
        this.paymentModal = null;
        this.qrTimer = null;
        this.timeLeft = 120;
        this.orderId = null;
        this.selectedTariff = null;
    }

    async init() {
        document.querySelectorAll('button[data-plan]').forEach((button) => {
            if (button.dataset.tariffBound === '1') return;
            button.dataset.tariffBound = '1';
            button.addEventListener('click', (event) => this.handleTariffSelection(event));
        });
        this.createPaymentModal();
    }

    restoreButton(button) {
        if (!button) return;
        button.disabled = false;
        button.removeAttribute('aria-busy');
        button.classList.remove('is-busy');
        if (button.dataset.originalLabel) {
            button.innerHTML = button.dataset.originalLabel;
            delete button.dataset.originalLabel;
        }
    }

    async handleTariffSelection(event) {
        const button = event.currentTarget;
        const plan = button.dataset.plan;
        this.selectedTariff = plan;

        if (!button.dataset.originalLabel) button.dataset.originalLabel = button.innerHTML;
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        button.classList.add('is-busy');
        button.innerHTML = '<span class="ds-spinner" aria-hidden="true"></span><span>Проверяем аккаунт…</span>';

        try {
            const userCheck = await this.checkUserAuth();
            if (!userCheck.authenticated) {
                this.showAuthRequired();
                return;
            }

            const paymentData = await this.createPayment(userCheck.userId, plan);
            await this.handlePaymentFlow(paymentData);
        } catch (error) {
            console.error('Payment error:', error);
            this.showError('Ошибка при создании счёта. Попробуйте позже.');
        } finally {
            this.restoreButton(button);
        }
    }

    async checkUserAuth() {
        try {
            const response = await fetch('/tariffs/api/check-auth', {
                credentials: 'same-origin',
                cache: 'no-store'
            });

            if (response.ok) {
                const data = await response.json();
                return { authenticated: true, userId: data.user_id };
            }

            return { authenticated: false };
        } catch (error) {
            return { authenticated: false };
        }
    }

    showAuthRequired() {
        const message = 'Для выбора тарифа необходимо войти в аккаунт. Перейти к авторизации?';
        if (window.confirm(message)) {
            window.location.href = './';
        }
    }

    async createPayment(userId, tariffPlan) {
        const response = await fetch('/tariffs/api/create-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ user_id: userId, tariff_plan: tariffPlan })
        });

        if (!response.ok) {
            throw new Error('Failed to create payment');
        }

        return await response.json();
    }

    async handlePaymentFlow(paymentData) {
        this.orderId = paymentData.order_id;
        const paymentUrl = `https://kaspi.kz/pay/NSCompany?service_id=6692&10661=${encodeURIComponent(this.orderId)}`;

        if (this.isMobileDevice()) {
            window.location.href = paymentUrl;
        } else {
            this.showQRPayment(paymentUrl);
        }

        this.startPaymentCheck();
    }

    isMobileDevice() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    }

    showQRPayment(paymentUrl) {
        this.generateQRCode(paymentUrl);
        if (this.paymentModal) this.paymentModal.show();
        this.startTimer();
    }

    generateQRCode(url) {
        const qrContainer = document.getElementById('qrCodeContainer');
        if (!qrContainer) return;
        qrContainer.innerHTML = '';

        if (typeof qrcode !== 'undefined') {
            try {
                const qr = qrcode(0, 'M');
                qr.addData(url);
                qr.make();

                const qrElement = document.createElement('div');
                qrElement.className = 'payment-qr-img';
                qrElement.innerHTML = qr.createImgTag(4);
                const img = qrElement.querySelector('img');
                if (img) {
                    img.style.width = '200px';
                    img.style.height = '200px';
                    img.alt = 'QR-код для оплаты через Kaspi.kz';
                }

                qrContainer.appendChild(qrElement);
                return;
            } catch (error) {
                console.error('QR Code generation error:', error);
            }
        }

        const qrApiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(url)}`;
        qrContainer.innerHTML = `
            <div class="text-center">
                <img src="${qrApiUrl}" alt="QR-код для оплаты" width="200" height="200"
                     onerror="this.parentElement.innerHTML='<div class=&quot;payment-fallback&quot;><p>QR-код недоступен</p><a href=&quot;${url}&quot; target=&quot;_blank&quot; rel=&quot;noopener&quot;>Открыть ссылку для оплаты</a></div>'" />
            </div>
        `;
    }

    startTimer() {
        this.clearTimers();
        this.timeLeft = 120;
        const timerElement = document.getElementById('paymentTimer');
        if (timerElement) timerElement.textContent = '2:00';

        this.qrTimer = setInterval(() => {
            this.timeLeft--;

            const minutes = Math.max(0, Math.floor(this.timeLeft / 60));
            const seconds = Math.max(0, this.timeLeft % 60);
            if (timerElement) timerElement.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;

            if (this.timeLeft <= 0) {
                this.stopPaymentFlow();
            }
        }, 1000);
    }

    startPaymentCheck() {
        if (this.paymentCheckInterval) clearInterval(this.paymentCheckInterval);
        this.paymentCheckInterval = setInterval(async () => {
            try {
                const paid = await this.checkPaymentStatus();
                if (paid) {
                    await this.completePayment();
                }
            } catch (error) {
                console.error('Payment check error:', error);
            }
        }, 2000);
    }

    async checkPaymentStatus() {
        const response = await fetch(`https://nscomp.kz/checkord/${encodeURIComponent(this.orderId)}`, { cache: 'no-store' });
        return await response.json();
    }

    async completePayment() {
        try {
            const response = await fetch('/tariffs/api/update-subscription', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ order_id: this.orderId })
            });
            if (!response.ok) throw new Error('Subscription update failed');

            this.stopPaymentFlow();
            this.showSuccess();
            this.redirectBack();
        } catch (error) {
            console.error('Subscription update error:', error);
            this.showError('Ошибка обновления подписки');
        }
    }

    clearTimers() {
        if (this.paymentCheckInterval) {
            clearInterval(this.paymentCheckInterval);
            this.paymentCheckInterval = null;
        }
        if (this.qrTimer) {
            clearInterval(this.qrTimer);
            this.qrTimer = null;
        }
    }

    stopPaymentFlow() {
        this.clearTimers();
        if (this.paymentModal) {
            this.paymentModal.hide();
        }
    }

    showSuccess() {
        const message = 'Оплата прошла успешно! Тариф активирован.';
        if (window.DocSignUI?.toast) window.DocSignUI.toast(message, 'success');
        else window.alert(message);
    }

    showError(message) {
        if (window.DocSignUI?.toast) window.DocSignUI.toast(message, 'error');
        else window.alert(message);
    }

    redirectBack() {
        setTimeout(() => {
            const urlParams = new URLSearchParams(window.location.search);
            const returnUrl = urlParams.get('return');
            const tab = urlParams.get('tab');

            localStorage.setItem('payment_completed', 'true');

            if (returnUrl === 'dashboard') {
                window.location.href = tab ? `/user/dashboard?tab=${encodeURIComponent(tab)}` : '/user/dashboard';
            } else {
                window.location.href = '/user/dashboard';
            }
        }, 2000);
    }

    createPaymentModal() {
        if (document.getElementById('paymentModal')) {
            this.paymentModal = window.bootstrap
                ? new bootstrap.Modal(document.getElementById('paymentModal'))
                : null;
            return;
        }

        const modalHTML = `
            <div class="modal fade ds-modal" id="paymentModal" tabindex="-1" aria-labelledby="paymentModalLabel" aria-hidden="true">
                <div class="modal-dialog modal-dialog-centered">
                    <div class="modal-content">
                        <div class="modal-header">
                            <div>
                                <span class="modal-eyebrow">Безопасная оплата</span>
                                <h5 class="modal-title" id="paymentModalLabel">Оплата тарифа</h5>
                            </div>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Закрыть"></button>
                        </div>
                        <div class="modal-body text-center">
                            <p class="payment-lead">Отсканируйте QR-код камерой телефона и подтвердите оплату в <strong>Kaspi.kz</strong>.</p>
                            <div id="qrCodeContainer" class="payment-qr mb-3"></div>
                            <p class="payment-timer">Время на оплату: <span id="paymentTimer">2:00</span></p>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn-ghost" data-bs-dismiss="modal">Отменить</button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHTML);
        this.paymentModal = window.bootstrap
            ? new bootstrap.Modal(document.getElementById('paymentModal'))
            : null;

        document.getElementById('paymentModal').addEventListener('hidden.bs.modal', () => {
            this.stopPaymentFlow();
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const paymentManager = new TariffPaymentManager();
    paymentManager.init();
    window.DocSignPayment = paymentManager;
});
