# Rota: Tour Operations Desk

A standalone portfolio demo using entirely fictional tour schedules. It models the handoff from group planning to guide briefing without connecting to the private operations site.

## Try it

Download or clone this repository and open `index.html` in a browser. No login, build step, server, package install, or external connection is needed.

1. Search for `Kapadokya` or filter by `Kontrol gerekli` (needs review).
2. Select `DEMO-102` to see the missing restaurant and overlapping guide assignment. Select `DEMO-103` for a ready-to-use example.
3. Download the guide briefing as a UTF-8, semicolon-delimited CSV, or select `Yazdır / PDF` to print the selected group only.

## Design decisions

- One shared fixture drives the board, counts, group details and exports.
- A group is ready when required briefing fields are present and its named guide and vehicle do not overlap another group. Dates are inclusive, so same-date handovers are deliberately flagged for manual review. Counts reflect the visible filter; conflicts always check the whole fixture.
- Drafts can be exported without hiding their warnings. The demo does not send messages or allocate resources.
- No actual customers, company documents, private URLs, Google Sheets connections, logos or production source code are included.

Run the model checks with `node model.test.cjs`.

## December 28 update

This standalone demo now mirrors Rota’s main navigation and shows sample dashboards, regional visits with a day filter and balloon/Chios toggles, arrival/departure transfers, vehicle overlaps, and restaurant/hotel contract tables. All added records, flight references, and prices are fictional.

In **Ayarlar → Görünüm**, choose a light or dark theme and switch the main navigation and selected dashboard labels between Turkish, English, Spanish, Portuguese, Japanese, Simplified Chinese, French, and German. Preferences stay in the browser. Group and briefing data are not translated. The original local filter, guide CSV, and print flow are unchanged.

The demo is not a deployment of the live Rota site. Live imports, backups, account permissions, and company records are intentionally excluded.
