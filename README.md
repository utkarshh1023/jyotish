# consultASTRO

A Vedic astrology site in Hindi and English: free Kundli, dasha and compatibility calculations, consultation booking with payment, and one owner's dashboard that controls the content, prices and bookings.

![Home, consultations, sign-up and navagraha pages](docs/preview.jpg)

## What it does

- **Kundli tools**: North, South and East Indian charts, divisional charts, Vimshottari dasha, Ashtakoota matching and a PDF.
- **Booking**: services, astrologer hours, open slots, rescheduling and cancelling.
- **Payments**: Razorpay and Stripe, confirmed only by a verified signature, a webhook or the provider's own answer.
- **Email**: booking confirmations and reminders through Gmail or Resend.
- **Owner's dashboard**: home page, services, articles, coupons, customers, payments, reports and an audit log.
- **AI answers** built on the calculated chart, once an API key is set.

## Structure

```
backend/     Java 21, Spring Boot 4.1, MySQL 8
frontend/    React 19, Vite, Tailwind 4, React Three Fiber
nginx/       serves the built website
scripts/     shared by deploy.sh, update.sh, backup.sh, restore.sh, healthcheck.sh
docs/        pictures used in this file
.github/     tests that run on every push to main and every pull request
```

## Put it on a server

```
git clone https://github.com/utkarshh1023/jyotish.git && cd jyotish
cp .env.example .env && nano .env
chmod +x deploy.sh && ./deploy.sh
```

The same on Hostinger, OVHcloud, Contabo, AWS, Oracle Cloud, DigitalOcean or any other Linux server. Later versions: `./update.sh`. Everything else, from the domain to backups, is in [DEPLOYMENT.md](DEPLOYMENT.md).

## Run it on your computer

With Docker only: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`, then open http://localhost:5173. The admin login for this local copy is in `docker-compose.dev.yml`.

Without Docker:

You need Java 21, Node 22 and MySQL 8.

1. **Backend**: in `backend/`, copy `local.properties.example` to `local.properties` and fill in your MySQL password. Run `ConsultastroBackendApplication` from IntelliJ. The database is created for you.
2. **Frontend**: in `frontend/`, run `npm install` and then `npm run dev`.
3. Open http://localhost:5173. The dashboard is at `/admin/login`.

More detail: [backend](backend/README.md), [frontend](frontend/README.md), [astrology method](backend/docs/ASTROLOGY.md), [website on Vercel, API elsewhere](backend/DEPLOYMENT.md).

## Keys and passwords

None are stored here. On a computer they live in `backend/local.properties`; on a server, in environment variables. Git ignores `local.properties` and `.env`. The `.example` files list every setting with the secret values left empty.

If a key is ever committed by mistake, replace it with the provider first. Deleting it from git is not enough.
