import ncaWebSocketManager from './ncaWebSocketManager.js';

export async function signData(base64data) {
    return new Promise((resolve, reject) => {
        const message = {
            module: "kz.gov.pki.knca.basics",
            method: "sign",
            args: {
                allowedStorages: ["PKCS12"],
                format: "cms",
                data: base64data,
                signingParams: {
                    decode: true,
                    encapsulate: false,
                    digested: false,
                    tsaProfile: {}
                },
                signerParams: {
                    extKeyUsageOids: ["1.3.6.1.5.5.7.3.2"],
                    chain: []
                },
                locale: "ru"
            }
        };

        let settled = false;
        let timer = null;
        const finish = (callback, value) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            callback(value);
        };

        const messageHandler = (data) => {
            try {
                const response = JSON.parse(data);
                if (response.body && response.body.result) {
                    finish(resolve, response.body.result[0]);
                }
            } catch (error) {
                finish(reject, error);
            }
        };

        // NCALayer may accept the WebSocket but never answer (locked key store, closed
        // dialog, wrong port owner). Do not leave the user on an endless spinner.
        timer = setTimeout(() => {
            finish(reject, new Error('NCALayer не ответил вовремя. Запустите NCALayer и попробуйте снова.'));
        }, 90000);

        ncaWebSocketManager.onMessage(messageHandler);
        ncaWebSocketManager.onClose(() => {
            finish(reject, new Error('Соединение с NCALayer закрыто до подтверждения подписи.'));
        });
        try {
            ncaWebSocketManager.send(message);
        } catch (error) {
            finish(reject, error);
        }
    });
}
