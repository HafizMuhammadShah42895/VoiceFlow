> Historical planning notes: paid subscriptions and hosted-account launch work below are deferred.
> The current app is fully free with personal Groq keys or local engines.
> Follow [the README](../README.md) and [free-release validation](YOUR_STEPS.md) for the current state.

# VoiceFlow — Launch Plan (Paid Keys + Admin Panel)

**Written:** 18 October 2026 · **App version today:** 3.2.1 · **Target launch version:** 3.3.0

> **Status, 18 October 2026:** all the code is written and tested (✅ below). The steps marked
> 👤 need your accounts, money or decisions. Do them in the order given in
> **[YOUR_STEPS.md](YOUR_STEPS.md)**, which also lists exactly where each value goes.
> One change from this plan: the admin panel is built with plain Flask pages instead of
> Flask-Admin, which gave full control over security (2FA, audit log, no raw database editing).


This plan takes VoiceFlow from "free app on GitHub" to "launched product that earns money".
Work through it **in order, one step at a time**. Every step has:

- **Goal** – what the step achieves
- **Do this** – numbered actions
- **Done when** – how you know the step is finished (tick the boxes)
- **Time / Cost** – a rough guide

> Prices and rules from other companies (Groq, Lemon Squeezy, Microsoft, Certum, hosting) were checked on
> 18 October 2026. Some came from third-party sites. **Check the official page again before you pay.**
> Nothing here is legal or tax advice. For legal and tax questions, ask a local professional.

---

## Contents

1. [The big picture](#1-the-big-picture)
2. [Decisions to make first](#2-decisions-to-make-first)
3. [Everything you need (accounts, tools, costs)](#3-everything-you-need-accounts-tools-costs)
4. [Progress tracker](#4-progress-tracker)
5. [The steps](#5-the-steps)
   - [Phase A — Decide and protect (Steps 1–4)](#phase-a--decide-and-protect)
   - [Phase B — Fix what users already see (Steps 5–8)](#phase-b--fix-what-users-already-see)
   - [Phase C — Set up the online services (Steps 9–12)](#phase-c--set-up-the-online-services)
   - [Phase D — Build the VoiceFlow Cloud server (Steps 13–23)](#phase-d--build-the-voiceflow-cloud-server)
   - [Phase E — Build the admin panel (Steps 24–28)](#phase-e--build-the-admin-panel)
   - [Phase F — Change the desktop app (Steps 29–35)](#phase-f--change-the-desktop-app)
   - [Phase G — Make the website ready to sell (Steps 36–39)](#phase-g--make-the-website-ready-to-sell)
   - [Phase H — Test everything (Steps 40–43)](#phase-h--test-everything)
   - [Phase I — Private beta (Steps 44–45)](#phase-i--private-beta)
   - [Phase J — Launch (Steps 46–48)](#phase-j--launch)
   - [Phase K — After launch (Steps 49–51)](#phase-k--after-launch)
6. [Appendices (ready-to-use details)](#6-appendices)
   - [A. Database tables (SQL)](#appendix-a--database-tables)
   - [B. Server API reference](#appendix-b--server-api-reference)
   - [C. Lemon Squeezy webhook handling](#appendix-c--lemon-squeezy-webhook-handling)
   - [D. Environment variables](#appendix-d--environment-variables)
   - [E. Code skeletons (server and app)](#appendix-e--code-skeletons)
   - [F. In-app error messages](#appendix-f--in-app-error-messages)
   - [G. Email templates](#appendix-g--email-templates)
   - [H. Manual test checklist](#appendix-h--manual-test-checklist)
   - [I. Launch-day checklist](#appendix-i--launch-day-checklist)
   - [J. Sources checked](#appendix-j--sources-checked)

---

## 1. The big picture

### What you will have at the end

| Part | What it is | Where it lives |
|---|---|---|
| **Desktop app 3.3.0** | Same app, plus a "VoiceFlow Pro key" field. With a key, cloud transcription and all AI features work **without a Groq account**. | Public GitHub repo (this repo) |
| **VoiceFlow Cloud server** | A small Flask server. It checks the user's key, checks their limits, calls Groq with **your** Groq key, counts usage, and returns the text. | **New private** GitHub repo `voiceflow-cloud`, hosted online |
| **Admin panel** | A protected web page for you only: customers, keys, usage, money, settings, kill switch. | Part of the server: `https://api.YOURDOMAIN.com/admin` |
| **Customer account page** | Customers log in with an emailed link to see usage, get a new key, and manage billing. | Part of the server: `https://api.YOURDOMAIN.com/account` |
| **Payments** | Lemon Squeezy sells the subscription, collects money and handles worldwide sales tax. It tells your server about every purchase (webhooks). | lemonsqueezy.com |
| **Website** | Your current site plus a Pricing page, legal pages, help and the video. | GitHub Pages (`docs/` folder) with your own domain |

### How the money flows

```mermaid
sequenceDiagram
    participant U as Customer
    participant W as Website (pricing page)
    participant LS as Lemon Squeezy
    participant S as VoiceFlow Cloud server
    participant E as Email (Resend)
    participant A as Desktop app
    participant G as Groq

    U->>W: Clicks "Get VoiceFlow Pro"
    W->>LS: Opens checkout
    U->>LS: Pays (card / PayPal)
    LS->>S: Webhook: subscription_created
    S->>S: Create customer + API key (store only its hash)
    S->>E: Send "Welcome, here is your key"
    E->>U: Email with key vf_live_...
    U->>A: Pastes key in Settings
    A->>S: POST /v1/transcribe or /v1/ai (Bearer vf_live_...)
    S->>S: Check key, subscription, limits
    S->>G: Call Groq with YOUR secret Groq key
    G-->>S: Text
    S->>S: Record usage (numbers only, never the words)
    S-->>A: Text
```

### The most important rules

1. **Your Groq key never goes inside the app.** It lives only on the server. The app only ever holds the customer's VoiceFlow key.
2. **You charge for the hosted service, not for the code.** The desktop app stays free and open source. Free users keep Local Whisper, their own Groq key and Ollama. That stays honest with your "100% free & open source" promise, and nobody can bypass payment by editing the app, because the paid part runs on your server.
3. **The server never stores what people say.** Audio and text are processed in memory and dropped. Only numbers are stored (seconds of audio, number of AI requests).
4. **Keep billing code in one file** (`billing.py`), so you can switch payment companies later without touching the rest.

### Rough timeline (one person, part time)

| Phase | Time |
|---|---|
| A + B (decide, fix, start code signing) | 1 week (code signing approval can take longer; start early) |
| C (accounts and services) | 2–3 days |
| D (server) | 2 weeks |
| E (admin panel) | 1 week |
| F (desktop app) | 1 week |
| G (website) | 3–4 days |
| H + I (testing + beta) | 2 weeks |
| J (launch) | 1–2 days |
| **Total** | **about 7–9 weeks** |

---

## 2. Decisions to make first

Make these choices before Step 1. My recommendation is in **bold**. You can change any of them.

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | Product name | Keep "VoiceFlow" / rename | **Check the trademark first (Step 1).** Another software company uses this name. |
| 2 | What is paid | Everything / only cloud features | **Only cloud features.** The app, Local Whisper, own Groq key and Ollama stay free. |
| 3 | Price | One-time / subscription | **Subscription: $5 per month or $48 per year, with a 7-day free trial.** |
| 4 | Payment company | Lemon Squeezy / Paddle / Stripe | **Lemon Squeezy.** It handles global sales tax, accepts sellers who get paid in Pakistan by bank, and is simple. Paddle is the backup. Stripe direct is not available in every country. |
| 5 | Server language | Flask / FastAPI | **Flask.** You already use it in `app.py`. Flask-Admin gives you an admin panel quickly. |
| 6 | Hosting | Railway / Render / VPS | **Railway** (server + PostgreSQL in one place, deploys from GitHub). Render is the backup. |
| 7 | Email sending | Resend / Postmark / SendGrid | **Resend** (simple API, free starter tier). |
| 8 | Customer login | Passwords / email link | **Email link ("magic link").** No passwords to store or reset. |
| 9 | Limits for Pro | Unlimited / fair use | **Fair use: 20 hours of cloud audio + 5,000 AI actions per month.** Real users need far less; this only stops abuse. |
| 10 | Platforms at launch | Windows + Linux / + Mac | **Windows + Linux.** Mac needs an Apple Developer account ($99/year) and notarization; do it later. |

### Why the price works (profit per customer)

Groq prices found on 18 Oct 2026 (third-party sites; confirm on Groq): Whisper Large v3 Turbo ≈ **$0.04 per hour of audio**
(billed at least **10 seconds per request**), `openai/gpt-oss-20b` ≈ **$0.075 / $0.30 per million tokens** (input/output).

| | Normal user | Heavy user (at the fair-use limit) |
|---|---|---|
| Dictations per month | 400 | 5,000 |
| Audio billed by Groq | ~1.1 hours (short clips count as 10 s) → **$0.05** | 20 hours → **$0.80** |
| AI actions | 400 × ~1,000 tokens → **$0.05** | 5,000 × ~1,500 tokens → **~$1.20** |
| **Groq cost** | **~$0.10** | **~$2.00** |
| Price paid | $5.00 | $5.00 |
| Lemon Squeezy fee (5% + $0.50) | $0.75 | $0.75 |
| **You keep (before payout fees and tax)** | **~$4.15** | **~$2.25** |

Yearly plan ($48): fee ≈ $2.90, so you keep ≈ $45 minus Groq costs.

---

## 3. Everything you need (accounts, tools, costs)

### Accounts to create

| Account | Why | Cost |
|---|---|---|
| Lemon Squeezy | Sell subscriptions, tax, invoices, refunds | 5% + $0.50 per sale, plus payout fees (higher for non-US banks) |
| Groq (company/paid tier) | AI for paying users | Pay per use (see table above) |
| Railway (or Render) | Host the server + database | About $5–20 per month at the start |
| Neon (optional) | Use only if you want the database outside Railway | Free tier to start |
| Resend | Send emails (keys, login links) | Free tier to start |
| Domain registrar (Cloudflare, Namecheap, Porkbun) | Your own domain, e.g. `getYOURNAME.com` | About $10–15 per year |
| Business inbox (Zoho Mail free, or ImprovMX forwarding to Gmail) | `support@YOURDOMAIN.com` | Free |
| Certum (code signing) | Remove "Unknown publisher" on Windows | About €25–70 per year (open-source certificate, user reports) |
| Microsoft Store developer (optional, later) | Extra download channel, trusted installs | Free for individuals |
| Sentry | Error alerts from the server | Free tier |
| UptimeRobot or Better Stack | Alert you if the server goes down | Free tier |
| GitHub (you have it) | Code, CI, releases, website | Free |

### Tools to install on your PC

- Python 3.11+ (you have it), Git, VS Code
- Windows SDK (for `signtool.exe`) and Certum **SimplySign Desktop** (for signing)
- Inno Setup 6 (you use it already)
- PostgreSQL client (optional, for checking the database), or use Railway's web viewer

### Python packages for the server

```text
flask>=3.0,<4
flask-sqlalchemy>=3.1
flask-migrate>=4.0
psycopg[binary]>=3.2
flask-admin>=2.0,<3
flask-login>=0.6
flask-limiter>=3.5
flask-wtf>=1.2
pyotp>=2.9
qrcode>=7.4
groq>=0.11,<1
httpx>=0.27
resend>=2.0
itsdangerous>=2.2
sentry-sdk[flask]>=2.0
gunicorn>=22
python-dotenv>=1.0
```

### Money summary

| Type | Amount |
|---|---|
| One-time / yearly | Domain ~$12, code signing ~€25–70 |
| Monthly fixed | ~$5–20 (hosting); everything else free at the start |
| Per customer | ~$0.10–2.00 Groq + Lemon Squeezy fee |

---

## 4. Progress tracker

Copy this list into a GitHub issue or keep ticking it here.

- [ ] Step 1 — Check the name (trademark) 👤 you
- [x] Step 2 — Final plans and prices ✅ done
- [ ] Step 3 — Lemon Squeezy account 👤 you
- [x] Step 4 — Licence files ✅ done
- [x] Step 5 — Fix wrong website text ✅ done
- [x] Step 6 — Fix small app issues ✅ done
- [ ] Step 7 — Code-signing certificate 👤 you
- [ ] Step 8 — Domain + business email 👤 you
- [ ] Step 9 — Groq company account 👤 you
- [ ] Step 10 — Hosting + database 👤 you
- [ ] Step 11 — Email sending (Resend) 👤 you
- [ ] Step 12 — Monitoring 👤 you
- [x] Step 13 — Server repo + skeleton ✅ done
- [x] Step 14 — Database tables ✅ done
- [x] Step 15 — API keys ✅ done
- [x] Step 16 — `/v1/me` ✅ done
- [x] Step 17 — `/v1/transcribe` ✅ done
- [x] Step 18 — `/v1/ai` ✅ done
- [x] Step 19 — Limits, rate limits, cost cap, kill switch ✅ done
- [x] Step 20 — Lemon Squeezy webhook ✅ done
- [x] Step 21 — Emails ✅ done
- [x] Step 22 — Customer account page ✅ done
- [ ] Step 23 — Deploy the test server 👤 you
- [x] Step 24 — Admin login with 2FA ✅ done
- [x] Step 25 — Admin dashboard ✅ done
- [x] Step 26 — Customers and keys pages ✅ done
- [x] Step 27 — Usage, webhook log, audit log ✅ done
- [x] Step 28 — Admin settings ✅ done
- [x] Step 29 — Store the VoiceFlow key safely ✅ done
- [x] Step 30 — Cloud client in the app ✅ done
- [x] Step 31 — Route AI + transcription through the cloud ✅ done
- [x] Step 32 — "VoiceFlow Pro" settings card ✅ done
- [x] Step 33 — Friendly errors ✅ done
- [x] Step 34 — Privacy text, How to Use, onboarding ✅ done
- [x] Step 35 — App tests + version 3.3.0 ✅ done
- [x] Step 36 — Pricing page ✅ done
- [x] Step 37 — Thank-you page ✅ done
- [x] Step 38 — Legal pages ✅ done
- [ ] Step 39 — Help, contact, video, analytics, SEO 🟡 help, contact and SEO done; you upload the video and add analytics
- [x] Step 40 — Automated tests ✅ done
- [ ] Step 41 — Full purchase test (test mode) 👤 you
- [ ] Step 42 — Manual tests on clean PCs 👤 you
- [ ] Step 43 — Security check 🟡 done in code and tests; recheck on the live server
- [ ] Step 44 — Private beta 👤 you
- [ ] Step 45 — Fix beta issues 👤 you
- [ ] Step 46 — Switch to live mode 👤 you
- [ ] Step 47 — Signed release 👤 you
- [ ] Step 48 — Announce 👤 you
- [ ] Step 49 — Daily and weekly routine 👤 you
- [ ] Step 50 — Support and refunds 👤 you
- [ ] Step 51 — Monthly review 👤 you

---

## 5. The steps

## Phase A — Decide and protect

### Step 1 — Check the name "VoiceFlow" (trademark)

**Goal:** Make sure you can sell under this name before you buy a domain, a certificate or print anything.

**Why:** A Toronto company, **Voiceflow Inc.** (voiceflow.com), sells AI agent-building software. A US trademark application for **VOICEFLOW** (serial **90369401**, filed Dec 2020, owner Voiceflow Inc., covering software) exists. A paid product with the same name in the same area (software, voice, AI) could get a complaint, and then you would have to rename everything after launch, which is expensive.

**Do this:**
1. Search the name in these free databases and write down what you find:
   - USPTO: https://tmsearch.uspto.gov (search `VOICEFLOW`, also check serial 90369401 status)
   - WIPO Global Brand Database: https://branddb.wipo.int
   - Your home country's trademark office (for Pakistan: IPO-Pakistan, https://ipo.gov.pk)
2. Search app stores and Google for "VoiceFlow dictation", "Voice Flow app".
3. Decide:
   - **Option A — Rename now (recommended if the search shows an active mark in software).** Pick 3–5 new names, search each one the same way, and check that the `.com` domain is free.
   - **Option B — Keep the name.** Only after a trademark lawyer tells you it is safe for your country and your markets.
4. If you rename, change only the **visible** name (website, window title, installer name, logo text). Keep internal names the same so existing users are not broken:
   - keyring service name `VoiceFlow`, config folder `~/.voiceflow`, mutex name, API paths. These stay as they are.

**Done when:**
- [ ] Search results saved (screenshots in a private folder)
- [ ] Final product name chosen
- [ ] `.com` domain for that name is available (buy it in Step 8)

**Time:** 1–2 days · **Cost:** free (lawyer optional)

---

### Step 2 — Final plans and prices

**Goal:** Write down exactly what each plan includes.

**Do this:**
1. Use this table (change numbers if you like):

   | Plan | Price | Includes |
   |---|---|---|
   | **Free** | $0 | Whole app, Local Whisper (offline), own Groq key (BYOK), Ollama offline AI, History, File Transcription (local) |
   | **Pro Monthly** | $5 / month | Everything in Free + VoiceFlow Cloud transcription + AI Polish, Voice Edit, Grammar Fix and Smart Reply **without any Groq account**. Fair use: 20 h audio + 5,000 AI actions per month. 7-day free trial. |
   | **Pro Yearly** | $48 / year | Same as Pro Monthly, 2 months free |

2. Decide the **refund rule**: recommended "Full refund within 14 days of the first payment, no questions asked."
3. Decide **what happens at the limit**: recommended "Cloud features pause until next month; Local Whisper keeps working; you can email support for a one-time top-up."
4. Write these into a short text file. You will copy the text into the Pricing page (Step 36), the Terms (Step 38) and Lemon Squeezy (Step 3).

**Done when:**
- [ ] Plans, prices, trial, refund rule and limit rule written down

**Time:** 1 hour · **Cost:** free

---

### Step 3 — Create the Lemon Squeezy account and products

**Goal:** Be able to take payments.

**Do this:**
1. Check that you can be paid: open https://docs.lemonsqueezy.com/help/getting-started/supported-countries and confirm your country is on the **bank payout** list (Pakistan was on it on 18 Oct 2026) or that you have PayPal.
2. Sign up at https://lemonsqueezy.com. Create a **Store** with your product name.
3. Store settings:
   - Currency: USD
   - Support email: `support@YOURDOMAIN.com` (create it in Step 8; you can update later)
   - Payout: add your bank account (USD) or PayPal
4. Start **store activation** (identity check + review). They review your website, so they will want to see a pricing page and Terms/Privacy/Refund pages. You can submit after Steps 36–38 are live; create the account now so you can use **Test mode** while building.
5. In **Test mode**, create the product:
   - Product name: `VoiceFlow Pro`
   - Type: **Subscription**
   - Variant 1: `Monthly` – $5 every 1 month – **free trial 7 days**
   - Variant 2: `Yearly` – $48 every 1 year – **free trial 7 days**
   - After-purchase **button link** / redirect: `https://YOURDOMAIN.com/thank-you.html`
6. Write down the two **variant IDs** (you will put them in environment variables in Step 10).
7. Settings → API → create a **test API key** (store it in your password manager).
8. Webhooks: you will add the webhook URL in Step 20 after the server exists.
9. Later (Step 46) repeat 5–8 in **Live mode**.

**Note:** Lemon Squeezy was bought by Stripe and is moving toward "Stripe Managed Payments". It still worked as a standalone service in 2026. Keeping all payment code in one file (`billing.py`, Step 20) means a later switch to Paddle or Stripe Managed Payments only changes that one file.

**Done when:**
- [ ] Store created, payout method added
- [ ] Test-mode product with Monthly and Yearly variants and trial
- [ ] Variant IDs and test API key saved safely

**Time:** 2–3 hours (activation review can take days) · **Cost:** free until you sell

---

### Step 4 — Add licence files

**Goal:** Make "open source" true and legal. Right now **the repo has no LICENSE file**, which legally means "all rights reserved", even though the website says "100% Free & Open Source".

**Do this:**
1. Choose a licence for the **desktop app**:
   - **MIT** (recommended): simple, anyone can use the code. Your income comes from the hosted service, which is not in this repo.
   - **GPL-3.0**: others must share their changes too.
2. Create `LICENSE` in the repo root with the full licence text and `Copyright (c) 2026 Hafiz Muhammad`.
3. Create `THIRD_PARTY_NOTICES.md` listing the licences of bundled packages:
   ```bash
   pip install pip-licenses
   pip-licenses --from=mixed --format=markdown --with-urls > THIRD_PARTY_NOTICES.md
   ```
   Note: the Linux build bundles **PyQt5 (GPL)**. That is fine as long as the source code stays public (it is).
4. Add a "License" section to `README.md`.
5. The **server repo (Step 13) stays private** and gets no open-source licence.

**Done when:**
- [ ] `LICENSE` and `THIRD_PARTY_NOTICES.md` committed
- [ ] README mentions the licence

**Time:** 1 hour · **Cost:** free

---

## Phase B — Fix what users already see

### Step 5 — Fix the wrong text on the website

**Goal:** The website must match the app. Paying customers will complain (and Lemon Squeezy reviewers may notice) if it doesn't.

**Do this (file: `docs/index.html`, `docs/style.css`):**
1. **Wrong shortcut.** The "Selection-Based AI Feature" card says *"highlight the text, press Ctrl+Shift"*. In the app, Ctrl+Shift is **Smart Reply**. Change it to:
   - "Select text, hold **Alt + Shift** and say what to change (Voice Edit)."
   - "Select text and press **Ctrl + Space** to fix grammar instantly."
   - Update the three bullet points under it the same way.
2. **Wrong privacy promise.** The "Explicit AI Control" card says *"only the exact text you manually highlight is sent to the Groq API. Nothing else is ever transmitted."* That is not true when AI Polish, Smart Reply or the Groq speech engine are on. Use the same honest wording as the app's own privacy card (`templates/index.html`, "Your Privacy is Guaranteed").
3. **Linux button hard to read.** The "Download for Linux Ubuntu" button has dark text on a dark background. Fix the `.btn-download.linux` colours in `docs/style.css` so the text is light.
4. **Mac.** CI builds a Mac zip but the site does not offer it. Decide (recommended: remove the macOS job from the release step until you can sign it, or label it "Experimental, unsigned").
5. Replace the "HM" avatar with a real photo or the logo (optional but more trustworthy).

**Done when:**
- [ ] All three text/style issues fixed and pushed
- [ ] Mac decision made

**Time:** 2 hours · **Cost:** free

---

### Step 6 — Fix small app issues before launch

**Goal:** First impressions matter.

**Do this:**
1. **"How to Use" tab is cut off** at the default window size (600×750): the top bar shows "How t…". In `static/css/style.css`, inside `@media (max-width: 640px)`, make the nav scroll or shrink: allow wrapping (`flex-wrap: wrap`) or reduce padding/font-size, or rename the tab to "Help".
2. **Password-field protection** (left over from Phase 5 in `plans/plans.md`): never copy or rewrite text in password fields. If this is too much work now, write it in "Known limitations".
3. Run the app on a clean Windows user account and click through every screen once. Write down anything odd.
4. Run the tests: `python -m unittest discover -s tests -v` → all pass.

**Done when:**
- [ ] Tab bar fits at 600 px
- [ ] Password fields handled or listed as a known limitation
- [ ] Tests pass

**Time:** 1 day · **Cost:** free

---

### Step 7 — Get a code-signing certificate (start now, it takes time)

**Goal:** Windows shows **your name** as the publisher instead of "Unknown publisher", and fewer antivirus programs block the app.

**Options (checked 18 Oct 2026):**

| Option | Cost | Who can get it | Notes |
|---|---|---|---|
| **Certum "Open Source Code Signing"** (recommended) | ~€25–70/year (user reports) | Individuals worldwide with ID | Cloud signing with SimplySign. For open-source projects (Step 4 makes you eligible). |
| Azure Artifact Signing (Trusted Signing) | $9.99/month | Individuals only in **USA/Canada**; companies in USA/Canada/EU/UK | Easiest if eligible |
| Microsoft Store (MSIX) | Free | Individuals worldwide | Store signs MSIX packages for you; needs MSIX packaging and testing |
| Standard OV certificate (Sectigo, SSL.com, Certum standard) | ~$150–400/year | Anyone | Same result, more expensive |

**Do this:**
1. Buy the Certum Open Source Code Signing certificate (cloud/SimplySign version) from Certum's official shop.
2. Complete identity verification (passport/ID; they may need proof that you maintain the open-source project, e.g. the GitHub link).
3. Install **SimplySign Desktop** and the **Windows SDK** (`signtool.exe`).
4. Test-sign a file:
   ```powershell
   signtool sign /fd sha256 /tr http://time.certum.pl /td sha256 /n "YOUR CERTIFICATE NAME" dist\VoiceFlow.exe
   signtool verify /pa /v dist\VoiceFlow.exe
   ```
5. Add signing to the installer. In Inno Setup: **Tools → Configure Sign Tools → Add** a tool named `certum` with:
   ```text
   signtool sign /fd sha256 /tr http://time.certum.pl /td sha256 /n "YOUR CERTIFICATE NAME" $f
   ```
   Then in `VoiceFlow.iss` under `[Setup]` add:
   ```ini
   SignTool=certum
   SignedUninstaller=yes
   ```
6. Plan your **release routine** (used in Step 47): build on your PC → sign `dist\VoiceFlow.exe` → compile the installer (Inno signs setup + uninstaller) → upload to the GitHub release.
7. Know this: even signed apps can show SmartScreen for the first weeks until enough people download them ("reputation"). Signing still matters: the publisher name is shown and reputation builds faster. If Defender flags the app, submit it at https://www.microsoft.com/en-us/wdsi/filesubmission.

**Done when:**
- [ ] Certificate issued
- [ ] Test signature verifies
- [ ] Inno Setup signs installer and uninstaller

**Time:** 1 hour of work + several days waiting · **Cost:** ~€25–70/year

---

### Step 8 — Domain name and business email

**Goal:** A professional address for the website, the server and support.

**Do this:**
1. Buy the domain (from Step 1), e.g. at Cloudflare Registrar, Namecheap or Porkbun.
2. Plan subdomains:
   - `YOURDOMAIN.com` and `www.YOURDOMAIN.com` → website (GitHub Pages)
   - `api.YOURDOMAIN.com` → VoiceFlow Cloud server (Railway, Step 10)
3. Connect the website (GitHub Pages):
   - Create the file `docs/CNAME` containing just `YOURDOMAIN.com`
   - DNS: `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`; `CNAME` for `www` → `hafizmuhammadshah42895.github.io`
   - GitHub repo → Settings → Pages → Custom domain → `YOURDOMAIN.com` → tick **Enforce HTTPS**
4. Business email: create `support@YOURDOMAIN.com` (Zoho Mail free, or ImprovMX forwarding to your Gmail). Also `hello@` or `billing@` if you like.
5. Update links that point to the old address: `templates/index.html` sidebar "Official Website", README, video end card (optional).

**Done when:**
- [ ] `https://YOURDOMAIN.com` shows the website with a padlock
- [ ] You can send and receive at `support@YOURDOMAIN.com`

**Time:** 2–3 hours (+ DNS waiting) · **Cost:** ~$10–15/year

---

## Phase C — Set up the online services

### Step 9 — Groq company account

**Goal:** A Groq account that can safely serve all paying customers.

**Do this:**
1. Create a **new Groq organization** just for VoiceFlow Cloud (not your personal one) at https://console.groq.com.
2. Add billing and move to the paid/developer tier so you get **higher rate limits**. Check the "Limits" page for `whisper-large-v3-turbo` and `openai/gpt-oss-20b` and write the numbers down; they decide how many customers you can serve at the same time.
3. **Data controls:** open Settings → Data Controls and turn **off** any storage/logging you can (Groq's docs say inference data is not stored by default, but abuse logs can be kept up to 30 days unless you opt out). Write the final setting into your Privacy Policy (Step 38).
4. Create **two API keys**: `voiceflow-cloud-test` and `voiceflow-cloud-live`. Store them in your password manager. They will only ever be put into server environment variables.
5. Set up spending alerts or limits if Groq offers them, and also use your own server cost cap (Step 19).
6. **Get written permission.** Groq's Services Agreement (effective Oct 2025) allows making the services available to end users through your application (section 3.1), but it also forbids reselling the Cloud Services "except as expressly approved by Groq" (section 6.3c). Email Groq support/sales:
   > "We run VoiceFlow, a desktop dictation app. Paying subscribers use our hosted service, which calls GroqCloud on our servers with our own API key (users never get Groq keys). Is this use allowed under the Services Agreement? Please confirm in writing."
   Keep the reply. If Groq says no, alternatives with similar models are OpenAI, Deepgram/AssemblyAI (speech), or Together/Fireworks (text). Only `groq_client.py` would change.
7. Read Groq's Acceptable Use Policy and copy its rules into your Terms (Step 38) so your users follow them too.

**Done when:**
- [ ] Separate Groq org with billing and paid limits
- [ ] Data controls set
- [ ] Test and live keys saved (never in Git)
- [ ] Written OK from Groq saved

**Time:** 1–2 hours (+ waiting for Groq's answer) · **Cost:** pay per use

---

### Step 10 — Hosting and database

**Goal:** A place on the internet where the server runs, with a database, for **test** and **live**.

**Do this (Railway):**
1. Sign up at https://railway.app with GitHub.
2. Create a project `voiceflow-cloud` with **two environments**: `test` and `production`.
3. In each environment add a **PostgreSQL** database.
4. Add a service linked to your private GitHub repo `voiceflow-cloud` (created in Step 13). Deploy branch: `main` for production; `develop` for test (or deploy test manually).
5. Start command:
   ```bash
   gunicorn -w 2 -k gthread --threads 8 -t 120 "app:create_app()"
   ```
6. Add environment variables from [Appendix D](#appendix-d--environment-variables) (different values for test and production).
7. Custom domains: production → `api.YOURDOMAIN.com`; test → the free Railway URL is fine. Add the CNAME record Railway shows you at your DNS provider.
8. **Backups:** turn on database backups (Railway Postgres backups, or use Neon which has point-in-time restore). Write down how to restore; you will test a restore in Step 51.
9. Set the region close to most users and to Groq (US is fine for most).

**Done when:**
- [ ] Test and production environments exist with PostgreSQL
- [ ] `api.YOURDOMAIN.com` points to production (after Step 23 it will answer)
- [ ] Backups switched on

**Time:** 2–3 hours · **Cost:** ~$5–20/month

---

### Step 11 — Email sending (Resend)

**Goal:** The server can send keys, login links and billing emails that land in the inbox, not spam.

**Do this:**
1. Sign up at https://resend.com.
2. Add your domain (use a subdomain like `mail.YOURDOMAIN.com` if you want to keep it separate).
3. Add the DNS records Resend shows (SPF, DKIM, and optionally DMARC: `v=DMARC1; p=none; rua=mailto:support@YOURDOMAIN.com`). Wait until Resend shows **Verified**.
4. Create an API key with "sending access" only. Put it in `RESEND_API_KEY` (Appendix D).
5. Sender address: `VoiceFlow <no-reply@YOURDOMAIN.com>`; Reply-To: `support@YOURDOMAIN.com`.
6. Send yourself a test email from the Resend dashboard and check it in Gmail and Outlook (not in spam).

**Done when:**
- [ ] Domain verified
- [ ] Test email arrives in the inbox

**Time:** 1 hour · **Cost:** free tier to start

---

### Step 12 — Monitoring (know about problems before customers tell you)

**Goal:** Get an alert when the server breaks or goes down.

**Do this:**
1. **Sentry:** create a free account and a Flask project. Copy the DSN into `SENTRY_DSN`. In the server, call `sentry_sdk.init(dsn=..., send_default_pii=False, traces_sample_rate=0.1)`. Make sure **request bodies are not sent** (they contain users' words): set `max_request_body_size="never"`.
2. **Uptime:** in UptimeRobot (or Better Stack) add an HTTP monitor for `https://api.YOURDOMAIN.com/healthz` every 5 minutes, with email (and phone app) alerts.
3. **Groq:** check the Groq console usage page weekly (Step 49).
4. **Lemon Squeezy:** turn on email notifications for new sales, failed payments and refunds.

**Done when:**
- [ ] A test error shows up in Sentry
- [ ] Uptime monitor is green and alerts reach your phone

**Time:** 1 hour · **Cost:** free

---

## Phase D — Build the VoiceFlow Cloud server

> All server code goes in a **new private repo**: `voiceflow-cloud`. Never put it in the public app repo.
> Code to start from is in [Appendix E](#appendix-e--code-skeletons).

### Step 13 — Create the private repo and the project skeleton

**Do this:**
1. On GitHub create a **private** repo `voiceflow-cloud`.
2. Create this structure:
   ```text
   voiceflow-cloud/
   ├── app/
   │   ├── __init__.py        # create_app(): config, db, blueprints, admin, limiter, sentry
   │   ├── config.py          # reads environment variables
   │   ├── models.py          # database tables (Step 14)
   │   ├── keys.py            # create/hash/check API keys (Step 15)
   │   ├── access.py          # who has access, limits (Step 19)
   │   ├── groq_client.py     # the ONLY file that talks to Groq
   │   ├── api.py             # /v1/me, /v1/transcribe, /v1/ai (Steps 16–18)
   │   ├── billing.py         # the ONLY file that knows Lemon Squeezy (Step 20)
   │   ├── emails.py          # all emails (Step 21)
   │   ├── account.py         # customer account pages (Step 22)
   │   ├── admin/             # admin panel (Phase E)
   │   └── templates/         # HTML for account + admin pages
   ├── migrations/            # created by Flask-Migrate
   ├── tests/
   ├── requirements.txt
   ├── .env.example           # names of variables, NO real values
   ├── .gitignore             # must include .env
   └── README.md
   ```
3. `.gitignore` must contain: `.env`, `__pycache__/`, `.venv/`, `*.sqlite`.
4. Add a GitHub Actions workflow that runs `pytest` on every push.
5. Add `GET /healthz` that returns `{"ok": true}` (and checks the database with `SELECT 1`).
6. Run locally: `flask --app app:create_app run --port 8080` → open `http://localhost:8080/healthz`.

**Done when:**
- [ ] Private repo exists, CI runs, `/healthz` works locally

**Time:** half a day

---

### Step 14 — Database tables

**Do this:**
1. Create the models in `app/models.py` matching [Appendix A](#appendix-a--database-tables): `users`, `subscriptions`, `api_keys`, `plans`, `usage_events`, `webhook_events`, `admin_users`, `audit_log`, `settings`.
2. Create the first migration:
   ```bash
   flask --app app:create_app db init
   flask --app app:create_app db migrate -m "initial tables"
   flask --app app:create_app db upgrade
   ```
3. Add a command that inserts the default plans and settings (`flask seed`):
   - `free`: 0 audio, 0 AI (cloud not included)
   - `pro`: 72,000 audio seconds (20 h), 5,000 AI requests, 25 MB max file
   - `comp`: same as `pro` (for free accounts you give away)
4. Every deploy runs `flask db upgrade` first (Railway "pre-deploy command").

**Done when:**
- [ ] Tables exist in the test database; plans are seeded

**Time:** half a day

---

### Step 15 — API keys (create, store safely, check)

**Goal:** Every customer gets a secret key like `vf_live_Xy3...`. The database stores only a **hash** of it, so even a database leak does not reveal keys.

**Rules:**
- Format: `vf_live_` + 32 random characters (`vf_test_` in the test environment).
- Store: `prefix` (first 12 chars), `key_hash` (SHA-256 hex), `last4`, `created_at`, `last_used_at`, `revoked_at`.
- Show the full key **only once** (in the welcome email and on the account page right after creating it).
- One active key per customer. Creating a new one revokes the old one.
- Check keys with the `require_key` decorator ([Appendix E](#e1-server-keyspy)): read `Authorization: Bearer ...`, hash it, look it up, check `revoked_at IS NULL`, then check access (Step 19).

**Do this:**
1. Write `app/keys.py` from Appendix E.
2. Write tests: valid key works; wrong key → 401; revoked key → 401; key from a user without access → 402.

**Done when:**
- [ ] Tests for keys pass

**Time:** half a day

---

### Step 16 — `GET /v1/me` (who am I, how much is left)

**Goal:** The app can show plan, status and usage.

**Do this:**
1. Implement exactly as in [Appendix B](#appendix-b--server-api-reference).
2. Include `announcement` and `min_app_version` from the `settings` table (Step 28), so you can talk to all users from the admin panel.

**Done when:**
- [ ] Returns correct numbers for a test user

**Time:** 2 hours

---

### Step 17 — `POST /v1/transcribe` (cloud speech-to-text)

**Goal:** Same result as the app's current Groq transcription, but using your Groq key.

**Do this:**
1. Accept `multipart/form-data`: `file` (required), `language` (optional, e.g. `en`, `ur`), `prompt` (optional, max 1,000 characters; the app sends its custom vocabulary here).
2. Reject files larger than the plan's `max_file_mb` (25 MB) with **413**.
3. Check the monthly audio limit **before** calling Groq; if used ≥ limit → **429 `quota_exceeded`**.
4. Call Groq with model **`whisper-large-v3-turbo`** (same as `voiceflow_core/transcription.py`) and `response_format="verbose_json"` to get the audio `duration`.
5. Billed seconds = `max(10, ceil(duration))` (Groq bills at least 10 s per request).
6. Insert a `usage_events` row (kind `audio`, units = billed seconds, estimated cost = seconds / 3600 × $0.04).
7. Return `{"text": ..., "billed_seconds": ...}`.
8. **Never** save the file to disk if you can avoid it (read into memory); if a temp file is needed, delete it in `finally`.
9. **Never** log the text.

**Done when:**
- [ ] A WAV recorded by the app returns the right text
- [ ] Usage is recorded; limit and size errors work

**Time:** 1 day

---

### Step 18 — `POST /v1/ai` (AI Polish, Voice Edit, Grammar Fix, Smart Reply)

**Goal:** One endpoint that replaces the Groq call in `LLMService._chat` in the app.

**Do this:**
1. Accept JSON: `system` (max 6,000 chars), `text` (max 8,000 chars), `temperature` (0–1).
2. The **server chooses the model** (`openai/gpt-oss-20b`, same as `voiceflow_core/llm.py`) and sets `max_tokens` (e.g. 1,024). Clients cannot pick models; this keeps costs predictable.
3. Check the monthly AI request limit before calling Groq.
4. Record a usage event (kind `ai`, units = 1, store token counts from Groq's `usage` for cost estimates).
5. Return `{"text": ...}`.

**Done when:**
- [ ] AI Polish, Voice Edit and Smart Reply work through this endpoint (tested in Step 31)

**Time:** half a day

---

### Step 19 — Limits, rate limits, daily cost cap and kill switch

**Goal:** Protect your money and the service.

**Do this (`app/access.py`):**
1. **Who has access** (`has_access(user)`), returns True when **any** is true and the user is not blocked:
   - subscription status is `on_trial`, `active` or `past_due` (Lemon Squeezy retries failed payments for about two weeks; keep access during that time)
   - status is `cancelled` and `ends_at` is in the future (they paid until then)
   - `comp_until` (free access you gave) is in the future
   - Status `paused`, `unpaid`, `expired` or no subscription → **no access (402)**
2. **Monthly limits:** calendar month in UTC. `used = SUM(units) FROM usage_events WHERE user_id = ? AND kind = ? AND created_at >= first day of month`. Limit = user override if set, else plan limit.
3. **Rate limits** (Flask-Limiter, keyed by API key): 30 requests/minute and 1,000/day per key; 10/minute per IP for `/account/login`.
4. **Daily cost cap (whole service):** if today's estimated Groq cost (sum of `est_cost_usd`) is above `daily_cost_cap_usd` (setting, e.g. $20), return **503 `service_paused`** and email you once.
5. **Kill switch:** setting `cloud_enabled`. If `false`, all `/v1/transcribe` and `/v1/ai` calls return **503** with the maintenance message. Use this if something goes wrong (Groq outage, abuse, bug).
6. Per-user **block** flag (admin can block abusers instantly).

**Done when:**
- [ ] Tests for each access rule, limit, rate limit, cost cap and kill switch pass

**Time:** 1 day

---

### Step 20 — Lemon Squeezy webhook (purchases create keys automatically)

**Goal:** When someone buys, cancels, or fails to pay, your database updates by itself.

**Do this (`app/billing.py`):**
1. Route `POST /webhooks/lemonsqueezy`.
2. **Verify the signature first** (header `X-Signature` = HMAC-SHA256 hex of the **raw** body with your signing secret). If wrong → 401. Code in [Appendix E3](#e3-server-billingpy-webhook-signature--dispatch).
3. Save every event in `webhook_events` (name, payload, status). Use the SHA-256 of the raw body as a unique id so the same event is never processed twice.
4. Handle events as in [Appendix C](#appendix-c--lemon-squeezy-webhook-handling). In short: `subscription_created` and `subscription_updated` → upsert user + subscription; first time → create key + send welcome email. `subscription_payment_failed` → email "update your card". `order_refunded` → email you (you decide in the admin panel).
5. Always return **200** quickly after saving; if processing fails, mark the event `failed` so you can retry from the admin panel (Step 27).
6. In Lemon Squeezy (Test mode) → Settings → Webhooks → add `https://YOUR-TEST-SERVER/webhooks/lemonsqueezy`, a long random **signing secret**, and tick: `subscription_created`, `subscription_updated`, `subscription_cancelled`, `subscription_resumed`, `subscription_expired`, `subscription_paused`, `subscription_unpaused`, `subscription_payment_failed`, `order_refunded`.
7. Map variant IDs to plans with env variables `LS_VARIANT_PRO_MONTHLY` and `LS_VARIANT_PRO_YEARLY` → plan `pro`.

**Done when:**
- [ ] A test purchase creates a user, a subscription and a key, and sends the email
- [ ] Cancelling in test mode updates the status

**Time:** 1–2 days

---

### Step 21 — Emails

**Do this (`app/emails.py`, texts in [Appendix G](#appendix-g--email-templates)):**
1. **Welcome + key** (after first purchase)
2. **Login link** (account page; valid 15 minutes)
3. **New key created** (after the user rotates the key or you issue one)
4. **Payment failed** (with the "update payment method" link from Lemon Squeezy)
5. **Subscription cancelled** (access until `ends_at`)
6. **Usage at 80%** and **limit reached** (optional, send at most once per month)
7. **Admin alerts to you:** refund, daily cost cap hit, webhook failures
8. Every email: plain, short, has `support@` reply address, and never contains the user's dictated text.

**Done when:**
- [ ] Each email sent once in test mode and checked on phone + desktop

**Time:** 1 day

---

### Step 22 — Customer account page

**Goal:** Customers can help themselves without emailing you.

**Pages (`app/account.py`):**
1. `/account/login` – enter email → if a customer exists, send a login link (always show the same message, so people cannot test which emails are customers).
2. `/account/verify?token=...` – signed token (itsdangerous, 15 minutes) → session cookie (`Secure`, `HttpOnly`, `SameSite=Lax`).
3. `/account` – shows: email, plan, status, renews/ends date, usage bars (audio hours, AI actions), key info (`vf_live_abcd…wxyz`, last used).
4. Button **"Create new key"** → revokes old key, shows the new key **once** with a Copy button, sends email.
5. Button **"Manage billing"** → redirect to Lemon Squeezy `urls.customer_portal` (get a fresh one from the Lemon Squeezy API, because those links expire after 24 hours).
6. `/account/logout`.
7. Use CSRF protection (Flask-WTF) on all forms.

**Done when:**
- [ ] A test customer can log in, see usage, rotate the key and open billing

**Time:** 1–2 days

---

### Step 23 — Deploy the test server

**Do this:**
1. Push to the test branch → Railway deploys → `flask db upgrade` runs.
2. Open `https://YOUR-TEST-SERVER/healthz` → `{"ok": true}`.
3. Point the Lemon Squeezy **test** webhook to it.
4. Make a test purchase with Lemon Squeezy's test card. Check: user, subscription and key are in the database; the email arrives.
5. Call the API with curl:
   ```bash
   curl -H "Authorization: Bearer vf_test_..." https://YOUR-TEST-SERVER/v1/me
   curl -H "Authorization: Bearer vf_test_..." -F "file=@test.wav" https://YOUR-TEST-SERVER/v1/transcribe
   curl -H "Authorization: Bearer vf_test_..." -H "Content-Type: application/json" \
        -d "{\"system\":\"Fix grammar.\",\"text\":\"she dont know\",\"temperature\":0}" https://YOUR-TEST-SERVER/v1/ai
   ```

**Done when:**
- [ ] All three calls work on the online test server

**Time:** half a day

---

## Phase E — Build the admin panel

> URL: `https://api.YOURDOMAIN.com/admin`. Only you can log in.
> Build it with **Flask-Admin 2.x** (ready-made tables, search, edit) plus a few custom pages.

### Step 24 — Admin login with two-factor authentication (2FA)

**Do this:**
1. Table `admin_users` (email, password hash, TOTP secret).
2. Command `flask create-admin you@YOURDOMAIN.com` → asks for a password (stored with `werkzeug.security.generate_password_hash`) → shows a QR code for Google Authenticator / Microsoft Authenticator (`pyotp` + `qrcode`).
3. Login page: email + password + 6-digit code. All three must be right.
4. Rate limit: 5 tries per 15 minutes per IP. Write every login (success/fail) to `audit_log`.
5. Session timeout: 8 hours. Cookie `Secure`, `HttpOnly`.
6. Every `/admin` page requires login (Flask-Login `@login_required`; for Flask-Admin views override `is_accessible()`).
7. Save **backup codes** (or a second authenticator) so you can't lock yourself out.

**Done when:**
- [ ] You can log in only with password + code

**Time:** 1 day

---

### Step 25 — Dashboard page (numbers at a glance)

**Show these cards (custom Flask-Admin `BaseView`):**
- Active subscribers (Pro), people on trial, cancelled (still active until end date)
- **MRR** (monthly recurring revenue): monthly subs × $5 + yearly subs × $4
- New customers: today / last 7 days / last 30 days
- Cancellations this month (churn)
- Cloud usage today and this month: audio hours, AI requests
- **Estimated Groq cost** today and this month (sum of `est_cost_usd`) vs. revenue
- Errors in last 24 hours (failed usage events, failed webhooks)
- Top 10 customers by usage this month (to spot abuse)
- Service status: kill switch on/off, daily cost cap, Groq last success time

**Done when:**
- [ ] Numbers match a manual count in the database

**Time:** 1 day

---

### Step 26 — Customers and keys pages (with actions)

**Customers list:** search by email; columns: email, plan, status, renews/ends, audio used, AI used, created, blocked.

**Customer detail page with buttons:**
- **Issue new key** (revokes old, emails the new one)
- **Revoke key** (instant)
- **Give free access until…** (sets `comp_until`, e.g. for beta testers, friends, press)
- **Change limits** (override audio seconds / AI requests for this user)
- **Block / Unblock** (abuse)
- **Add note** (support history)
- **Open in Lemon Squeezy** (link to the customer/subscription there for refunds)
- **Delete customer data** (for privacy/GDPR requests: delete user, keys and usage; keep anonymous totals)

**Keys list:** prefix, last4, customer, created, last used, revoked.

**Every action** writes a row in `audit_log` (who, what, when, details).

**Done when:**
- [ ] Each button works on a test customer and shows in the audit log

**Time:** 2 days

---

### Step 27 — Usage, webhook log, audit log

1. **Usage page:** per day, last 30 days: audio hours, AI requests, estimated cost. Button **Export CSV**.
2. **Webhook log:** event name, received time, status (`processed` / `failed` / `ignored`), error text, **Retry** button.
3. **Audit log:** read-only list of every admin action.

**Done when:**
- [ ] A failed webhook can be retried from the panel

**Time:** 1 day

---

### Step 28 — Settings page

Editable values in the `settings` table (cache them for 60 seconds on the server):

| Setting | Example | What it does |
|---|---|---|
| `cloud_enabled` | `true` | **Kill switch** for all cloud features |
| `maintenance_message` | "Cloud features are paused for maintenance until 14:00 UTC." | Shown in the app when the kill switch is off |
| `announcement` | "New: Urdu accuracy improved!" | Shown in the app's VoiceFlow Pro card (via `/v1/me`) |
| `min_app_version` | `3.3.0` | App shows "Please update" if older |
| `daily_cost_cap_usd` | `20` | Pauses cloud if exceeded today |
| Plan limits | `pro.audio_seconds_month = 72000` | Change limits without a deploy |

**Done when:**
- [ ] Changing the kill switch takes effect within a minute

**Time:** half a day

---

## Phase F — Change the desktop app

> Small, safe changes. All AI goes through **one** function (`LLMService._chat` in `voiceflow_core/llm.py`)
> and all cloud transcription through **one** function (`TranscriptionService._transcribe_groq` in
> `voiceflow_core/transcription.py`). We only add a "VoiceFlow Cloud" path to those two functions.

### Step 29 — Store the VoiceFlow key safely

**File:** `voiceflow_core/secrets.py`

1. Add a second account name: `VOICEFLOW_KEY_ACCOUNT = "voiceflow-pro-key"`.
2. Add `get_voiceflow_key()`, `set_voiceflow_key()`, `delete_voiceflow_key()` (same pattern as the Groq key functions; or make the existing functions take an `account` argument).
3. **File:** `dictation_agent.py`: add `self.voiceflow_key` loaded at start, saved via `/api/config` (`voiceflow_key` and `clear_voiceflow_key`, same as `api_key` / `clear_api_key`), never written to the config file if the keyring works, never sent back to the UI in full (send `voiceflow_key_configured: true` instead, like `api_key_configured`).
4. Add `def cloud_key(self) -> str: return self.voiceflow_key or self.api_key`. **Replace `api_key=self.api_key` with `api_key=self.cloud_key()`** at all six call sites (lines ~713, 775, 874, 942, 977, 1039 today).
5. Tests in `tests/test_secrets.py` for the new functions.

**Done when:**
- [ ] Key survives app restart, is in Windows Credential Manager, not in `~/.voiceflow_config.json`

**Time:** half a day

---

### Step 30 — Add the cloud client

**New file:** `voiceflow_core/cloud.py` (code in [Appendix E](#e5-app-voiceflow_corecloudpy)).

- `is_voiceflow_key(key)` → `True` if it starts with `vf_live_` or `vf_test_`
- `transcribe(path, key, language, prompt)` → text
- `chat(system, text, key, temperature)` → text
- `account(key)` → dict from `/v1/me`
- Raises `CloudError(code, message)` with friendly messages (Appendix F)
- Uses `httpx` (already bundled with `groq`; `build.py` already has `--hidden-import=httpx`)
- `CLOUD_URL = "https://api.YOURDOMAIN.com"`; allow override with env var `VOICEFLOW_CLOUD_URL` for testing against the test server

**Done when:**
- [ ] Unit tests with a mocked HTTP server pass (`tests/test_cloud.py`)

**Time:** half a day

---

### Step 31 — Route AI and transcription through the cloud

1. **`voiceflow_core/llm.py`**, in `LLMService._chat`, before the Groq block:
   ```python
   from voiceflow_core import cloud
   if cloud.is_voiceflow_key(api_key):
       try:
           return cloud.chat(system_prompt, user_text, api_key, temperature)
       except cloud.CloudError as e:
           log(f"VoiceFlow Cloud error: {e.code}")
           if on_error:
               on_error(e.message)
           return None
   ```
2. **`voiceflow_core/transcription.py`**, at the top of `_transcribe_groq`: same pattern with `cloud.transcribe(filepath, api_key, language, custom_vocabulary_prompt)`.
3. Ollama (`use_local_llm`) stays first: offline mode always wins.
4. **File Transcription:** cloud limit is 25 MB. If a file is bigger, show: "This file is too large for the cloud. Choose Local Whisper for big files." (check size before upload).
5. Test every feature with a `vf_test_` key against the test server: dictation (Cloud engine), AI Polish, Voice Edit, Ctrl+Space grammar, Smart Reply, File Transcription, History Retry.

**Done when:**
- [ ] Every feature works with a VoiceFlow key and still works with a Groq key and with Ollama

**Time:** 1 day

---

### Step 32 — "VoiceFlow Pro" card in Settings

**Files:** `templates/index.html`, `static/js/app.js`, `static/css/style.css`, `app.py`

1. New card **above** "AI Engine & Privacy":
   - Title: **VoiceFlow Pro** with a small status pill (`Not active` / `Pro` / `Trial` / `Payment problem` / `Ended`)
   - Text: "Use cloud speech and all AI features without a Groq account."
   - Password field **VoiceFlow Pro key** (`vf_live_...`) + **Remove key** button
   - Usage bars: "Cloud audio: 3.2 of 20 hours this month", "AI actions: 412 of 5,000"
   - Buttons: **Get VoiceFlow Pro** (opens `https://YOURDOMAIN.com/pricing.html`), **My account** (opens `https://api.YOURDOMAIN.com/account`)
   - Announcement line (from `/v1/me`)
2. **`app.py`:** new route `GET /api/account` → `cloud.account(agent.voiceflow_key)` (cache 60 s; return `{ok: false}` when no key).
3. Rename the transcription engine option "Groq Cloud (Whisper Large v3, Ultra-Fast)" to **"Cloud (VoiceFlow Pro or your Groq key) – fastest"**.
4. If `min_app_version` from `/v1/me` is newer than `APP_VERSION`, show the existing update banner.
5. Make the Groq key field label "Your own Groq API key (optional, free plan)".

**Done when:**
- [ ] Card shows correct status for: no key, trial key, active key, expired key, wrong key

**Time:** 1–2 days

---

### Step 33 — Friendly errors

1. Use the messages in [Appendix F](#appendix-f--in-app-error-messages) for the overlay notification and toast.
2. If the cloud fails during a dictation, **the recording is already saved in History** (existing crash-recovery). The message should say "Saved in History – press Retry later".
3. Offline (no internet): message "No internet. Switch to Local Whisper to keep dictating offline."

**Done when:**
- [ ] Each error case shows the right message (test with the kill switch, a revoked key, a used-up limit and Wi-Fi off)

**Time:** half a day

---

### Step 34 — Update privacy text, How to Use and onboarding

1. **Privacy card** in `templates/index.html`: add a paragraph: "**VoiceFlow Pro:** your recording or text is sent to the VoiceFlow Cloud server, which passes it to Groq and returns the result. The server does not save your audio or text; it only counts how many seconds and AI actions you used."
2. **How to Use** tab: add a step "VoiceFlow Pro (optional)".
3. **Onboarding** step 1: one line "Want cloud speed and AI without setup? Try VoiceFlow Pro free for 7 days." (no hard selling).
4. Update `README.md` (features, privacy, pricing link).
5. Update `docs/index.html` privacy section to match.

**Done when:**
- [ ] App, README and website say the same thing about privacy

**Time:** half a day

---

### Step 35 — App tests and version 3.3.0

1. New tests: `tests/test_cloud.py` (success, 401, 402, 413, 429, 503, timeout, bad JSON), updated `tests/test_llm.py` (routing by key prefix), `tests/test_secrets.py`, `tests/test_api.py` (`/api/account`).
2. Bump version in **both** places (CI checks they match): `voiceflow_core/version.py` → `APP_VERSION = "3.3.0"`, `VoiceFlow.iss` → `AppVersion=3.3.0`.
3. Write `CHANGELOG.md` entry for 3.3.0.
4. Do **not** tag the release yet (Step 47).

**Done when:**
- [ ] `python -m unittest discover -s tests -v` passes; CI is green

**Time:** 1 day

---

## Phase G — Make the website ready to sell

### Step 36 — Pricing page

**File:** `docs/pricing.html` (same style as `docs/index.html`; add "Pricing" to the nav on every page).

1. Three columns: **Free**, **Pro Monthly $5**, **Pro Yearly $48 (save 20%)**, with the exact feature list from Step 2.
2. "Start 7-day free trial" buttons → Lemon Squeezy checkout links (Lemon Squeezy → Products → Share). Optional: add Lemon.js for an overlay checkout:
   ```html
   <script src="https://app.lemonsqueezy.com/js/lemon.js" defer></script>
   <a class="lemonsqueezy-button" href="https://YOURSTORE.lemonsqueezy.com/buy/VARIANT-UUID">Start free trial</a>
   ```
3. FAQ under the prices: What is fair use? Can I cancel anytime? (yes, in My account) Do you store my voice? (no) Do I need a Groq account? (not with Pro) What happens at the limit? Refund rule. Which countries/payment methods?
4. Make "Download Free" and "Get Pro" both visible on the home page.

**Done when:**
- [ ] Clicking a plan opens the Lemon Squeezy checkout (test mode for now)

**Time:** 1 day

---

### Step 37 — Thank-you page

**File:** `docs/thank-you.html`

1. "Thank you! Your key is on its way to your email (check spam)."
2. Three steps with pictures: Download the app → Settings → paste your key in **VoiceFlow Pro** → choose **Cloud** as the transcription engine.
3. Links: Download, My account, Help, support email.

**Done when:**
- [ ] Lemon Squeezy redirects here after a test purchase

**Time:** 2 hours

---

### Step 38 — Legal pages

**Files:** `docs/terms.html`, `docs/privacy.html`, `docs/refunds.html`, linked in the footer of every page (Lemon Squeezy requires them for store activation).

1. **Privacy Policy** must say (in simple words):
   - What the desktop app stores locally (history, settings) and that it stays on the computer
   - What goes to the cloud and when: Groq (own key or Pro), VoiceFlow Cloud (Pro), Ollama (local)
   - What the server stores: email, subscription status, key hash, usage numbers, IP addresses in logs (how long)
   - Your **sub-processors**: Groq (AI), Lemon Squeezy (payments, Merchant of Record), Resend (email), Railway (hosting), Sentry (errors)
   - Data retention and deletion ("email support@ to delete your data")
   - Contact, effective date
2. **Terms of Service:** service description, fair-use limits, acceptable use (copy Groq's AUP rules), no illegal content, account suspension, availability "as is", liability limit, cancellation, changes to terms, governing law (your country), contact. Minimum age 18 (Groq's agreement requires adults; simplest to require 18+).
3. **Refund Policy:** the rule from Step 2, handled by Lemon Squeezy.
4. Use a template generator (e.g. Termly, GetTerms) as a starting point and edit it to match the facts above. Ask a lawyer if you can.

**Done when:**
- [ ] Three pages live and linked in the footer
- [ ] Lemon Squeezy store activation submitted (from Step 3)

**Time:** 1 day

---

### Step 39 — Help, contact, video, analytics, SEO

1. **Help page** (`docs/help.html`): getting started, shortcuts table, Pro setup, troubleshooting (paste doesn't work → "Copy to Clipboard Only"; SmartScreen warning → More info / Run anyway; Linux Wayland permissions), contact.
2. **Contact:** `support@YOURDOMAIN.com` on every page; GitHub Issues for bugs.
3. **Video:** upload `VoiceFlow - Full Guide.mp4` (from `E:\VoiceFlow-Video-Output`) to YouTube, embed it on the home page; upload Part 1 and Part 2 as separate videos too.
4. **Analytics:** a privacy-friendly one without cookies (Cloudflare Web Analytics or Plausible), so you don't need a cookie banner.
5. **SEO basics:** a unique `<title>` and `<meta name="description">` per page, Open Graph image (`og:image` with a screenshot), `docs/sitemap.xml`, `docs/robots.txt`, favicon.
6. Update the hero badge ("VoiceFlow V3 is now live") to the launch message.

**Done when:**
- [ ] All pages linked, video plays, analytics counts a visit

**Time:** 1 day

---

## Phase H — Test everything

### Step 40 — Automated tests

**Server (`pytest`):** keys, access rules, limits, rate limits, cost cap, kill switch, webhook signature (good/bad), each webhook event, idempotency (same event twice), `/v1/*` endpoints with Groq **mocked**, account login link expiry, admin login with 2FA, admin actions write audit log.

**App (`unittest`):** Step 35 tests.

**Done when:**
- [ ] Both CIs green

**Time:** 2 days

---

### Step 41 — Full purchase test in Lemon Squeezy test mode

Do each scenario and tick it:

- [ ] Buy Monthly with test card → welcome email with key → key works in the app
- [ ] Buy Yearly → same
- [ ] Trial: status `on_trial` → access works
- [ ] Cancel in customer portal → status `cancelled`, access until `ends_at`, cancel email
- [ ] Resume → access normal
- [ ] Failed payment (test card that fails) → `past_due` → payment-failed email → access still works (grace)
- [ ] Expire → access denied in app with "subscription ended" message
- [ ] Refund in Lemon Squeezy → you get the admin email → you revoke in the admin panel
- [ ] Same email buys twice → still one customer, one key
- [ ] Rotate key on account page → old key stops at once, new key works
- [ ] Use up the limit (set a tiny override in admin) → limit message, Local Whisper still works
- [ ] Webhook arrives twice → processed once

**Time:** 1 day

---

### Step 42 — Manual tests on clean computers

Use [Appendix H](#appendix-h--manual-test-checklist). Test on:
- Windows 11 (new user account or a virtual machine), Windows 10
- Ubuntu with X11 and with Wayland
- Fresh install **and** upgrade from 3.2.1 (settings, history and Groq key must survive)
- Slow internet and no internet

**Time:** 2 days

---

### Step 43 — Security check

- [ ] Groq key, Lemon Squeezy secrets, Resend key exist **only** in Railway variables (search both repos: `git grep -i "gsk_"`, `git grep -i "re_"`)
- [ ] Database stores key **hashes** only
- [ ] Webhook rejects a wrong signature
- [ ] Admin needs password + 2FA; login is rate limited
- [ ] All forms have CSRF protection; cookies `Secure` + `HttpOnly`
- [ ] Logs and Sentry contain no dictated text (search logs for a test sentence)
- [ ] Upload size limit works (send a 100 MB file → 413)
- [ ] Rate limit works (send 40 requests in a minute → 429)
- [ ] Dependencies up to date (`pip list --outdated`), no known vulnerabilities (`pip install pip-audit && pip-audit`)
- [ ] HTTPS only (HTTP redirects to HTTPS); HSTS header on the server
- [ ] Backups on, and you know how to restore

**Time:** 1 day

---

## Phase I — Private beta

### Step 44 — Private beta (10–20 people)

1. Invite friends, colleagues, people from communities who type a lot (students, writers, developers, support agents).
2. Give them a **100% discount code for 1 month** (Lemon Squeezy → Discounts) **or** free access with **Give free access until…** in the admin panel.
3. Use the **test server only if** they are fine with resets; better: deploy production early and use comp access.
4. Ask them to use it for one week, then send a short form (Google Forms): What did you use most? What was confusing? Any errors? Would you pay $5/month? What would make it worth more?
5. Watch the admin dashboard daily: errors, usage, cost.

**Done when:**
- [ ] At least 10 people used it for a week; feedback collected

**Time:** 1–2 weeks (mostly waiting)

---

### Step 45 — Fix beta issues

1. Sort feedback: **must fix before launch** / later.
2. Fix the must-fix items, re-run Steps 40–42 quickly.
3. Adjust limits/prices if usage or feedback says so.

**Done when:**
- [ ] No known serious bugs

**Time:** 2–5 days

---

## Phase J — Launch

### Step 46 — Switch everything to live mode

1. Lemon Squeezy: store **activated**; switch to **Live mode**; create the same product/variants (Step 3) and webhook (Step 20) in live mode; new **live** signing secret and API key.
2. Railway **production** variables: live Groq key, live Lemon Squeezy values, `ENV=production`, key prefix `vf_live_`.
3. Pricing page buttons → **live** checkout links.
4. Make one **real purchase yourself** with your own card, check the full flow, then refund it.

**Done when:**
- [ ] Real purchase → key → app works → refund works

**Time:** half a day

---

### Step 47 — Signed release 3.3.0

1. Merge everything to `main`; CI green.
2. On your PC:
   ```powershell
   python build.py
   signtool sign /fd sha256 /tr http://time.certum.pl /td sha256 /n "YOUR CERTIFICATE NAME" dist\VoiceFlow.exe
   & "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" VoiceFlow.iss   # signs setup + uninstaller (Step 7)
   signtool verify /pa /v dist\VoiceFlow_Setup.exe
   ```
3. Tag and push: `git tag v3.3.0 && git push origin v3.3.0` → CI creates the release (Linux binary etc.).
4. In the GitHub release, **replace** `VoiceFlow_Setup.exe` with your signed one (keep the same file name so the website download link keeps working).
5. Add `SHA256SUMS.txt` with checksums (`certutil -hashfile dist\VoiceFlow_Setup.exe SHA256`).
6. Write release notes (what's new, how to get Pro, privacy note).
7. Download from the website on a clean PC and install once more.
8. Optional: scan the installer on VirusTotal; submit any false positives to Microsoft.

**Done when:**
- [ ] Website download gives the signed 3.3.0 installer; 3.2.1 users see the update banner

**Time:** half a day

---

### Step 48 — Announce

Prepare everything the day before ([Appendix I](#appendix-i--launch-day-checklist)), then post:
1. YouTube: the full video + Part 1 + Part 2; a 30–60 second vertical clip for Shorts/Reels/TikTok.
2. Product Hunt launch (prepare logo, screenshots, video, first comment).
3. Reddit (read each community's rules first): r/productivity, r/software, r/windows, r/opensource, r/SideProject.
4. Hacker News "Show HN: VoiceFlow – open-source push-to-talk dictation for any Windows app".
5. LinkedIn, X/Twitter, Facebook groups, local tech communities, your portfolio site.
6. Email the beta testers: thank them, give them a discount code.
7. Be online for the whole launch day to answer comments and support emails fast.

**Done when:**
- [ ] Posted everywhere on the list; you answered every comment that day

**Time:** 1–2 days

---

## Phase K — After launch

### Step 49 — Daily and weekly routine

**Every day (10 minutes):**
- Admin dashboard: new customers, errors, cost vs. cap
- Support inbox: answer within 24 hours
- Sentry: new errors
- Uptime monitor: any downtime

**Every week (30 minutes):**
- Groq console: usage and bill vs. your estimates
- Lemon Squeezy: sales, refunds, failed payments
- Top users by usage: any abuse?
- Plan the next small improvement

---

### Step 50 — Support and refunds

1. Save reply templates: "Key not received", "How to paste the key", "Paste doesn't work in app X", "SmartScreen warning", "Refund request", "Delete my data".
2. Refunds: do them in Lemon Squeezy within your refund rule; then revoke or let the subscription end.
3. Track repeated questions → add them to the Help page.
4. GitHub Issues: label bugs, reply politely, link fixes in release notes.

---

### Step 51 — Monthly review

- [ ] Revenue vs. costs (Groq, hosting, fees): still profitable per user?
- [ ] Limits: does anyone hit them honestly? Adjust.
- [ ] **Test a database restore** to a temporary database (backups you never tested don't count)
- [ ] Update dependencies (app + server), rotate any secret that may have leaked
- [ ] Code-signing certificate expiry date (renew 1 month before)
- [ ] Domain renewal date
- [ ] Taxes: Lemon Squeezy handles sales tax/VAT as Merchant of Record, but **your income tax is your job**. Keep payout records and ask a local accountant (e.g. about foreign remittances)
- [ ] Next features from the roadmap (`plans/plans.md`: sync, teams, mobile)

---

## 6. Appendices

### Appendix A — Database tables

PostgreSQL. Use these as the target for your SQLAlchemy models.

```sql
CREATE TABLE plans (
    code                 TEXT PRIMARY KEY,          -- 'free', 'pro', 'comp'
    name                 TEXT NOT NULL,
    audio_seconds_month  INTEGER NOT NULL,          -- pro: 72000 (20 h)
    ai_requests_month    INTEGER NOT NULL,          -- pro: 5000
    max_file_mb          INTEGER NOT NULL DEFAULT 25
);

CREATE TABLE users (
    id                     BIGSERIAL PRIMARY KEY,
    email                  TEXT NOT NULL UNIQUE,     -- store lower-case
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    ls_customer_id         TEXT,
    comp_until             TIMESTAMPTZ,              -- free access given by admin
    audio_limit_override   INTEGER,
    ai_limit_override      INTEGER,
    is_blocked             BOOLEAN NOT NULL DEFAULT FALSE,
    notes                  TEXT
);

CREATE TABLE subscriptions (
    id                   BIGSERIAL PRIMARY KEY,
    user_id              BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ls_subscription_id   TEXT NOT NULL UNIQUE,
    ls_variant_id        TEXT NOT NULL,
    plan_code            TEXT NOT NULL REFERENCES plans(code),
    status               TEXT NOT NULL,   -- on_trial, active, paused, past_due, unpaid, cancelled, expired
    renews_at            TIMESTAMPTZ,
    ends_at              TIMESTAMPTZ,
    trial_ends_at        TIMESTAMPTZ,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE api_keys (
    id             BIGSERIAL PRIMARY KEY,
    user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    prefix         TEXT NOT NULL,              -- e.g. 'vf_live_Ab3d'
    key_hash       TEXT NOT NULL UNIQUE,       -- sha256 hex of the full key
    last4          TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at   TIMESTAMPTZ,
    revoked_at     TIMESTAMPTZ
);

CREATE TABLE usage_events (
    id             BIGSERIAL PRIMARY KEY,
    user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key_id         BIGINT REFERENCES api_keys(id) ON DELETE SET NULL,
    kind           TEXT NOT NULL,              -- 'audio' or 'ai'
    units          INTEGER NOT NULL,           -- audio: billed seconds; ai: 1
    input_tokens   INTEGER,
    output_tokens  INTEGER,
    est_cost_usd   NUMERIC(12, 6) NOT NULL DEFAULT 0,
    ok             BOOLEAN NOT NULL DEFAULT TRUE,
    error_code     TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX usage_user_month ON usage_events (user_id, kind, created_at);
CREATE INDEX usage_created ON usage_events (created_at);

CREATE TABLE webhook_events (
    id             BIGSERIAL PRIMARY KEY,
    provider       TEXT NOT NULL DEFAULT 'lemonsqueezy',
    event_name     TEXT NOT NULL,
    body_sha256    TEXT NOT NULL UNIQUE,       -- makes each event processed once
    payload        JSONB NOT NULL,
    status         TEXT NOT NULL DEFAULT 'received',  -- received, processed, failed, ignored
    error          TEXT,
    received_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at   TIMESTAMPTZ
);

CREATE TABLE admin_users (
    id              BIGSERIAL PRIMARY KEY,
    email           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    totp_secret     TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at   TIMESTAMPTZ
);

CREATE TABLE audit_log (
    id          BIGSERIAL PRIMARY KEY,
    admin_id    BIGINT REFERENCES admin_users(id),
    action      TEXT NOT NULL,        -- 'revoke_key', 'comp_access', 'block_user', 'login_failed', ...
    target      TEXT,                 -- e.g. 'user:42'
    details     JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
    key    TEXT PRIMARY KEY,          -- cloud_enabled, maintenance_message, announcement,
    value  TEXT NOT NULL              -- min_app_version, daily_cost_cap_usd
);
```

**What is never stored:** audio, dictated text, AI prompts or answers, full API keys, card numbers (Lemon Squeezy keeps payment data).

---

### Appendix B — Server API reference

All requests: `Authorization: Bearer vf_live_...`. All errors have the same shape:

```json
{ "error": { "code": "quota_exceeded", "message": "You have used all your cloud audio for this month." } }
```

| Status | `code` | When |
|---|---|---|
| 401 | `invalid_key` | Missing, wrong or revoked key |
| 402 | `subscription_inactive` | No active subscription/trial/comp, or blocked |
| 413 | `file_too_large` | File over the plan's `max_file_mb` |
| 422 | `bad_request` | Missing/too long fields |
| 429 | `quota_exceeded` | Monthly limit used up |
| 429 | `rate_limited` | Too many requests per minute/day |
| 502 | `upstream_error` | Groq failed or timed out |
| 503 | `service_paused` | Kill switch off or daily cost cap reached |

**`GET /v1/me`** → 200
```json
{
  "email": "user@example.com",
  "plan": "pro",
  "status": "active",
  "renews_at": "2026-11-18T10:00:00Z",
  "ends_at": null,
  "usage": {
    "period": "2026-10",
    "audio_seconds_used": 11520, "audio_seconds_limit": 72000,
    "ai_requests_used": 412,      "ai_requests_limit": 5000
  },
  "announcement": "",
  "min_app_version": "3.3.0"
}
```

**`POST /v1/transcribe`** (`multipart/form-data`: `file`, optional `language`, optional `prompt`) → 200
```json
{ "text": "Hi Sarah, the report is ready.", "billed_seconds": 10 }
```

**`POST /v1/ai`** (`application/json`) → 200
```json
// request
{ "system": "Fix the grammar ...", "text": "she dont know where is the meeting", "temperature": 0.0 }
// response
{ "text": "She doesn't know where the meeting is." }
```

**`POST /webhooks/lemonsqueezy`** — signed by Lemon Squeezy; always 200 after saving (401 if signature is wrong).

**`GET /healthz`** → `{"ok": true}`

---

### Appendix C — Lemon Squeezy webhook handling

Lemon Squeezy subscription statuses: `on_trial`, `active`, `paused`, `past_due`, `unpaid`, `cancelled`, `expired`.
Useful subscription fields: `user_email`, `customer_id`, `variant_id`, `status`, `renews_at`, `ends_at`, `trial_ends_at`, `urls.customer_portal` (valid 24 h), `urls.update_payment_method` (valid 24 h).

| Event | `data.type` | What your server does |
|---|---|---|
| `subscription_created` | `subscriptions` | Upsert user by `user_email` (lower-case) → upsert subscription → if the user has no active key: create key + **welcome email** |
| `subscription_updated` | `subscriptions` | Upsert subscription (status, dates, variant). This is the catch-all event for any change. |
| `subscription_cancelled` | `subscriptions` | Upsert + **cancelled email** (access until `ends_at`) |
| `subscription_resumed` / `subscription_unpaused` | `subscriptions` | Upsert |
| `subscription_paused` / `subscription_expired` | `subscriptions` | Upsert (access stops automatically by status) |
| `subscription_payment_failed` | `subscription-invoices` | Look up the subscription by `attributes.subscription_id` → **payment failed email** with a fresh update-payment link (from the Lemon Squeezy API) |
| `order_refunded` | `orders` | **Email the admin**; you decide in the admin panel whether to revoke |
| anything else | – | Save as `ignored` |

Upsert means: create the row if it doesn't exist, otherwise update it.

---

### Appendix D — Environment variables

Put these in Railway (test and production have different values). Put **names only** in `.env.example`.

| Name | Example | Notes |
|---|---|---|
| `ENV` | `production` / `test` | |
| `SECRET_KEY` | 64 random characters | Flask sessions and login links: `python -c "import secrets;print(secrets.token_urlsafe(48))"` |
| `DATABASE_URL` | `postgresql+psycopg://...` | From Railway |
| `GROQ_API_KEY` | `gsk_...` | **Live key only in production** |
| `GROQ_WHISPER_MODEL` | `whisper-large-v3-turbo` | |
| `GROQ_CHAT_MODEL` | `openai/gpt-oss-20b` | |
| `KEY_PREFIX` | `vf_live_` / `vf_test_` | |
| `LS_API_KEY` | `eyJ...` | Lemon Squeezy API key (test/live) |
| `LS_WEBHOOK_SECRET` | random string | Same as in the Lemon Squeezy webhook settings |
| `LS_STORE_ID` | `12345` | |
| `LS_VARIANT_PRO_MONTHLY` | `67890` | |
| `LS_VARIANT_PRO_YEARLY` | `67891` | |
| `RESEND_API_KEY` | `re_...` | |
| `EMAIL_FROM` | `VoiceFlow <no-reply@YOURDOMAIN.com>` | |
| `EMAIL_REPLY_TO` | `support@YOURDOMAIN.com` | |
| `ADMIN_ALERT_EMAIL` | your email | Refunds, cost cap, failures |
| `PUBLIC_BASE_URL` | `https://api.YOURDOMAIN.com` | For links in emails |
| `SENTRY_DSN` | `https://...` | |

---

### Appendix E — Code skeletons

These are starting points. Keep them small and add tests as you go.
They use two small helper methods you add to the `User` model in `models.py`:
`user.latest_subscription()` (the newest subscription row, or `None`) and `user.current_plan()`
(the `plans` row for that subscription, or the `comp` plan when `comp_until` is in the future).

#### E1. Server: `keys.py`

```python
import hashlib
import secrets
from datetime import datetime, timezone
from functools import wraps

from flask import current_app, g, jsonify, request

from .access import has_access
from .models import ApiKey, db


def error(status: int, code: str, message: str):
    return jsonify({"error": {"code": code, "message": message}}), status


def hash_key(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def create_key(user) -> str:
    """Revoke the user's old keys and return a new full key (show it only once)."""
    now = datetime.now(timezone.utc)
    ApiKey.query.filter_by(user_id=user.id, revoked_at=None).update({"revoked_at": now})
    key = current_app.config["KEY_PREFIX"] + secrets.token_urlsafe(24)
    db.session.add(ApiKey(user_id=user.id, prefix=key[:12], key_hash=hash_key(key), last4=key[-4:]))
    db.session.commit()
    return key


def require_key(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        key = header[7:].strip() if header.startswith("Bearer ") else ""
        if not key.startswith(current_app.config["KEY_PREFIX"]):
            return error(401, "invalid_key", "Your VoiceFlow key is missing or not valid.")
        row = ApiKey.query.filter_by(key_hash=hash_key(key), revoked_at=None).first()
        if row is None:
            return error(401, "invalid_key", "Your VoiceFlow key is missing or not valid.")
        if not has_access(row.user):
            return error(402, "subscription_inactive", "Your VoiceFlow Pro subscription is not active.")
        row.last_used_at = datetime.now(timezone.utc)
        db.session.commit()
        g.user, g.key = row.user, row
        return view(*args, **kwargs)
    return wrapper
```

#### E2. Server: part of `api.py` (transcribe)

```python
import math

from flask import Blueprint, g, request

from .access import check_service_open, remaining
from .groq_client import transcribe_bytes
from .keys import error, require_key
from .models import UsageEvent, db

api = Blueprint("api", __name__, url_prefix="/v1")
WHISPER_PRICE_PER_HOUR = 0.04  # check Groq's pricing page


@api.post("/transcribe")
@require_key
def transcribe():
    blocked = check_service_open()            # kill switch + daily cost cap
    if blocked:
        return blocked
    upload = request.files.get("file")
    if upload is None:
        return error(422, "bad_request", "No audio file was sent.")
    data = upload.read()
    plan = g.user.current_plan()
    if len(data) > plan.max_file_mb * 1024 * 1024:
        return error(413, "file_too_large", f"Files over {plan.max_file_mb} MB can't be sent to the cloud.")
    if remaining(g.user, "audio") <= 0:
        return error(429, "quota_exceeded", "You have used all your cloud audio for this month.")
    prompt = (request.form.get("prompt") or "")[:1000]
    language = (request.form.get("language") or "").strip()[:8]
    try:
        text, duration = transcribe_bytes(upload.filename or "audio.wav", data, language, prompt)
    except Exception:
        db.session.add(UsageEvent(user_id=g.user.id, key_id=g.key.id, kind="audio", units=0,
                                  ok=False, error_code="upstream_error"))
        db.session.commit()
        return error(502, "upstream_error", "The speech service did not answer. Please try again.")
    billed = max(10, math.ceil(duration))
    db.session.add(UsageEvent(user_id=g.user.id, key_id=g.key.id, kind="audio", units=billed,
                              est_cost_usd=billed / 3600 * WHISPER_PRICE_PER_HOUR))
    db.session.commit()
    return {"text": text, "billed_seconds": billed}
```

`groq_client.py` (the only file that talks to Groq):

```python
from flask import current_app
from groq import Groq


def _client() -> Groq:
    return Groq(api_key=current_app.config["GROQ_API_KEY"], timeout=60)


def transcribe_bytes(filename: str, data: bytes, language: str, prompt: str):
    kwargs = {"file": (filename, data), "model": current_app.config["GROQ_WHISPER_MODEL"],
              "response_format": "verbose_json"}
    if language and language != "auto":
        kwargs["language"] = language
    if prompt:
        kwargs["prompt"] = prompt
    result = _client().audio.transcriptions.create(**kwargs).to_dict()
    return (result.get("text") or "").strip(), float(result.get("duration") or 0)


def chat(system: str, text: str, temperature: float):
    response = _client().chat.completions.create(
        model=current_app.config["GROQ_CHAT_MODEL"],
        messages=[{"role": "system", "content": system}, {"role": "user", "content": text}],
        temperature=temperature,
        max_tokens=1024,
    )
    usage = response.usage
    return (response.choices[0].message.content or "").strip(), usage.prompt_tokens, usage.completion_tokens
```

#### E3. Server: `billing.py` (webhook signature + dispatch)

```python
import hashlib
import hmac
import json

from flask import Blueprint, current_app, request

from .models import WebhookEvent, db

billing = Blueprint("billing", __name__)


@billing.post("/webhooks/lemonsqueezy")
def lemonsqueezy_webhook():
    raw = request.get_data()                       # raw bytes, before any JSON parsing
    secret = current_app.config["LS_WEBHOOK_SECRET"].encode()
    expected = hmac.new(secret, raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, request.headers.get("X-Signature", "")):
        return {"error": "bad signature"}, 401

    body_hash = hashlib.sha256(raw).hexdigest()
    if WebhookEvent.query.filter_by(body_sha256=body_hash).first():
        return {"ok": True, "duplicate": True}      # already handled

    payload = json.loads(raw)
    event = WebhookEvent(event_name=payload["meta"]["event_name"], body_sha256=body_hash, payload=payload)
    db.session.add(event)
    db.session.commit()
    try:
        handle_event(event.event_name, payload)    # see Appendix C
        event.status = "processed"
    except Exception as exc:                       # retry later from the admin panel
        event.status, event.error = "failed", str(exc)[:500]
    db.session.commit()
    return {"ok": True}
```

#### E4. Server: `access.py` (who has access)

```python
from datetime import datetime, timezone

ACTIVE = {"on_trial", "active", "past_due"}


def has_access(user) -> bool:
    now = datetime.now(timezone.utc)
    if user.is_blocked:
        return False
    if user.comp_until and user.comp_until > now:
        return True
    sub = user.latest_subscription()
    if sub is None:
        return False
    if sub.status in ACTIVE:
        return True
    return sub.status == "cancelled" and sub.ends_at is not None and sub.ends_at > now
```

#### E5. App: `voiceflow_core/cloud.py`

```python
"""VoiceFlow Cloud client: cloud speech and AI for VoiceFlow Pro keys."""

import os
from typing import Optional

CLOUD_URL = os.environ.get("VOICEFLOW_CLOUD_URL", "https://api.YOURDOMAIN.com")
KEY_PREFIXES = ("vf_live_", "vf_test_")


class CloudError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def is_voiceflow_key(key: Optional[str]) -> bool:
    return bool(key) and key.startswith(KEY_PREFIXES)


def _headers(key: str) -> dict:
    return {"Authorization": f"Bearer {key}", "User-Agent": "VoiceFlow-Desktop"}


def _result(response) -> dict:
    if response.status_code == 200:
        return response.json()
    try:
        err = response.json()["error"]
        raise CloudError(err["code"], err["message"])
    except (ValueError, KeyError, TypeError):
        raise CloudError("server_error", "VoiceFlow Cloud is not available right now.") from None


def transcribe(path: str, key: str, language: str = "", prompt: str = "") -> str:
    import httpx

    data = {}
    if language and language != "auto":
        data["language"] = language
    if prompt:
        data["prompt"] = prompt
    try:
        with open(path, "rb") as audio:
            response = httpx.post(f"{CLOUD_URL}/v1/transcribe", headers=_headers(key),
                                  files={"file": (os.path.basename(path), audio)}, data=data, timeout=120)
    except httpx.HTTPError:
        raise CloudError("offline", "No connection to VoiceFlow Cloud.") from None
    return _result(response)["text"]


def chat(system: str, text: str, key: str, temperature: float = 0.0) -> str:
    import httpx

    try:
        response = httpx.post(f"{CLOUD_URL}/v1/ai", headers=_headers(key),
                              json={"system": system, "text": text, "temperature": temperature}, timeout=60)
    except httpx.HTTPError:
        raise CloudError("offline", "No connection to VoiceFlow Cloud.") from None
    return _result(response)["text"]


def account(key: str) -> dict:
    import httpx

    try:
        response = httpx.get(f"{CLOUD_URL}/v1/me", headers=_headers(key), timeout=10)
    except httpx.HTTPError:
        raise CloudError("offline", "No connection to VoiceFlow Cloud.") from None
    return _result(response)
```

---

### Appendix F — In-app error messages

| Code | Message shown in the app |
|---|---|
| `invalid_key` | "Your VoiceFlow Pro key is not valid. Check it in Settings or create a new one in My account." |
| `subscription_inactive` | "Your VoiceFlow Pro subscription is not active. Open My account to renew. Local Whisper still works." |
| `quota_exceeded` | "You've used this month's cloud limit. Local Whisper still works. Your limit resets on the 1st." |
| `rate_limited` | "Too many requests at once. Please wait a moment." |
| `file_too_large` | "This file is too large for the cloud. Choose Local Whisper for big files." |
| `service_paused` | Show `maintenance_message`, or "Cloud features are paused for a short time. Local Whisper still works." |
| `upstream_error` | "The AI service didn't answer. Your recording is saved in History – press Retry." |
| `offline` | "No internet connection. Switch to Local Whisper to keep dictating offline." |
| `server_error` | "VoiceFlow Cloud is not available right now. Your recording is saved in History." |

---

### Appendix G — Email templates

**1. Welcome + key** — Subject: *Your VoiceFlow Pro key*
> Hi,
>
> Thank you for choosing VoiceFlow Pro! Here is your key:
>
> **vf_live_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX**
>
> 1. Open VoiceFlow → Settings → **VoiceFlow Pro**.
> 2. Paste the key and press **Apply Settings**.
> 3. Choose **Cloud** as the Transcription Engine for the fastest results.
>
> Keep this key private, like a password. You can create a new one anytime at {PUBLIC_BASE_URL}/account.
> Questions? Just reply to this email.

**2. Login link** — Subject: *Your VoiceFlow login link*
> Click to log in (valid for 15 minutes): {link}
> If you didn't ask for this, you can ignore this email.

**3. New key created** — Subject: *Your new VoiceFlow Pro key*
> Your old key no longer works. Your new key: **{key}**. Paste it in Settings → VoiceFlow Pro.

**4. Payment failed** — Subject: *Action needed: your VoiceFlow payment didn't go through*
> We couldn't charge your card. Please update your payment method: {update_payment_link}
> Your Pro features keep working while we retry.

**5. Cancelled** — Subject: *Your VoiceFlow Pro subscription was cancelled*
> Pro features keep working until **{ends_at}**. You can resume anytime: {account_link}.
> The free app with Local Whisper stays yours forever.

**6. Admin alert** — Subject: *[VoiceFlow admin] {event}*
> {details} — open {PUBLIC_BASE_URL}/admin

---

### Appendix H — Manual test checklist

**Install and first run**
- [ ] Download from the website → installer shows your name as publisher
- [ ] Install, "Launch VoiceFlow" ticked → app opens → welcome guide works (mic test, practice)
- [ ] Upgrade from 3.2.1: settings, History and Groq key are still there

**Free features (no Pro key)**
- [ ] Dictation with Local Whisper into Notepad, Chrome, Word, Slack/WhatsApp Web
- [ ] Toggle Mode, Esc cancel, silence auto-stop
- [ ] Own Groq key: cloud transcription, AI Polish, Voice Edit, Ctrl+Space, Smart Reply
- [ ] Ollama offline mode
- [ ] History: search, copy, fix (remember fix), delete, retry
- [ ] File Transcription (local)
- [ ] Mini Mode, tray menu (all items), close → keeps running, Quit

**Pro features (VoiceFlow key)**
- [ ] Paste key → card shows Pro/Trial + usage
- [ ] Cloud transcription, AI Polish, Voice Edit, Ctrl+Space, Smart Reply, File Transcription (small file)
- [ ] Big file (> 25 MB) → clear message
- [ ] Wrong key, revoked key, expired subscription, limit reached, kill switch, no internet → right messages (Appendix F)
- [ ] Usage numbers in the app match the admin panel
- [ ] Remove key → back to free features without errors

**Linux**
- [ ] Ubuntu X11 and Wayland (permission card, commands), paste in terminal

**Website**
- [ ] Every page on phone and desktop, all links, checkout opens, thank-you page, legal pages, video plays

---

### Appendix I — Launch-day checklist

**The day before**
- [ ] Signed 3.3.0 installer published, download tested on a clean PC
- [ ] Lemon Squeezy live mode, real purchase + refund tested
- [ ] Production server healthy; uptime monitor green; Sentry quiet
- [ ] Admin dashboard open; kill switch and cost cap set (e.g. $20/day)
- [ ] Groq live key limits checked
- [ ] Support inbox and reply templates ready
- [ ] Posts written (Product Hunt, Reddit, HN, LinkedIn, X), images and video uploaded
- [ ] Beta testers emailed to support the launch

**Launch day**
- [ ] Publish posts in the morning of your main audience's time zone
- [ ] Check dashboard, Sentry and inbox every hour
- [ ] Answer every comment and email the same day
- [ ] Write down every bug report; fix critical ones at once (hotfix 3.3.1)

**The day after**
- [ ] Thank-you post with numbers (downloads, signups)
- [ ] List of fixes and ideas from feedback

---

### Appendix J — Sources checked

Checked on 18 October 2026. Confirm prices and rules again before paying.

- Groq pricing (third-party summaries; confirm at https://groq.com/pricing or in the Groq console): [morphllm.com/groq-pricing](https://www.morphllm.com/groq-pricing), [eesel.ai/blog/groq-pricing](https://eesel.ai/blog/groq-pricing), [cloudzero.com/blog/groq-pricing](https://www.cloudzero.com/blog/groq-pricing/)
- Groq Services Agreement (sections 3.1, 3.2, 6.3c): [console.groq.com/docs/legal/services-agreement](https://console.groq.com/docs/legal/services-agreement)
- Groq data handling: [console.groq.com/docs/your-data](https://console.groq.com/docs/your-data)
- Lemon Squeezy supported countries (bank payouts include Pakistan): [docs.lemonsqueezy.com/help/getting-started/supported-countries](https://docs.lemonsqueezy.com/help/getting-started/supported-countries)
- Lemon Squeezy webhooks: [signing requests](https://docs.lemonsqueezy.com/help/webhooks/signing-requests), [event types](https://docs.lemonsqueezy.com/help/webhooks/event-types), [subscription object](https://docs.lemonsqueezy.com/api/subscriptions/the-subscription-object)
- Lemon Squeezy and Stripe Managed Payments (third-party): [fungies.io](https://fungies.io/lemon-squeezy-stripe-acquisition-saas-founders-2026/), [dodopayments.com](https://dodopayments.com/blogs/lemonsqueezy-review)
- Paddle (backup option): [paddle.com/billing/pakistan](https://www.paddle.com/billing/pakistan)
- Azure Artifact Signing price and eligibility: [azure.microsoft.com pricing](https://azure.microsoft.com/en-gb/pricing/details/artifact-signing/), [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5915697/can-an-irish-sole-trader-(non-incorporated)-qualif)
- Certum open-source certificate (user reports): [GitHub discussion](https://github.com/daisy/ace-gui/issues/15), [Delphi-PRAXiS forum](https://en.delphipraxis.net/topic/12704-code-signing-certificates-have-become-so-expensive/)
- Microsoft Store free individual registration: [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/)
- VOICEFLOW trademark filing by Voiceflow Inc.: [trademarks.justia.com](https://trademarks.justia.com/owners/voiceflow-inc-4629886)
- Flask-Admin 2.x changelog: [flask-admin.readthedocs.io](https://flask-admin.readthedocs.io/en/v2.0.1/changelog/)
