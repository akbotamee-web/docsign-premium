# Аудит DocSign.kz и карта изменений

Дата аудита: 28.12.2026. Объект: публичный сайт `https://docsign.kz/`,
`https://docsign.kz/tariffs`, спецификация `openapi.json` и подключённые публичные
JS-модули. Production не изменялся; все работы велись в `C:\Users\Akbot\docsign-premium`.

## 1. Что было на исходном сайте

- **Главная** (`home.html`) — лендинг с заголовком «Подписывайте документы онлайн
  за 3 минуты», преимуществами, тремя шагами, тарифами, FAQ и модалками входа.
- **Тарифы** (`tariffs.html`) — отдельная страница с карточками тарифов и оплатой.
- **Публичные JS-модули**: `main.js`, `egovmobile_auth.js`, `tariff_payment.js`,
  `auth_service.js`, `ncalayer.js`, `ncaWebSocketManager.js`.
- **Проблемы исходной вёрстки**: в `home.html` обнаружены вложенные `<html>/<head>`
  и повторное подключение Bootstrap; русский текст в сохранённой копии читался
  только в cp1251 (при UTF-8 выглядел повреждённым). Визуально — типовой
  Bootstrap-лендинг без единой премиальной системы, слабая мобильная адаптация
  hero и отсутствие продуманного motion-слоя.

## 2. Контракт, который нельзя было ломать

По `openapi.json` и публичным скриптам зафиксированы маршруты и потоки.

### Авторизация по ЭЦП

```
#ecp-login / [data-auth="ecp"]
  → WebSocket wss://127.0.0.1:13579/        (NCALayer)
  → POST /get                               → { nonce }
  → NCALayer sign { nonce }                 → CMS-подпись
  → POST /check { signature, nonce }        → { user_id }
  → redirect /user/dashboard?user_id=<id>
```

Сообщение NCALayer: `module: "kz.gov.pki.knca.basics"`, `method: "sign"`,
`args.allowedStorages: ["PKCS12"]`, `format: "cms"`, `signingParams`, `signerParams`.

### Авторизация через eGov Mobile

```
[data-open-egov] / #egov-login
  → модалка #egovSignModal (Bootstrap)
  → GET /egovmobile/deeplink                → { deeplink }
  → deeplink: https://m.egov.kz/mobileSign/?link=…
  → mobileSign:https://docsign.kz/mgovSign  → QR в #egov-qr-container
```

### Тарифы и оплата

```
button[data-plan="Basic|Standart|Premium"]
  → GET  /tariffs/api/check-auth            → { user_id } | 401
      401 → confirm("Для выбора тарифа необходимо войти…") → redirect /
  → POST /tariffs/api/create-payment { user_id, tariff_plan } → { order_id }
  → desktop: QR-модалка #paymentModal + https://nscomp.kz/checkord/{id}
    mobile:  redirect https://kaspi.kz/pay/NSCompany?service_id=6692&10661={order_id}
  → POST /tariffs/api/update-subscription { order_id, tariff_plan }
  → redirect /user/dashboard[?tab=…]
```

### Прочие маршруты из OpenAPI

`GET /`, `GET /tariffs`, `GET /user/dashboard`, `POST /user/email`,
`GET /user/logout[/]`, `GET /documents/partners`, `POST /documents`,
`GET /documents/{document_id}/view`, `GET /documents/pending`,
`GET /documents/signed`, `GET /sign/getbase64`, `POST /sign/addsign`,
`GET /egovmobile/api1`, `GET|PUT /egovmobile/api2`, `GET /tariffs/check-status`.
Схемы `CheckPayload`, `CreateDocumentPayload`, `AddSignPayload`, `PaymentRequest`,
`UpdateSubscriptionRequest`, `EmailPayload` не менялись.

Проверенные ответы production на момент аудита:

- `GET /tariffs/api/check-auth` → `401 {"detail":"unauthorized"}`;
- `GET /user/dashboard` без cookie → `404` JSON (SSR-кабинет недоступен без сессии);
- `GET /egovmobile/deeplink` → `{"deeplink":"https://m.egov.kz/mobileSign/?link=https://docsign.kz/mgovSign"}`.

## 3. Что сделано в рабочей копии

### Дизайн-система

| Токен | Значение | Роль |
|---|---|---|
| `--wine-900` | `#4b1029` | тёмно-винный, основной тёмный |
| `--wine-500` | `#8d1238` | малиново-винный, акцент/кнопки |
| `--cream` / `--rose-50` | `#ffeaea` | светло-розовая бумага/фон |
| `--steel` | `#d9d3d6` | стальной серый |

Допустимые производные: нейтральные оттенки, градиенты, прозрачность, свечения.
Типографика: **Manrope** 200–800 (UI, заголовки) + **Cormorant Garamond** italic
(элегантный курсивный акцент в заголовках, подписи, номерах). Шрифты self-hosted
(9 файлов woff2, latin + cyrillic + cyrillic-ext).

Иконки — инлайн SVG-спрайт в начале `<body>` (26 UI-иконок), печать — переиспользуемый
SVG-символ `#seal-art` с градиентами и бликами, мини-QR — `#qr-mini`.

### Карта секций → разметка

| Секция | HTML | CSS |
|---|---|---|
| Header + mobile nav | `header.site-header[data-header]`, `#mobileNav` | `docsign.css` |
| Hero + 3D-сцена | `section.hero#hero` | `docsign.css` |
| Hero glass cards | `.hero-benefits[data-stagger]` | `docsign.css` |
| Преимущества | `section#advantages` | `sections-core.css`, `responsive.css` |
| Как это работает | `section#how` | `sections-core.css`, `responsive.css` |
| Возможности платформы | `section#features`, `[data-feature-tabs]` | `sections-core.css`, `responsive.css` |
| Безопасность ЭП | `section#security.section--dark` | `sections-cta.css`, `responsive.css` |
| Тарифы | `section#pricing` | `sections-cta.css`, `responsive.css` |
| FAQ | `section#faq` | `sections-cta.css`, `responsive.css` |
| Финальный CTA | `section.cta-final` | `sections-cta.css`, `responsive.css` |
| Footer | `footer.site-footer` | `docsign.css` |
| Модалки входа | `#authModal`, `#egovSignModal`, `#paymentModal` (динамически) | `docsign.css` |
| Страница тарифов | `tariffs.html` | `sections-cta.css`, `responsive.css` |

### Hero-сцена

Полностью CSS/SVG (без растровых изображений и внешних 3D-библиотек):

- `.hero-stage` с `transform-style: preserve-3d` и слоями `[data-depth]`;
- стеклянные слэбы `.glass-slab`, подиум `.podium-top`, бумага `.paper-sheet`
  с печатными строками, таблицей и подписью `.signature-path` (рисуется GSAP);
- ручка `.art-pen` (SVG с градиентами), печать `.art-seal` (`#seal-art`),
  плитки `.glass-tile` (замок, облако, документ), орбиты `.stage-orbits`,
  плашка `.security-pill`;
- параллакс от указателя (только desktop + fine pointer) через `gsap.quickTo`;
- CSS-keyframes для левитации, орбит, бликов и пульсации; при
  `prefers-reduced-motion` всё отключается.

### Motion

- GSAP 3 + ScrollTrigger (локальные `static/vendor`): интро hero, появление
  `[data-reveal]` и групп `[data-stagger]`, параллакс `[data-parallax-y]`,
  счётчики `[data-count]`.
- Fallback без GSAP: `IntersectionObserver` + класс `reveal-fallback`.
- `prefers-reduced-motion: reduce`: класс `reduced-motion`, отключение анимаций
  и плавного скролла, контент виден сразу, GSAP-интро не запускается.
- Все анимации на `transform/opacity`, `will-change` — точечно.

### Доступность и UX

- `lang="ru"`, skip-link, видимые `:focus-visible`, `aria-expanded/controls` у
  аккордеона и меню, `role="tablist/tab/tabpanel"` с `aria-selected`,
  `tabindex` и управлением стрелками/Home/End, `aria-live` у статуса входа,
  `role="status"`/тосты, подписи кнопок-иконок.
- Модалки Bootstrap получают `aria-modal`, закрываются по Esc/backdrop; при
  reduced-motion анимации модалок отключены.
- Мобильное меню блокирует скролл (`nav-open`), закрывается по Escape, клику по
  ссылке/кнопке и при ресайзе до desktop.

## 4. Сохранение и изменения JS

| Файл | Изменения |
|---|---|
| `auth_service.js` | Без изменений (поток `POST /get`, `POST /check`). |
| `main.js` | Логика ЭЦП сохранена; селектор `#ecp-login, [data-auth="ecp"]`; busy/error-состояния, тост через `docsign:toast`. |
| `egovmobile_auth.js` | Поток сохранён; QR запрашивается при каждом `show.bs.modal`; retry `[data-egov-retry]`; состояния `data-state` (`loading/ready/error`). |
| `tariff_payment.js` | Поток сохранён (check-auth → create-payment → Kaspi/QR → таймер 120 с → проверка → update-subscription); кнопки `button[data-plan]`; при 401 `confirm` → `/`. |
| `ncaWebSocketManager.js` | Добавлены таймаут подключения 6 с, обработка `onclose` до открытия, подписка `onClose`, безопасный `disconnect`. |
| `ncalayer.js` | Таймаут ожидания ответа 90 с, отклонение промиса при закрытии сокета/ошибке `send`, защита от повторного resolve/reject. |
| `site.js` | Новый UI-слой: header, прогресс, scroll-spy, мобильное меню, hero-motion, табы, FAQ, glow карточек, handoff модалок, год в футере. |

Ни один production-эндпоинт, метод или тело запроса не переименованы и не удалены.
`preview_server.py` используется только для локального QA.

## 5. Адаптивность

Проверенные ширины: 1680, 1440, 1280, 1024, 820, 768, 390 px.

- Desktop: bento-сетка преимуществ 12 колонок, демонстрация подписания слева и 3 шага справа, табы вертикальные,
  тарифы в 3 колонки, hero в 2 колонки.
- ≤1240: уменьшены отступы и масштаб сцены.
- ≤1023: преимущества 2 колонки, табы — горизонтальная лента со скроллом,
  безопасность и FAQ в одну колонку, тарифы сохраняют 3 колонки до 920.
- ≤920: тарифы и шаги оплаты в 1 колонку, панель «Возможностей» — вертикально.
- ≤1023: «Как это работает» в одну колонку: заголовок → демонстрация → шаги → заметка.
- ≤767: одноколоночные секции, hero-сцена масштабируется, модалки на всю ширину
  с отступами, CTA-кнопки на всю ширину.
- ≤560: дополнительное уменьшение иллюстраций и типографики.
- Горизонтальный скролл отсутствует на всех проверенных ширинах; сравнительная
  таблица тарифов на мобильных прокручивается внутри `.compare-scroll`.

## 6. Проверка

- `tools/preview_server.py` (stdlib Python) — статика + mock API.
- `tests/functional.mjs` + `tests/extended.mjs` — Playwright-сценарии: структура,
  доступность, взаимодействия, модалки, ЭЦП success/failure с mock WebSocket,
  eGov QR, тарифы/401, все 5 табов, оплата Kaspi (desktop QR + mobile redirect +
  ошибка 500) на mock-API, мобильное меню, reduced-motion, no-GSAP fallback.
- Результаты: `tests/functional-results.json`, `tests/extended-results.json`.
- Скриншоты: `screenshots/` (desktop, wide, tablet, mobile, отдельные секции,
  модалки, страница тарифов).

## 7. Ограничения

1. Исходники backend и серверные шаблоны (`/user/dashboard` и др.) недоступны —
   рабочая копия охватывает публичный фронтенд (главная и тарифы).
2. Реальная подпись ЭЦП и оплата Kaspi не выполнялись: проверены контракт,
   последовательность запросов и обработка ответов на mock-сервере.
3. Растровые 3D-ассеты не генерировались (сервис генерации изображений вернул
   ошибку баланса); вся графика — CSS/SVG.
4. Production не затрагивался; `git push`, деплой и миграции не выполнялись.

## 8. Чек-лист переноса в production (не выполнялся)

1. Подключить `static/css/*`, `static/js/*`, `static/fonts/*`, `static/vendor/*`,
   `static/assets/*` к существующему приложению (пути `/static/...` совместимы).
2. Заменить шаблоны главной и `/tariffs` на `index.html` и `tariffs.html`
   (при необходимости — обернуть в серверный шаблонизатор, сохранив `id`,
   `data-*` и порядок скриптов).
3. Проверить на staging: ЭЦП-вход с реальным NCALayer, eGov-QR, оплату Kaspi,
   редиректы `/user/dashboard`, `/user/logout`, `/docs`.
4. Убедиться, что CSP (если появится) разрешает `wss://127.0.0.1:13579`,
   inline-скрипт переключения класса `js` и data-URI QR.
5. Только после приёмки — деплой силами владельца продукта.
