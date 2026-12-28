# Putting the site on a server

The same three steps on every provider: get a server, fill in `.env`, run `./deploy.sh`. The code never changes. Only creating the server and opening its firewall differ, and [that is listed per provider](#providers).

```
Browser ── 443/80 ──> caddy ──┬── /api, sitemap, robots ──> api (Spring Boot) ──> db (MySQL)
                              └── everything else ────────> web (Nginx, React files)
```

Only `caddy` can be reached from the internet. The database has no public port and no way out.

## What you need

A 64-bit server (Intel, AMD or Arm) with Ubuntu 22.04 or 24.04, or Debian 12, and 15 GB of free disk. Other Linux systems work once Docker is installed on them.

| Memory | Good for |
|---|---|
| 1 GB | A trial or a few visitors. Needs 2 GB of [swap](#when-something-goes-wrong) for building, and is slow while it builds |
| 2 GB | A small site. Add 1 to 2 GB of swap for building |
| **4 GB** | **Recommended** |
| 8 GB and more | A busy site |

`deploy.sh` looks at the memory and sets the limits of the API and the database to match. `MEMORY_PROFILE` in `.env` overrides it.

## First start

Sign in to the server, then:

```
git clone https://github.com/utkarshh1023/jyotish.git
cd jyotish
cp .env.example .env
nano .env
chmod +x deploy.sh
./deploy.sh
```

In `.env` fill in `OWNER_EMAIL` and `OWNER_PASSWORD`, and `SITE_DOMAIN` if the domain already points to the server. In nano, `Ctrl+O` and Enter saves, `Ctrl+X` closes. Without a `.env`, `./deploy.sh` asks these three questions itself.

The script asks before it installs Docker (`./deploy.sh --install-docker` allows it beforehand). It checks the settings, builds, starts, waits until everything is healthy, tests the site through its public door and prints its address. The first time takes 10 to 20 minutes, longer on a small server.

For a private repository, `git clone` asks for a GitHub user name and a [personal access token](https://github.com/settings/tokens).

## Providers

The steps above stay the same. "Firewall" means: let TCP 22, 80 and 443 in.

| Provider | Create | Sign in | Firewall |
|---|---|---|---|
| **Any Ubuntu or Debian VPS** | Plain Ubuntu 24.04 | `ssh root@IP` | If the panel has one, open the three ports. `deploy.sh` opens `ufw` by itself |
| **Hostinger** | VPS, operating system: plain Ubuntu 24.04 | `ssh root@IP`, or the browser terminal in the panel | Open unless you created a firewall in the panel. Then add the three ports |
| **OVHcloud** | VPS with Ubuntu 24.04 | `ssh ubuntu@IP` | Open unless you switched on the network firewall |
| **Contabo** | VPS with Ubuntu 24.04 | `ssh root@IP` | Open unless you created one in the panel |
| **DigitalOcean** | Droplet, Ubuntu 24.04 | `ssh root@IP` | Open unless you attached a Cloud Firewall |
| **AWS EC2** | Instance with Ubuntu 24.04, 25 GB disk. Give it an Elastic IP, or the address changes when it is stopped | `ssh -i KEY.pem ubuntu@IP` | Security group: add HTTP 80 and HTTPS 443 from 0.0.0.0/0 |
| **Oracle Cloud** | Instance with Canonical Ubuntu 24.04. `VM.Standard.A1.Flex` with 1 OCPU and 6 GB fits | `ssh -i KEY ubuntu@IP` | Security list of the subnet: add ingress rules for TCP 80 and 443 from 0.0.0.0/0 |
| **Google Cloud** | VM with Ubuntu 24.04 and a static external address | SSH button in the console | Tick "Allow HTTP traffic" and "Allow HTTPS traffic" |
| **Azure** | VM with Ubuntu 24.04 and a static public address | `ssh azureuser@IP` | Networking: inbound rules for 80 and 443 |

### Moving to another provider

1. Old server: `./backup.sh`, then fetch the file it names and `.env` to your computer.
2. New server: clone the repository, put the same `.env` in it, run `./deploy.sh`. Until the domain points here, leave `SITE_DOMAIN` empty.
3. Copy the backup into `backups/` and run `./restore.sh backups/FILE.sql.gz`.
4. Point the domain's A record to the new server, fill in `SITE_DOMAIN`, run `./deploy.sh`.

The `.env` must be the same one: `APP_ENCRYPTION_KEY` opens data in the backup. `OWNER_PASSWORD` is empty in it, so put any 12 characters there for the first start; after the restore your old admin password is valid again.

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
| `MEMORY_PROFILE` | optional | `auto`, `1gb`, `2gb`, `4gb` or `8gb` |
| `BACKUP_KEEP` | optional | How many nightly backups are kept, 14 by default |
| `JAVA_OPTS` | optional | Replaces the Java memory settings |
| `DB_PASSWORD`, `JWT_SECRET`, `APP_ENCRYPTION_KEY`, `PROXY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | generated | Leave empty. After the first start never change `DB_PASSWORD` or `APP_ENCRYPTION_KEY` |
| `COMPOSE_FILE`, `SITE_ADDRESS`, `SITE_URL`, `WWW_ADDRESS`, `COOKIE_SECURE`, `API_MEMORY`, `DB_MEMORY`, `DB_BUFFER` | worked out | Set by `deploy.sh` on every run |

Keep a private copy of `.env` somewhere other than the server. Git ignores the file.

**Razorpay webhook**: in Razorpay's dashboard add `https://YOUR_DOMAIN/api/v1/payment/webhook/razorpay` with the secret from `RAZORPAY_WEBHOOK_SECRET` in `.env` and the events `payment.captured`, `order.paid`, `refund.processed` and `refund.failed`.

## Backups

- Every night at 03:17 a copy goes into `backups/`; the newest 14 of these are kept (`BACKUP_KEEP`). Your own copies and the ones made before an update or a restore stay until you delete them.
- A copy holds the whole database, uploaded pictures included. An existing file is never overwritten, and an incomplete copy is thrown away.
- They are on the same server. Now and then fetch one to your computer: `scp root@YOUR_IP:jyotish/backups/FILE.sql.gz .`
- `restore.sh` checks the file, asks you to type `restore`, copies the present state, then replaces it.

## GitHub Actions

`.github/workflows/ci.yml` runs on every push to `main`: it tests both parts, looks for leaked keys and for libraries with known weaknesses, builds the images, starts them with `deploy.sh`, and uses the running site, including sign-in, permissions, CORS, HTTPS, backup, restore, update and going back from a broken version.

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
   | `VPS_USER` | `root`, or `ubuntu` where the table above says so |
   | `VPS_SSH_KEY` | everything `cat ~/.ssh/github_deploy` prints |
   | `VPS_KNOWN_HOSTS` | what `ssh-keyscan -t ed25519 YOUR_IP` prints |

3. Settings, Secrets and variables, Actions, Variables: add `VPS_DEPLOY` with the value `true`. If the project is not in `~/jyotish`, add `VPS_PATH` too.

Afterwards delete the private key from the server: `rm ~/.ssh/github_deploy`. The log of a public repository can be read by everyone; `update.sh` prints the site's address and the admin's email there, but no passwords or keys.

## When something goes wrong

| What you see | What to do |
|---|---|
| "does not point anywhere yet" | The A record is missing or new. Check with `getent hosts example.com`. Meanwhile leave `SITE_DOMAIN` empty |
| "Another program already uses port 80" | `sudo systemctl disable --now nginx apache2`, or choose the plain Ubuntu template |
| Building stops with "Killed" | Not enough memory. Add swap: `sudo sh -c "fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab"` |
| The site does not open, but `healthcheck.sh` is all ok | Ports 80 and 443 are closed in the provider's firewall. On Oracle Cloud the server's own firewall can be the cause too: `sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT && sudo netfilter-persistent save` |
| The browser warns about the certificate | The domain points to another server, or it is only minutes old. `docker compose logs caddy` says which |
| "The database did not start" after editing `.env` | `DB_PASSWORD` was changed. Put the first value back |
| Admin password forgotten | Use "Forgot password" on the admin login. It needs working email settings |
| Payment or email does not work | `./deploy.sh` says at the end whether Razorpay and Gmail accept the keys |
| Disk nearly full | `docker system df`, then `docker builder prune`. Never use `docker compose down -v` or `docker volume prune`: they delete the database |
