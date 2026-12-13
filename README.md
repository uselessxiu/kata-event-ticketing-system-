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





Test Report (made by claude)



## Tests by file

All files are in `backend/src/tests/`.

| File | What it covers | Tests | Passed |
|---|---|---|---|
| `account-recovery.test.ts` | Sign-up email codes and password reset | 22 | 22 |
| `admin.test.ts` | Admin account and admin panel | 29 | 29 |
| `assessment-api.test.ts` | The routes and rules named in the assessment | 45 | 45 |
| `auth.test.ts` | Register and login | 4 | 4 |
| `booking-emails.test.ts` | Booking, cancellation and event-change emails | 14 | 14 |
| `booking-holds.test.ts` | Releasing unpaid bookings | 7 | 7 |
| `bookings.test.ts` | Booking tickets and overbooking | 35 | 35 |
| `cancellations.test.ts` | Cancelling bookings | 19 | 19 |
| `customer.test.ts` | Availability, filters and booking history | 19 | 19 |
| `database.test.ts` | Data surviving a restart | 7 | 7 |
| `event-codes.test.ts` | Unique event codes | 14 | 14 |
| `event-ids.test.ts` | Event ID numbers | 4 | 4 |
| `events.test.ts` | Creating, editing and listing events | 46 | 46 |
| `free-bookings.test.ts` | Free events | 8 | 8 |
| `holds-razorpay.test.ts` | Payment check before releasing seats | 3 | 3 |
| `login-limit.test.ts` | Limit on login attempts | 9 | 9 |
| `mailer.test.ts` | Sending email | 11 | 11 |
| `organizers.test.ts` | Organizer accounts and permissions | 27 | 27 |
| `payments.test.ts` | Payments | 42 | 42 |
| `rate-limits.test.ts` | Limit on repeated requests | 8 | 8 |
| `razorpay.test.ts` | Razorpay checkout | 26 | 26 |
| `refunds.test.ts` | Refunds | 46 | 46 |
| `sessions.test.ts` | Logging out | 4 | 4 |
| `tickets.test.ts` | Tickets and check-in | 16 | 16 |
| `token.test.ts` | Login tokens | 47 | 47 |
| `app.test.ts` | Health check and unknown addresses | 4 | 4 |

## How to run

```bash
cd backend
npm ci
npx jest --coverage
```

## How the tests work

Jest and Supertest send requests to the Express app. No real email is sent and no real payment is made.


 Screenshots



 



<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 32 19 PM" src="https://github.com/user-attachments/assets/d3406ade-8222-47a9-bbcb-37a1a81dabb6" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 32 06 PM" src="https://github.com/user-attachments/assets/3cec531b-bdcf-48e0-a6e2-acc6699091db" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 31 40 PM" src="https://github.com/user-attachments/assets/f711cc53-a97d-4c04-9d64-ea94842f7709" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 31 27 PM" src="https://github.com/user-attachments/assets/6729e702-a1a2-413e-b124-ce88ccf6f68c" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 31 21 PM" src="https://github.com/user-attachments/assets/dc44dba7-95ed-4074-9fa7-ca0a4618a928" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 31 12 PM" src="https://github.com/user-attachments/assets/e1ffa9b7-54a9-40d8-bfe4-9c69a61f987d" />
<img width="1710" height="1112" alt="Screenshot 2026-12-13 at 9 30 54 PM" src="https://github.com/user-attachments/assets/a553ac0d-7e0f-45ed-84a6-fc28b8bd196c" />

