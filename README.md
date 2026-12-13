# Event Tickets

Express + SQLite API in `backend/`, React app in `frontend/`. Needs Node 22 or newer.

## Run locally

```bash
cp backend/.env.example backend/.env   # then fill it in
npm --prefix backend install && npm --prefix backend run dev
npm --prefix frontend install && npm --prefix frontend run dev
```

Email is sent through SMTP (e.g. Gmail with an app password) when `SMTP_HOST`, `SMTP_USER` and
`SMTP_PASSWORD` are set. Without them, the sign-up confirmation code and password-reset link are printed
in the backend's terminal.

Users are also emailed when a booking is confirmed or cancelled, and when an event they booked is
changed or called off.

## Deploy

1. Set the environment from `backend/.env.example`, including `NODE_ENV=production`, a new
   `JWT_SECRET`, `APP_URL`, the `SMTP_*` settings, the Razorpay keys and `TRUST_PROXY`.
2. Run `./deploy.sh`. It builds both apps and migrates the database, backing it up first.
3. Start the API with `npm --prefix backend start`.
4. Serve `frontend/dist` over HTTPS. Forward `/api` to the backend, and send other unknown paths to
   `index.html`.
5. In Razorpay, add the webhook `<APP_URL>/api/payments/razorpay/webhook` for `payment.captured`.

SQLite needs a single server with a persistent disk. Rate limits and locks are held in memory.
