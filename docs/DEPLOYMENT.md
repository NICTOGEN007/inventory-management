# Deployment

StockSmart runs as three containers: MongoDB, the API and the web app (nginx serving the built
React app and forwarding `/api` to the API). Below are three ways to run it, from a laptop demo to
a shop's own server, then a checklist for real use.

| Option                        | Good for                  | HTTPS | Cost                           |
| ----------------------------- | ------------------------- | ----- | ------------------------------ |
| A. Docker Compose on a laptop | Demos, the project review | No    | Free                           |
| B. One server with a domain   | A real shop               | Yes   | A small VPS (₹500–1,000/month) |
| C. Managed services           | No server to look after   | Yes   | Free tiers to start            |

## A. Laptop demo

```bash
docker compose up --build
docker compose exec api node apps/api/dist/seed.js --reset --force   # demo data, once
```

Open http://localhost:8080. Details and logins are in the [README](../README.md#getting-started).
This uses demo secrets and plain HTTP, so keep it on your own machine.

## B. One server with a domain name (recommended for a real shop)

You need a Linux server (for example Ubuntu 24.04 with 1 vCPU and 1–2 GB RAM) with Docker
installed, and a domain or subdomain (e.g. `shop.example.com`) whose DNS A record points at the
server's IP address. Ports 80 and 443 must be open.

[`deploy/docker-compose.prod.yml`](../deploy/docker-compose.prod.yml) adds
[Caddy](https://caddyserver.com/) in front, which gets and renews a free HTTPS certificate from
Let's Encrypt. Only Caddy is reachable from the internet; MongoDB, the API and nginx stay on
Docker's private network.

```bash
git clone https://github.com/NICTOGEN007/inventorymanagement.git
cd inventorymanagement

# Keep the secrets in a file that is never committed (.env is in .gitignore).
cat > .env <<EOF
DOMAIN=shop.example.com
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
# Optional: the AI assistant (https://aistudio.google.com/apikey)
GEMINI_API_KEY=
EOF

docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
```

Open `https://shop.example.com`. Docker Compose reads `.env` from the project folder; the
override refuses to start without `DOMAIN` and `JWT_ACCESS_SECRET`, and it turns on secure cookies.

**First run: the shop and its owner.** For a real shop, do not load the demo data. Create the
shop's details and the first admin account on the empty database instead:

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml exec \
  -e ADMIN_PASSWORD='choose-a-strong-one-1' api node apps/api/dist/setup.js \
  --shop-name "Sri Ganesh Stores" --gstin 29ABCDE1234F1ZW \
  --admin-name "Ravi Kumar" --admin-email ravi@example.com
```

The GSTIN's first two digits set the shop's state, which decides CGST + SGST or IGST. Without
`ADMIN_PASSWORD` a random password is made and printed once. The command never overwrites existing
settings or adds a second admin, so running it twice is safe. The owner then signs in, adds staff
under **Users**, and adds suppliers and products. (Outside Docker: `npm run setup -- --shop-name …`.)

To try the system with demo data first and then start for real, erase the demo database
(`docker compose down -v` deletes all data) and bring it up again before running `setup`.

**Updating to a new version:**

```bash
git pull
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml up -d --build
```

The database lives in the `mongo-data` volume and survives updates and restarts.

## C. Managed services

- **Database:** [MongoDB Atlas](https://www.mongodb.com/atlas) free tier (M0). Atlas clusters are
  replica sets, so transactions work. Use its connection string as `MONGODB_URI`.
- **API:** any host that runs a Dockerfile, such as Render, Railway or Fly.io. Build
  `apps/api/Dockerfile` from the repository root and set `MONGODB_URI`, `JWT_ACCESS_SECRET`,
  `COOKIE_SECURE=true`, `CORS_ORIGIN` (the web app's address) and optionally `GEMINI_API_KEY`.
- **Web app:** build `apps/web/Dockerfile` and change the `proxy_pass` in `apps/web/nginx.conf` to
  the API's address, so the browser still talks to one site and the session cookie stays
  same-site. (If the web app and API end up on different sites, set `COOKIE_SAME_SITE=none` on the
  API; this needs HTTPS.)

Free tiers often sleep when idle, so the first request after a pause can take a few seconds.

## Checklist for real use

- [ ] A long random `JWT_ACCESS_SECRET` (`openssl rand -hex 32`), kept out of Git.
- [ ] HTTPS, with `COOKIE_SECURE=true` (the production override sets it).
- [ ] MongoDB not reachable from the internet (the production override closes its port).
- [ ] Shop name and GSTIN set with `setup` (they are printed on every invoice).
- [ ] No demo data or demo accounts on the live database; every person has their own account.
- [ ] Daily backups (below), with a restore tried at least once.
- [ ] If the assistant is on: the owner knows questions and summary figures go to Google (the
      chat page says so), and has read Google's terms for the free tier.

## Backups

Back up the database every day and keep copies somewhere other than the server:

```bash
# Backup (writes a single compressed file)
docker compose exec -T mongo mongodump --archive --gzip --db inventory > backup-$(date +%F).gz

# Restore (replaces the current data)
docker compose exec -T mongo mongorestore --archive --gzip --drop < backup-2026-10-17.gz
```

A cron entry such as `0 23 * * * cd /path/to/inventorymanagement && docker compose exec -T mongo
mongodump --archive --gzip --db inventory > /backups/inventory-$(date +\%F).gz` runs it nightly.

## Health and logs

- `GET /api/health` answers `{"status":"ok","database":"connected"}`; use it for uptime checks.
- `docker compose logs -f api` shows the API's structured logs (one JSON line per request).
- `docker compose logs mongo` shows the database's logs, which are kept out of
  `docker compose up` to keep the output readable.
