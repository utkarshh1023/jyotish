# Website on Vercel, API elsewhere

The simpler way, everything on one server, is in [../DEPLOYMENT.md](../DEPLOYMENT.md).

Order matters: database, backend, checks, then the website. The new website does not work with the old backend.

1. **Back up the current MySQL database.** The upgrade adds tables and columns; it deletes nothing. It was tested on a copy of the old table structure, not on your live data, so try it on a restored copy first.
2. **Host the backend** on any service that runs a Dockerfile, with MySQL 8. Use `Dockerfile.backend` from the repository's root. Set every variable in `.env.example`:
   - `JWT_SECRET`, `APP_ENCRYPTION_KEY`, `PROXY_SECRET`: a different `openssl rand -base64 48` for each
   - `SITE_URL` and `CORS_ORIGINS`: the website's https address
   - `OWNER_EMAIL` and `OWNER_PASSWORD`: used once
   - run a single instance: rate limits and scheduled jobs live in the process
3. Open `https://<backend>/api/v1/public/health`. It must say `ok`.
4. **Vercel**: set the Root Directory to `frontend`, set `BACKEND_URL` and `PROXY_SECRET`, then deploy a preview.
5. Sign in on the preview as the owner, turn on two-factor sign-in, and remove `OWNER_PASSWORD` from the backend.
6. In Admin: fill Settings, complete and publish the Privacy and Terms drafts, add an astrologer with hours, check prices.
7. **Razorpay in test mode**: set the keys, add the webhook from the README, make one booking, pay, refund. Then switch to live keys. Same for Stripe.
8. Email: verify the domain at Resend, set `RESEND_API_KEY` and `EMAIL_FROM`, and send a test from Admin > Notifications. A Gmail app password (`EMAIL_USERNAME`, `EMAIL_APP_PASSWORD`) also works, but not on Railway below the Pro plan, which blocks SMTP.
9. Promote the preview to production.

To go back: redeploy the previous Vercel deployment and the previous backend image. The old backend still runs on the upgraded database.
