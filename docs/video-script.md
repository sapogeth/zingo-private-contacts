# English demo script · 2:52

| Time | Narration | Screen |
| --- | --- | --- |
| 0:00–0:12 | “You paid Alice last month. Today, her Zcash Name points to a different address. Is it still Alice?” | Start with the changed-address dialog. Pause on both full addresses. |
| 0:12–0:30 | “This is Zingo PC. Alice’s saved contact is verified because I checked her address through a channel I already trust. The wallet checks that address every time I open a named payment review.” | Contact Sentinel, Alice's details, then Send. |
| 0:30–0:48 | “The next shared snapshot points somewhere else, so the wallet pauses payment. An observed interruption remains visible even if the old destination returns.” | Change the synthetic registry, then show the restored-contact warning. |
| 0:48–1:12 | “Alice uses a dedicated contact key. I checked its fingerprint separately when I enrolled it. Zingo verifies her signed update locally. I compare the proposed address, accept it explicitly, and start a fresh review.” | Add public QR, point to fingerprint, import a genuine fixture, select **Review signed update**. |
| 1:12–1:35 | “A genuine signature can still propose a transparent address. This contact requires a shielded payment. The policy pauses the update, and the verified address stays in place.” | Use the separate privacy fixture. Keep the block visible for several seconds. |
| 1:35–1:55 | “The wallet review shows the destination, amount, memo and fee. The native proposal also checks the exact output pool. The funded evidence here is local mock-regtest. Our public Testnet check read the registry without sending funds.” | Hold the synthetic review, then briefly show the exact-output regression and Testnet result. |
| 1:55–2:15 | “Here are complete registry reads on Mainnet and Testnet. Each took one shared request through Nym. The wallet searches its local copy. Turning off Nym disables lookup. Mainnet named payments are preview-only.” | Open both clean-revision JSON summaries. Show Nym-off behavior or the recorded wallet boundaries. |
| 2:15–2:30 | “On this M1, median native verification was eight hundredths of a millisecond. Complete in-memory staging was about sixteen hundredths. These are application timings with network and human actions measured separately.” | Point to the application benchmark table. |
| 2:30–2:43 | “In this synthetic team of 100 contractors, 97 are unchanged. One signed update needs approval, one change needs an independent check, and one is paused by the privacy rule.” | Open the local contractor review queue and select each exception. |
| 2:43–2:52 | “Zcash protects the privacy of shielded payments. Zingo Private Contacts helps you keep paying the recipient you actually verified.” | End on the project name and the offline verification command. |

If the owner completes a real Testnet payment, replace only the 1:35–1:55 segment with its reviewed fields and actual History confirmation. Keep the displayed public transaction ID separate from the wallet-local details. [Shot list](video-shot-list.md) · [Recording checklist](recording-checklist.md)

## Пояснение владельцу

Сначала зритель видит, почему прежнее имя больше не гарантирует прежний адрес. Дальше показываем отдельную сверку, подпись и ручное принятие. Самый важный кадр — подлинная подпись и остановка платежа из-за правила Shielded only. В конце показываем измерения, сценарий подрядчиков и команду проверки. Если владелец не завершал тестовый перевод, произносим версию про локальный mock-regtest и реальное чтение сети.
