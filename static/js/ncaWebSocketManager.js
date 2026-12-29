class NcaWebSocketManager {
    constructor() {
        this.ws = null;
        this.messageCallbacks = [];
        this.closeCallbacks = [];
        this.isConnected = false;
    }

    connect() {
        return new Promise((resolve, reject) => {
            let settled = false;
            let timer = null;

            const fail = (error) => {
                if (settled) return;
                settled = true;
                if (timer) clearTimeout(timer);
                this.isConnected = false;
                const socket = this.ws;
                this.ws = null;
                if (socket) {
                    socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
                    try { socket.close(); } catch (e) { /* ignore */ }
                }
                reject(error || new Error('Не удалось подключиться к NCALayer'));
            };

            try {
                this.ws = new WebSocket('wss://127.0.0.1:13579/');

                // Without NCALayer the browser can keep the socket pending for a long time,
                // leaving the login button stuck in the busy state. Fail fast with a clear error.
                timer = setTimeout(() => fail(new Error('NCALayer: превышено время ожидания подключения')), 6000);

                this.ws.onopen = () => {
                    if (settled) return;
                    settled = true;
                    if (timer) clearTimeout(timer);
                    this.isConnected = true;
                    resolve();
                };

                this.ws.onclose = () => {
                    this.isConnected = false;
                    this.closeCallbacks.forEach(callback => {
                        try { callback(); } catch (e) { /* ignore listener errors */ }
                    });
                    fail(new Error('NCALayer: соединение закрыто'));
                };

                this.ws.onerror = (error) => {
                    fail(error);
                };

                this.ws.onmessage = (event) => {
                    this.messageCallbacks.forEach(callback => callback(event.data));
                };
            } catch (error) {
                fail(error);
            }
        });
    }

    disconnect() {
        if (this.ws) {
            const socket = this.ws;
            this.ws = null;
            socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
            try { socket.close(); } catch (e) { /* ignore */ }
        }
        this.isConnected = false;
        this.messageCallbacks = [];
        this.closeCallbacks = [];
    }

    send(message) {
        if (!this.isConnected || !this.ws) {
            throw new Error('WebSocket не подключён');
        }
        this.ws.send(JSON.stringify(message));
    }

    onMessage(callback) {
        this.messageCallbacks.push(callback);
    }

    onClose(callback) {
        this.closeCallbacks.push(callback);
    }
}

const ncaWebSocketManager = new NcaWebSocketManager();
export default ncaWebSocketManager;
