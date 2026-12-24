# consultASTRO backend

Java 21, Spring Boot 4.1, MySQL 8. A modular monolith: `auth`, `catalog`, `booking`, `payment`, `astrology`, `ai`, `content`, `notification`, `ops`.
JPA is used for accounts and the service catalogue; bookings, payments and reporting use explicit SQL because their correctness depends on row locks.

## Run locally
Quickest: copy `local.properties.example` to `local.properties`, fill in the MySQL password, and press Run on `ConsultastroBackendApplication`. The database is created for you. Never commit that file.

With Docker:
1. `cp .env.example .env` and fill it in (`COOKIE_SECURE=false` for http://localhost).
2. `docker compose up --build`, or start MySQL yourself and run `./mvnw spring-boot:run` with the same variables exported.
3. Check http://localhost:8080/api/v1/public/health

Tests need a MySQL user that may create databases: `TEST_DB_HOST`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, then `./mvnw test`.
**The tests drop and recreate a database called `astro_test`.**

## The owner account
Set `OWNER_EMAIL` and `OWNER_PASSWORD` (12+ characters), start once, sign in, then delete `OWNER_PASSWORD` from the environment.
There is no endpoint that creates an owner or changes a role, and a unique generated column makes MySQL refuse a second one.
The old `admins` table is no longer read. After checking the new login works you can drop it.

## Upgrading the existing database
Take a backup first. Migrations run at startup: V1 recognises the tables the old release created, V2 extends them, and existing bookings keep the
price of their service at that moment. Files in `db/migration` use Flyway naming but are applied by `SchemaMigrator`.

## Payments
Razorpay webhook: `POST /api/v1/payment/webhook/razorpay` with events `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.
Stripe webhook: `POST /api/v1/payment/webhook/stripe` with events `checkout.session.*`, `refund.updated`, `refund.failed`.
Register both on the backend's own address and use test keys first. A payment status can only change through a verified signature, a webhook, or by asking the provider.

## Environment
See `.env.example`. Unset integrations return a clear "not configured" answer and notifications are logged as SKIPPED; nothing is simulated.

## API
All paths start with `/api/v1`. `admin/**` needs the owner; `me/**` and `ai/**` need a signed-in customer; `public/**`, `kundli/**` and `services` are open.

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register, login, refresh, logout, forgot-password, reset-password, password, totp/start, totp/enable, totp/disable` · `GET/PUT auth/me` · `GET auth/sessions, login-history` · `DELETE auth/sessions/{id}` |
| Public | `GET public/site, articles, articles/{slug}, pages/{slug}, astrologers, slots, coupon, places, redirect, sitemap.xml, robots.txt, health` · `POST public/contact` · `GET services, services/{id}` |
| Astrology | `POST kundli/calculate, kundli/match` · `GET kundli/transits` |
| Booking | `POST bookings` · `GET me/bookings` · `POST me/bookings/{id}/cancel, reschedule` |
| Payment | `GET payment/methods` · `POST payment/create-order, verify, status` · `GET me/payments` |
| Customer | `me/birth-profiles, me/conversations, me/reports, me/deletion-request` · `POST ai/ask, ai/report` |
| Owner | `admin/dashboard, services, bookings, payments (refund, reconcile), customers (active, erase), messages, astrologers, coupons, content/pages, content/articles (restore), media, settings/{site,homepage,seo,astrology,ai}, redirects, notifications, ai/*, reports/{name}, reports/{name}/csv, audit, audit/verify` |
