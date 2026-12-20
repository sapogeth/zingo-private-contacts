# Final presentation · 2:55

Use the English narration verbatim. [English captions](final-video.en.srt) · [Wallet captures](screenshots/) · [Preview scope](testnet-payment-evidence.md) · [Submission copy](telegram-submission.md)

## 00:00–00:15

You verified Alice's Zcash address yesterday. Today her name points somewhere else. Tomorrow it points back. Would your wallet remember?

**Screen** — Open changed-destination.webp, highlight the two addresses, cut to observed-contact-history.webp. Label Electron · synthetic Testnet.

**RU** — Вчера вы проверили адрес Алисы в Zcash. Сегодня её имя указывает на другой адрес. Завтра вернётся прежний. Кошелёк это запомнит?

## 00:15–00:35

Zingo Private Contacts downloads a shared Zcash Names list through Nym. Your wallet searches it locally. In this controlled trace, two searches added zero resolver requests. The service still sees batch requests and timing.

**Screen** — Show verified-recipient.webp, then the Privacy Observatory. Label recorded loopback trace. Point to requests during searches.

**RU** — Zingo Private Contacts загружает общий список Zcash Names через Nym. Поиск идёт на устройстве. В этом эксперименте два поиска не добавили запросов к серверу. Сервер видит пакетные запросы и их время.

## 00:35–00:55

Here's Alice's verified address. Zingo observed a change, then saw the old address return. The warning survived a restart. The old payment review is invalid. Changes between snapshots can go unseen, so I check with Alice again.

**Screen** — Expand Verification details in the restored fixture. Trace A → B → A. Highlight observed-contact-history.webp and the independent review action.

**RU** — Вот проверенный адрес Алисы. Zingo увидел изменение и возврат прежнего адреса. Предупреждение сохранилось после перезапуска. Старое согласование недействительно. Между снимками можно пропустить изменения, поэтому я снова сверяюсь с Алисой.

## 00:55–01:20

Alice can sign a move with a dedicated contact key. I confirmed its fingerprint with her separately. This local Rust verifier checks a real Bonsai signature. Change the signed data and it fails. An expired update can still have a valid signature. I review both addresses before accepting a change in Zingo.

**Screen** — Show public QR and separate fingerprint field. In Verify choose Valid, Changed data and Expired. Keep the sample clock visible. Cut to signed-2f8150ba.webp and review. Label experimental authentication.

**RU** — Алиса может подписать смену адреса отдельным ключом контакта. Я отдельно сверил с ней его отпечаток. Локальный модуль Rust проверяет настоящую подпись Bonsai. Изменение данных нарушает подпись. У просроченного обновления подпись может оставаться верной. В Zingo я сравниваю оба адреса перед принятием.

## 01:20–01:40

Now the signature matches, but this contact requires shielded payments. Alice's new address would make payment details public. Zingo pauses the payment. I ask for a compatible address. The signature cannot override my privacy preference.

**Screen** — Show blocked-2f8150ba.webp with both messages and no acceptance action. Keep the policy on. Label synthetic Testnet.

**RU** — Теперь подпись верна, но для контакта нужны защищённые платежи. Новый адрес раскрыл бы данные платежа. Zingo ставит платёж на паузу. Я запрашиваю совместимый адрес. Подпись не отменяет настройки приватности.

## 01:40–02:00

An eligible change needs a fresh review. This separate funded Testnet preview shows a real native proposal in Electron. Check the name, the amount, the Ironwood output and the fee. Sending is disabled here.

**Screen** — Show funded-adecd142.webp, highlight 0.0025 TAZ and 0.00002 fee. Keep review-only text visible.

**RU** — После допустимого изменения нужен новый просмотр. В отдельном примере Testnet с балансом Electron показывает настоящее предложение. Проверьте имя, сумму, выход Ironwood и комиссию. Отправка здесь отключена.

## 02:00–02:20

Earlier, a separate native test harness sent a named Testnet payment. Both wallets matched the transaction ID and saw three confirmations. The explorer shows inclusion. Our recorded Mainnet registry read used Nym. Mainnet named payments remain preview only.

**Screen** — Cut to the c898815 Testnet receipt and explorer block 4765346. Show recorded Mainnet JSON separately. Label Node harness · confirmed Testnet.

**RU** — Ранее отдельный нативный сценарий отправил платёж по имени в Testnet. Оба кошелька показали один идентификатор и три подтверждения. Обозреватель показывает включение в блок. Реестр Mainnet прочитан через Nym. Платежи по имени в Mainnet доступны только для просмотра.

## 02:20–02:35

The charts separate native signature verification from complete staging. Inspect the raw Apple M1 samples or run the offline judge command to test the implementation yourself.

**Screen** — Show both medians and raw sample links. Overlay yarn private-contacts:judge. Label synthetic release benchmark.

**RU** — Графики разделяют проверку подписи и полную подготовку обновления. Откройте исходные замеры Apple M1 или запустите локальную команду проверки.

## 02:35–02:45

Of a hundred synthetic contractors, ninety-seven stayed unchanged. Three need review. A signed move, an unverified change and a privacy warning.

**Screen** — Show contractor-sentinel.webp. Select the three rows in the synthetic queue. No bulk payment.

**RU** — Из ста условных подрядчиков у 97 ничего не изменилось. Проверки требуют трое. Подписанное обновление, неподтверждённая смена и риск приватности.

## 02:45–02:55

As Zcash evolves, payment destinations will change. Your wallet should remember what you verified.

**Screen** — Hold on Zingo Private Contacts and the repository URL. Keep the experimental label visible.

**RU** — Zcash развивается, и платёжные адреса будут меняться. Кошелёк должен помнить, что вы проверили.

## Recording fallback

Preload the local demo, public examples and saved screenshots. If Nym is unavailable, show the dated JSON and the recorded Electron preview. Keep the public receipt separate. If WASM cannot run, show a recorded native check with its label. Record only the app or demo tab. Hide notifications, filesystem paths and personal profiles. Time the captions against the final spoken track before submission.
