export async function fetchNonce() {
    const response = await fetch('/get', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        credentials: 'same-origin'
    });

    if (!response.ok) {
        throw new Error('Ошибка получения nonce');
    }

    const data = await response.json();
    return data.nonce;
}

export async function sign(signature, nonce) {
    const response = await fetch('/check', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
            signature: signature,
            nonce: nonce
        })
    });

    if (!response.ok) {
        throw new Error('Ошибка проверки подписи');
    }

    const data = await response.json();
    return data.user_id;
}
