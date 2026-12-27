# One server for everything

`setup.sh` runs the website, HTTPS certificate, API, MySQL and a nightly backup on a single Ubuntu server, for example Oracle Cloud's Always Free Ampere VM (1 OCPU and 6 GB is enough).

1. Create an Ubuntu 24.04 server with a public IP. Allow incoming TCP 80 and 443 in the cloud's own network rules.
2. Point a domain, or a free DuckDNS name, at that IP.
3. On the server:

```
git clone https://github.com/utkarshh1023/jyotish.git
cd jyotish
bash deploy/setup.sh
```

It asks for the address, the admin account and the optional Razorpay and Gmail keys, starts everything, and says whether Razorpay and Gmail accepted the keys. If you already have a filled `deploy/.env` (see `.env.example`), it uses that and asks only for what is missing. Everything secret stays in that file on the server.

**Check a running site**: `bash deploy/smoke.sh https://your-address`

- **Update**: `git pull && bash deploy/setup.sh`
- **Add a key later**: edit `deploy/.env`, then run `setup.sh` again.
- **Razorpay webhook**: `https://<address>/api/v1/payment/webhook/razorpay`, with the `RAZORPAY_WEBHOOK_SECRET` from `deploy/.env`.
- **Backups**: `deploy/backups/`, one a day, 14 kept. They sit on the same server, so download one now and then.
- **Restore**: `gunzip -c deploy/backups/FILE.sql.gz | sudo docker compose -f deploy/compose.yml exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u"$MYSQL_USER" consultastro'`
