# Event Tickets

Express + SQLite API in `backend/`, React app in `frontend/`. Needs Node 22 or newer.

## Run locally

```bash
cp backend/.env.example backend/.env   # then fill it in
npm --prefix backend install && npm --prefix backend run dev
npm --prefix frontend install && npm --prefix frontend run dev
```

Email is sent through the Gmail API when the `GMAIL_*` settings are set, otherwise through SMTP (e.g.
Gmail with an app password). With neither, the sign-up confirmation code and password-reset link are printed
in the backend's terminal.

Use the Gmail API on hosts that block SMTP:

1. In [Google Cloud](https://console.cloud.google.com/), create a project and enable the **Gmail API**.
2. Set up the OAuth consent screen as **External**, then **publish** it to "In production". While it is in
   "Testing", Google expires the refresh token after 7 days.
3. Create an OAuth client of type **Desktop app**. Put its ID and secret in `backend/.env`.
4. Run `npm run gmail:auth` in `backend/`, open the link and allow access. Google warns that the app is
   unverified; it is your own, so continue. The refresh token is saved to `.env`.
5. On the server, set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET` and `GMAIL_REFRESH_TOKEN`.

Users are also emailed when a booking is confirmed or cancelled, and when an event they booked is
changed or called off.

## Deploy

1. Set the environment from `backend/.env.example`, including `NODE_ENV=production`, a new
   `JWT_SECRET`, `APP_URL`, the `GMAIL_*` or `SMTP_*` settings, the Razorpay keys and `TRUST_PROXY`.
2. Run `./deploy.sh`. It builds both apps and migrates the database, backing it up first.
3. Start the API with `npm --prefix backend start`.
4. Serve `frontend/dist` over HTTPS. Forward `/api` to the backend, and send other unknown paths to
   `index.html`.
5. In Razorpay, add the webhook `<APP_URL>/api/payments/razorpay/webhook` for `payment.captured`.

SQLite needs a single server with a persistent disk. Rate limits and locks are held in memory.
