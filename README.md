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


Development Process & Architecture Notes
How I Built It
1.⁠ ⁠Research & Benchmarking: I began by analyzing existing event and ticketing platforms to understand standard user flows, edge cases, and core feature sets.
2.⁠ ⁠Feature Mapping & Pipeline Design: Based on that research, I listed the required features for both attendees and organizers and mapped out the end-to-end system pipeline (shown at the bottom of this document).
3.⁠ ⁠Test-Driven Development (TDD): This was my first time working with a structured TDD workflow, which I adopted directly from the assessment guidelines. Due to a university exam, I effectively had two days instead of three to complete the build. To meet the deadline without sacrificing code quality, I leveraged AI tools to accelerate boilerplate and code generation while manually reviewing, debugging, and verifying every module and architectural decision myself.
Live Deployment & Known Limitations
Hosting Setup: The frontend is hosted on Vercel, and the backend API is deployed on Railway.  
Email Confirmation (Important Note for Testing):
In my previous project (RideLog), I used Clerk for authentication, so implementing custom email verification from scratch was a new challenge.
Free hosting tiers on Railway, Render, and Vercel block outbound SMTP ports, and configuring a custom domain for transactional email APIs wasn't feasible within the timeframe.
Recommendation: For testing attendee sign-ups, ticket confirmations, and organizer logins on the live deployment, please run the app locally (where confirmation codes and reset links log directly to the backend terminal) while I finalize the live Gmail API OAuth integration.
Payments (Razorpay): Setting up full production webhooks and live merchant verification for Razorpay requires extensive compliance steps, so I simulated the payment capture and booking confirmation flow to match real-world behavior.
Closing Note
Thank you for putting together such a practical, well-structured problem statement. Even under a tight schedule, building this taught me a great deal about TDD, backend architecture, and production deployment constraints. I would love the opportunity to join your team and continue learning and building at a higher scale.


System Pipeline

<img width="536" height="861" alt="Screenshot 2026-12-13 at 9 24 31 PM" src="https://github.com/user-attachments/assets/7db840a7-4893-4f6f-8720-ba1e2696450c" />







