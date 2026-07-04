# 🌙 Moonlog — a private period tracker

A celestial, offline **period & cycle tracker PWA**, inspired by Stardust — but with
**no account, no server, and no data leaving the device.** Everything is stored in the
browser; the only way data moves is an **encrypted backup file** you export yourself.

## Features

- **Moon-phase dial** with real lunar phases. Turn the ring *or* drag the timeline —
  one linked gesture scrubs through days; the readout, phase, decode, and chart all follow.
- **Predictions**: next period ("period in N days"), fertile window, ovulation, PMS window —
  learned from your own logged history, refined over time.
- **Hormone aurora**: layered estrogen / progesterone / LH / FSH / testosterone curves.
- **Your Daily Decode**: playful-but-factual, phase-aware blurbs ("today's hormone guest…").
- **Daily logging**: flow, mood, symptoms, intimacy, notes.
- **Calendar** (period / predicted / fertile / ovulation) and **Insights** (avg cycle & period,
  next date, cycle history).
- **Encrypted backup** (AES-GCM + PBKDF2) to move phones or keep a safe copy.
- **Installable & offline** via manifest + service worker.

## Privacy model

- All cycle data lives in `localStorage` on the device. Nothing is transmitted, ever.
- Backups are encrypted with a passphrase you choose. Without it, the file is unreadable.
  (Keep the passphrase safe — it cannot be recovered.)
- Reminders are **best-effort** and fire when the app is opened near a predicted date.
  A true background alarm isn't possible without a server — that's the privacy trade-off.

## Run it

```bash
cd period-tracker
python3 -m http.server 8000
# then open http://localhost:8000
```

> **Important — use `https://` or `localhost`.** Encrypted backup and offline install rely on
> `SubtleCrypto` and Service Workers, which browsers only enable in a *secure context*:
> `https://…` (any host) or `http://localhost`. A plain `http://192.168.x.x` LAN address will
> load the UI but silently disable backups and offline install.

## Put it on your wife's phone (recommended)

Host the static folder on any **HTTPS** static host — all free, none of them ever see her data
(they only serve the files):

- **Netlify Drop** — drag the `period-tracker` folder onto https://app.netlify.com/drop
- **GitHub Pages**, **Cloudflare Pages**, or **Vercel** — push the folder, enable Pages.

Then on her iPhone: open the URL in **Safari → Share → Add to Home Screen**. It installs like a
native app, runs offline, and all her data stays in that installed app on her phone.

## Regenerating icons

```bash
python3 icons/make_icons.py
```

---

*Estimates only — not medical or contraceptive advice.*
