# Putting the site on your own server

Written for a Hostinger VPS; any Ubuntu 22.04 or 24.04 server works the same way.

```
Browser ── 443/80 ──> caddy ──┬── /api, sitemap, robots ──> api (Spring Boot) ──> db (MySQL)
                              └── everything else ────────> web (Nginx, React files)
```

Only `caddy` can be reached from the internet. The database has no public port and no way out.

## What you need

- **Server**: 4 GB of memory, 1 processor core, 20 GB of free disk. On Hostinger the smallest plan, KVM 1, is enough. Choose the plain **Ubuntu 24.04** template.
- **Domain**: optional at first. You can test by IP address.
- **Firewall**: if you switched on a firewall in Hostinger's panel, allow incoming TCP 22, 80 and 443.

## First start

Sign in to the server (`ssh root@YOUR_IP`, or the browser terminal in Hostinger's panel), then:

```
git clone https://github.com/utkarshh1023/jyotish.git
cd jyotish
cp .env.example .env
nano .env
chmod +x deploy.sh
./deploy.sh
```

In `.env` fill in `OWNER_EMAIL` and `OWNER_PASSWORD`, and `SITE_DOMAIN` if the domain already points to the server. In nano, `Ctrl+O` and Enter saves, `Ctrl+X` closes. Without a `.env`, `./deploy.sh` asks these three questions itself.

The script installs Docker if it is missing, checks the settings, builds, starts, waits until everything is healthy, tests the site from outside the containers and prints its address. The first time takes 10 to 20 minutes.

For a private repository, `git clone` asks for a GitHub user name and a [personal access token](https://github.com/settings/tokens).

## Domain and HTTPS

1. At your domain provider add an **A record**: name `@`, value: the server's IP address. For `www`, add a second one with the name `www`. Remove an old AAAA record if there is one.
2. In `.env` write `SITE_DOMAIN='example.com'`.
3. Run `./deploy.sh` again.

The certificate comes from Let's Encrypt, is renewed automatically, and http is sent to https. Until a domain is set the site runs on plain http: fine for a look, not for customers or payments.

## Everyday commands

| Command | What it does |
|---|---|
| `./update.sh` | Copies the database, gets the newest code, puts it live. If the new version does not start, the one before comes back |
| `./deploy.sh` | Applies a changed `.env`. Safe to run at any time |
| `./healthcheck.sh` | Says whether every part runs and answers |
| `./backup.sh` | Copies the database into `backups/` |
| `./restore.sh` | Lists the backups; `./restore.sh FILE` puts one back |
| `docker compose logs -f api` | Shows the API's messages live |

## Settings in `.env`

| Name | Needed | Meaning |
|---|---|---|
| `SITE_DOMAIN` | later | Domain without https://. Empty: test by IP address |
| `OWNER_EMAIL`, `OWNER_PASSWORD` | yes | The one admin account. The password needs 12 characters, is used on the first start and is then removed from the file |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for payments | `rzp_test_` moves no real money, `rzp_live_` does |
| `EMAIL_USERNAME`, `EMAIL_APP_PASSWORD` | for emails | Gmail address and a 16-letter [app password](https://myaccount.google.com/apppasswords) |
| `RESEND_API_KEY`, `EMAIL_FROM` | instead of Gmail | Needs a domain verified at Resend |
| `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` | for AI answers | |
| `STRIPE_…`, `WHATSAPP_…` | optional | |
| `DB_PASSWORD`, `JWT_SECRET`, `APP_ENCRYPTION_KEY`, `PROXY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | generated | Leave empty. After the first start never change `DB_PASSWORD` or `APP_ENCRYPTION_KEY` |
| `SITE_ADDRESS`, `SITE_URL`, `WWW_ADDRESS`, `COOKIE_SECURE` | worked out | Set by `deploy.sh` from `SITE_DOMAIN` |

Keep a private copy of `.env` somewhere other than the server. Git ignores the file.

**Razorpay webhook**: in Razorpay's dashboard add `https://YOUR_DOMAIN/api/v1/payment/webhook/razorpay` with the secret from `RAZORPAY_WEBHOOK_SECRET` in `.env` and the events `payment.captured`, `payment.failed` and `refund.processed`.

## Backups

- Every night at 03:17 a copy goes into `backups/`; the newest 14 of these are kept. Your own copies and the ones made before an update or a restore stay until you delete them.
- A copy holds the whole database, uploaded pictures included. An existing file is never overwritten, and an incomplete copy is thrown away.
- They are on the same server. Now and then fetch one to your computer: `scp root@YOUR_IP:jyotish/backups/FILE.sql.gz .`
- `restore.sh` checks the file, asks you to type `restore`, copies the present state, then replaces it.

To move to a new server, copy `.env` and one backup there, run `./deploy.sh`, then `./restore.sh FILE`.

## GitHub Actions

`.github/workflows/ci.yml` runs on every push to `main`: it tests both parts, builds the images, starts them with `deploy.sh`, and uses the running site, including sign-in, permissions, CORS, HTTPS, backup, restore, update and going back from a broken version.

### Optional: update the server after every push

1. On the server, make a key only for this:
   ```
   ssh-keygen -t ed25519 -N '' -f ~/.ssh/github_deploy
   cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys
   ```
2. On GitHub: Settings, Environments, New environment, `production`. Allow only the branch `main`. Add these **secrets**:

   | Secret | Value |
   |---|---|
   | `VPS_HOST` | the server's IP address |
   | `VPS_USER` | `root` |
   | `VPS_SSH_KEY` | everything `cat ~/.ssh/github_deploy` prints |
   | `VPS_KNOWN_HOSTS` | what `ssh-keyscan -t ed25519 YOUR_IP` prints |

3. Settings, Secrets and variables, Actions, Variables: add `VPS_DEPLOY` with the value `true`. If the project is not in `~/jyotish`, add `VPS_PATH` too.

Afterwards delete the private key from the server: `rm ~/.ssh/github_deploy`. The log of a public repository can be read by everyone; `update.sh` prints the site's address and the admin's email there, but no passwords or keys.

## When something goes wrong

| What you see | What to do |
|---|---|
| "does not point anywhere yet" | The A record is missing or new. Check with `getent hosts example.com`. Meanwhile leave `SITE_DOMAIN` empty |
| "Another program already uses port 80" | `sudo systemctl disable --now nginx apache2`, or choose the plain Ubuntu template |
| Building stops with "Killed" | Not enough memory. Add swap: `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab` |
| The site does not open, but `healthcheck.sh` is all ok | Ports 80 and 443 are closed in the provider's firewall |
| The browser warns about the certificate | The domain points to another server, or it is only minutes old. `docker compose logs caddy` says which |
| "The database did not start" after editing `.env` | `DB_PASSWORD` was changed. Put the first value back |
| Admin password forgotten | Use "Forgot password" on the admin login. It needs working email settings |
| Payment or email does not work | `./deploy.sh` says at the end whether Razorpay and Gmail accept the keys |
| Disk nearly full | `docker system df`, then `docker builder prune` |
