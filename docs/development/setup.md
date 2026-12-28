# Setup

[Project documentation](../../README.md)

This guide covers setting up, running, testing, and deploying Meal Planner as
a whole. The [backend guide](backend.md) and the [client guide](client.md)
cover each side's commands, code, and tests, and [AGENTS.md](../../AGENTS.md)
covers conventions, agent roles, and when to run checks.

- [Requirements](#requirements)
- [Install](#install)
- [Run](#run)
- [Test](#test)
- [Deploy](#deploy)

## Requirements

- Ruby 3.4.12, as set in `Gemfile` and `.ruby-version`
- Bundler 2.7.2, as recorded in `Gemfile.lock`
- Node.js 22.12 or newer and npm. Node 24 is recommended.
- PostgreSQL 18 and its client tools (`psql`, `pg_dump`, and `pg_restore`)
- `lsof`, used by `bin/dev`

To install Ruby and Bundler with RVM:

```bash
source "$HOME/.rvm/scripts/rvm"
rvm install 3.4.12
rvm use ruby-3.4.12
gem install bundler -v 2.7.2
```

On macOS, compile Ruby against OpenSSL 3. If RVM selects OpenSSL 1.1, install
`openssl@3` with Homebrew and pass `--with-openssl-dir="$(brew --prefix openssl@3)"`
to `rvm install`.

## Install

### Set up PostgreSQL

Set up PostgreSQL 18 on the development machine before preparing Rails.
The Mac uses a local server that can also host other apps' databases.

1. Install the PostgreSQL 18 build of Postgres.app and initialize its server.
   Put its tools on your path, open a new shell, and check that the client
   and server both report major version 18. [Postgres.app installation](https://postgresapp.com/documentation/install.html)

   ```bash
   sudo mkdir -p /etc/paths.d
   echo /Applications/Postgres.app/Contents/Versions/latest/bin | sudo tee /etc/paths.d/postgresapp
   psql --version
   psql -d postgres -c 'SELECT version()'
   ```

2. Connect as the Mac user's PostgreSQL administrator with
   `psql -d postgres`. Run `\password` and store the new administrator
   password in your password manager.

3. In Postgres.app, open **Server Settings** and show the HBA file. Replace
   the active development instance's local and loopback host rules with these
   rules. The Unix socket checks the operating-system account. Loopback TCP
   requires a password. [PostgreSQL authentication rules](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html)

   ```text
   # TYPE  DATABASE  USER  ADDRESS        METHOD
   local   all       all                  peer
   host    all       all   127.0.0.1/32   scram-sha-256
   host    all       all   ::1/128        scram-sha-256
   ```

   ```bash
   psql -d postgres -c 'SELECT pg_reload_conf()'
   ```

4. In `psql -d postgres`, create the Meal Planner role and databases. Set a
   separate password at the prompt. The role owns the app databases and can
   create them with Rails tasks.

   ```sql
   CREATE ROLE meal_planner LOGIN CREATEDB;
   \password meal_planner
   CREATE DATABASE meal_planner_development OWNER meal_planner;
   CREATE DATABASE meal_planner_cable_development OWNER meal_planner;
   CREATE DATABASE meal_planner_test OWNER meal_planner;
   REVOKE CONNECT, TEMPORARY ON DATABASE meal_planner_development FROM PUBLIC;
   REVOKE CONNECT, TEMPORARY ON DATABASE meal_planner_cable_development FROM PUBLIC;
   REVOKE CONNECT, TEMPORARY ON DATABASE meal_planner_test FROM PUBLIC;
   ```

   Repeat the matching `REVOKE` after recreating a database. Rails creates
   its tables in the default `public` schema.

5. Add this entry to `~/.pgpass` with the app role's password. Escape any
   colon or backslash in the password with a backslash and set the file's
   permissions to `0600`. [PostgreSQL password file](https://www.postgresql.org/docs/18/libpq-pgpass.html)

   ```text
   127.0.0.1:5432:*:meal_planner:<password>
   ```

   ```bash
   chmod 600 ~/.pgpass
   psql -w -h 127.0.0.1 -U meal_planner -d meal_planner_development -c 'SELECT current_user'
   env -u PGPASSWORD PGPASSFILE=/dev/null psql -w -h 127.0.0.1 -U meal_planner -d meal_planner_development
   psql -d postgres -c '\l meal_planner*'
   ```

   The first connection reports `meal_planner`. The second fails because it
   has no password. The database list shows the app role owns all three
   databases. Keep Postgres.app running while you use Meal Planner.

### Set up the API

From the repository root:

```bash
bundle install
bin/rails db:prepare
bin/rails ingredients:load
bin/rails server -b 127.0.0.1 -p 3000
```

`bin/setup` runs `bundle install`, `db:prepare`, and `ingredients:load` in one
step, then clears logs and temporary files, and restarts the API server if it is
running.
`db:prepare` loads the primary and Cable schemas or runs pending migrations.
A new application database starts empty, and
[`ingredients:load`](backend.md#food-list) adds the ingredients every household
shares. Units, weekdays, and meal types are catalogs in code. The first
sign-in with a login you create in Auth0 creates its own household, the
settings, and the owner membership. The API listens on
`http://127.0.0.1:3000`, under `/api`.

After changing the Ruby version or gems, stop any running server, select the
pinned Ruby, run `bundle install`, and start the server again. A running
server keeps the Ruby and gems it started with.

The development database holds the household's recipes;
[back it up](backend.md#back-up-and-restore-the-database) before resetting or
bulk-editing it.

### Configure Auth0

Use one Auth0 tenant for development and production. Rails signs people in
through a **Regular Web Application** and manages their logins through a
machine-to-machine application.

An existing production login gets its own household the first time it signs
in to development if it has no development account. Deleting that account
can block or delete the shared Auth0 login, affecting production access.
Use separate test logins in development. Never delete a development account
that uses a production login.

Create the Regular Web Application with these settings:

| Auth0 setting | Value |
| --- | --- |
| Token Endpoint Authentication Method | Post |
| Grant Types | Authorization Code only, without Refresh Token |
| ID token signature algorithm | RS256 |
| Connections | The `Username-Password-Authentication` database connection only |
| Allowed Callback URLs | `http://127.0.0.1:5173/api/auth/callback` |
| Allowed Logout URLs | `http://127.0.0.1:5173` |
| Allowed Web Origins | None |

The callback URL is Comal's origin followed by `/api/auth/callback`, and the
logout URL is the origin itself. Add one of each for every origin you use, such
as the [phone testing](#open-the-app-on-a-phone) address. Set **Application
Login URI** to Comal's HTTPS address, which the **Back to** button on a
set-password page opens.

On the database connection, turn on **Disable Sign Ups**, brute-force
protection, and a password policy of at least "Good". Nobody can create a
login from the sign-in page, so create each development login in **User
Management → Users → Create User** with that connection, set its name, and
send it a verification email. Open Comal and sign in with this login to get
its own empty household.

Create the machine-to-machine application for the
[Auth0 Management API](backend.md#auth0-management-api), with the permissions
listed there.

Rails reads its Auth0 settings from the process environment or, as lowercase
keys under `auth0`, from Rails encrypted credentials. Environment variables
take precedence.

In development, the settings are committed in
`config/credentials/development.yml.enc`. Copy the shared development key from
the team's password manager to `config/credentials/development.key`, which Git
ignores, or set it as `RAILS_MASTER_KEY`. Edit the settings with:

```bash
bin/rails credentials:edit --environment development
```

```yaml
auth0:
  issuer: https://your-tenant.auth0.com/
  client_id: your-web-application-client-id
  client_secret: your-web-application-client-secret
  management_client_id: your-management-client-id
  management_client_secret: your-management-client-secret
  database_connection: Username-Password-Authentication # optional
```

Without the key, set the variables below in the environment instead. Without
either, Rails logs a warning and signing in returns to the client with
`/?sign_in=failed`.

| Variable | Value |
| --- | --- |
| `AUTH0_ISSUER` | Exact issuer, including the trailing slash, such as `https://your-tenant.auth0.com/`. |
| `AUTH0_CLIENT_ID` | Regular Web Application client ID. |
| `AUTH0_CLIENT_SECRET` | Regular Web Application client secret. |
| `AUTH0_MANAGEMENT_CLIENT_ID` | Management application client ID. |
| `AUTH0_MANAGEMENT_CLIENT_SECRET` | Management application client secret. |
| `AUTH0_DATABASE_CONNECTION` | Optional database connection for member invitations. |

`APP_ORIGIN` is the one address browsers use to reach Comal. It sets the
callback and logout URLs, the [`Origin` check](../reference/api.md#origin), and
whether the session cookie is `Secure`. Rails reads it from the environment
only. It defaults to `http://127.0.0.1:5173` outside production, and
[`bin/dev`](#run-api-and-client-together) sets it. It must be an HTTPS origin,
or HTTP on `localhost` or `127.0.0.1`, written as browsers send it: lowercase,
without user info, a default port, or a trailing slash.

Production refuses to boot without `AUTH0_ISSUER`, `AUTH0_CLIENT_ID`,
`AUTH0_CLIENT_SECRET`, both Management application credentials, `APP_ORIGIN`,
the two [database URLs](#databases), and a
[secret key base](#settings). Development needs network access to
Auth0 to sign in.

### Set up the client

```bash
cd client
npm install
npm run dev
```

Vite serves the client at `http://127.0.0.1:5173/` and passes `/api` and
`/cable` to Rails on `http://127.0.0.1:3000`. Open that address, not
`localhost`: it must match Rails's `APP_ORIGIN`, or Rails refuses changes and
live updates. The client needs no `.env` file. The [client guide](client.md)
lists the client's commands.

### Git hooks

Enable the tracked hooks once per clone, from the repository root:

```bash
git config --local core.hooksPath .githooks
```

When a commit stages files under `client/`, the pre-commit hook runs ESLint
with `--fix --max-warnings=0` on the staged JavaScript and TypeScript files, then
Prettier with `--write --ignore-unknown` on the staged client files. It needs the
client dependencies installed. Commits without client files skip it.

The hook stops the commit when:

- a staged client file also has unstaged changes; stage or stash them first;
- ESLint reports an error or warning, or Prettier fails;
- either tool changed a file; review and stage the fixes, then commit again.

The hook never stages changes itself.

## Run

### Run API and client together

After installing both sets of dependencies, start both servers from the
repository root:

```bash
bin/dev
```

`Ctrl+C` stops both, and if either server exits, `bin/dev` stops the other. `bin/dev --help` prints its options.

| Variable | Default | Purpose |
| --- | --- | --- |
| `API_HOST` | `127.0.0.1` | Rails bind address |
| `API_PORT` | `3000` | Rails port |
| `CLIENT_HOST` | `127.0.0.1` | Vite bind address |
| `CLIENT_PORT` | `5173` | Vite port. Vite fails instead of choosing another port. |
| `LAN_IP` | Detected | Address used by `--lan` |

`bin/dev` gives both servers two more variables, replacing any values already
set: `APP_ORIGIN`, the client address it prints, and `DEV_API_TARGET`, the
Rails address Vite passes `/api` and `/cable` to. Without `--lan`,
`CLIENT_HOST` must be `127.0.0.1` or `localhost`, because Rails refuses a plain
HTTP `APP_ORIGIN` on any other host.

Before starting, `bin/dev` checks both ports. If a process is listening, it
lists the process name, PID, and address and asks whether to terminate it.
Answering `y` sends `SIGTERM` and starts the servers once the ports are free.
Without an interactive terminal, an occupied port stops startup.

#### Open the app on a phone

Install mkcert on the development computer and set up its local certificate
authority.

```bash
brew install mkcert
mkcert -install
```

Find the public root certificate at `rootCA.pem` in the directory printed by
`mkcert -CAROOT`. Transfer that certificate to your phone. Keep
`rootCA-key.pem` on the development computer. See the
[mkcert mobile setup](https://github.com/FiloSottile/mkcert#mobile-devices).

- **iPhone** — Open the certificate and install the downloaded profile in
  Settings. Then open **General → About → Certificate Trust Settings** and turn
  on full trust for the mkcert root. [Apple instructions](https://support.apple.com/en-us/102390)
- **Android** — In Settings, search for **Install a certificate**. Under
  **Encryption & credentials**, choose **CA certificate** and select the mkcert
  root certificate. Menu names vary by device. [Pixel instructions](https://support.google.com/pixelphone/answer/2844832)

Connect the phone to the same Wi-Fi as the development computer and start
the servers.

```bash
bin/dev --lan
```

`--lan` prints an HTTPS URL such as `https://192.168.1.73:5173`. Vite serves
that origin, passes `/api` and `/cable` to Rails on `127.0.0.1`, and
reuses the certificate and key in `tmp/dev-certificates/` for that IP address.
If the detected address is wrong, set `LAN_IP` to the computer's Wi-Fi address.

In the development Auth0 application's settings, add the exact LAN URLs while
keeping the local desktop entries. For the example origin above, use these values.

| Auth0 setting | Example value |
| --- | --- |
| Allowed Callback URLs | `https://192.168.1.73:5173/api/auth/callback` |
| Allowed Logout URLs | `https://192.168.1.73:5173` |

Open the printed HTTPS URL on the phone. If the LAN address or Vite port
changes, update the Auth0 entries to match. See
[Auth0's callback URL guidance](https://support.auth0.com/center/s/article/Callback-URL-Mismatch-Error-Is-Not-in-the-List-of-Allowed-Callback-URLs).

#### Serve a production build

The service worker and the offline page run only in production builds. To try
them, add `--preview`, alone or with `--lan`:

```bash
bin/dev --lan --preview
```

`--preview` runs `npm run build` and then serves the build with `vite preview`
on the same host and port, so the URL and Auth0 entries stay the same. With
`--lan`, the preview server uses the same certificate and proxy. Restart
`bin/dev` to pick up client changes; the build does not reload.

The service worker stays installed for the origin after you return to the Vite
dev server. To remove it on an iPhone, open **Settings → Apps → Safari →
Advanced → Website Data** and delete the entry for the development address.

### Browse the docs

```bash
bin/docs
```

`bin/docs` serves the documentation as a local website at
`http://127.0.0.1:8000/`, with a sidebar, search, and pages that update on
save. When port 8000 is busy it uses the next free port and prints it;
`--port` picks a port. It runs the viewer from the
[documentation standard](https://github.com/DarthCharles/docs-standard),
which it expects beside this repository as `../docs-standard`; set
`DOCS_STANDARD_DIR` to use another checkout. The first run installs the
viewer's Python packages.

## Test

Each side has its own tests: the [backend tests](backend.md#tests) run with
`bundle exec rails test` from the repository root, and the
[client tests](client.md#tests) run from `client/`. Browser tests replace the
API with mocked responses, so they do not exercise Rails.

### Continuous integration

GitHub Actions runs two independent workflows on every push and pull request:

| Workflow | Steps |
| --- | --- |
| `.github/workflows/rails-tests.yml` | Start a PostgreSQL 18 service with a disposable password, install PostgreSQL 18 client tools, load the test schema, run `rails test`, run `zeitwerk:check`, regenerate the [client types](backend.md#generated-client-types) and fail if they differ from the committed files |
| `.github/workflows/client-tests.yml` | From `client/`: `npm ci`, install Chromium, `npm run build`, `npm run test:unit`, `npx tsc -p tsconfig.tests.json`, `npm run test:browser` |

## Deploy

Comal runs as one Vercel project, and a push to `main` deploys it. Before a push
that needs a migration or changes `db/foods.csv`,
[prepare the databases](#databases).

[`vercel.json`](../../vercel.json) defines two services on one origin:

| Service | Built from | Receives |
| --- | --- | --- |
| `api` | [`Dockerfile`](../../Dockerfile), a Rails container in Washington, D.C. (`iad1`) | `/api/<path>`, and `/cable`, a WebSocket, both with their paths unchanged |
| `client` | `client/`, a static Vite build | Every other path; a path that names no file serves `index.html` |

Deploying schedules no tasks. Run
[weekly menu generation](backend.md#schedule-menu-generation) and the
[daily household purge](backend.md#restore-and-purge-households) from a
scheduler.

### Settings

Set these as environment variables of the Vercel project, for the Production
environment. The image build reads none of them. Rails refuses to boot without
the database URLs, `APP_ORIGIN`, and the five required Auth0 settings.

| Setting | Value |
| --- | --- |
| `PORT` | `3000`. Vercel sends requests to this port of the container; without the setting it uses port 80, where Rails does not listen. |
| `APP_ORIGIN` | The origin browsers use, exactly, such as `https://comal-meal-planner.vercel.app` |
| `SECRET_KEY_BASE` | Secret. A long random value, such as the output of `bin/rails secret`. It encrypts the cookie that holds a sign-in in progress. |
| `DATABASE_URL` | Secret. The application database, with TLS |
| `CABLE_DATABASE_URL` | Secret. The Solid Cable database, with TLS |
| `AUTH0_ISSUER`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_MANAGEMENT_CLIENT_ID`, `AUTH0_MANAGEMENT_CLIENT_SECRET` | The [Auth0 settings](#configure-auth0); both client secrets are secrets |
| `AUTH0_DATABASE_CONNECTION` | Optional, as under [Configure Auth0](#configure-auth0) |
| `APP_TIME_ZONE` | The server's time zone: `America/Hermosillo` for this deployment. Without it, `UTC` |

Register the origin's callback and logout URLs in
[Auth0](#configure-auth0).

### Databases

Provision two PostgreSQL 18 databases, near the `iad1` region, and give the
production app role access to them. One holds application data
(`DATABASE_URL`), the other Solid Cable messages (`CABLE_DATABASE_URL`).

Containers do not migrate when they start. From a checkout of the commit you are
about to push, run the block below and enter each database's direct connection
URL at its prompt. The URLs stay out of the screen and the shell history, and
last only as long as the subshell; keep them out of `.env` files too. The two
tasks use only the database URLs. The placeholders satisfy the checks Rails makes
when it boots in production.

```bash
(
  printf 'Application database URL: '; read -rs DATABASE_URL; echo
  printf 'Cable database URL: '; read -rs CABLE_DATABASE_URL; echo
  export DATABASE_URL CABLE_DATABASE_URL RAILS_ENV=production
  export APP_ORIGIN=https://placeholder.invalid SECRET_KEY_BASE=placeholder
  export AUTH0_ISSUER=https://placeholder.invalid/
  export AUTH0_CLIENT_ID=placeholder AUTH0_CLIENT_SECRET=placeholder
  export AUTH0_MANAGEMENT_CLIENT_ID=placeholder AUTH0_MANAGEMENT_CLIENT_SECRET=placeholder
  bin/rails db:prepare && bin/rails ingredients:load
)
```

The first command prepares the application and Cable schemas. The second, run
after every migration and every change to `db/foods.csv`, adds or updates the
[listed ingredients](backend.md#food-list).

### Back up the hosted database

Hosted backups are manual. Neon's Free plan schedules none: it keeps six hours
of change history (up to 1 GB) and one manual snapshot. [Neon backups](https://neon.com/docs/postgres/backup-restore/backups)
Take a copy before a migration or a bulk edit, and whenever losing the changes
since the last copy would matter.

Run this block and enter the application database's direct connection URL at
the prompt. As under [Databases](#databases), the URL lasts only as long as the
subshell.

```bash
(
  printf 'Application database URL: '; read -rs DATABASE_URL; echo
  export DATABASE_URL RAILS_ENV=production
  export CABLE_DATABASE_URL=postgresql://placeholder.invalid/placeholder
  export APP_ORIGIN=https://placeholder.invalid SECRET_KEY_BASE=placeholder
  export AUTH0_ISSUER=https://placeholder.invalid/
  export AUTH0_CLIENT_ID=placeholder AUTH0_CLIENT_SECRET=placeholder
  export AUTH0_MANAGEMENT_CLIENT_ID=placeholder AUTH0_MANAGEMENT_CLIENT_SECRET=placeholder
  bin/rails db:backup DIR="db/backups/$(date +%Y-%m-%d-%H%M)-production"
)
```

The archive holds personal data, such as members' emails. Restore it as in
[Back up and restore the database](backend.md#back-up-and-restore-the-database).
The Cable database needs no copy; it holds only messages in transit.

### Origin and realtime

The browser reaches the client and the API over HTTPS on one origin, and its
`Origin` and `Cookie` headers reach Rails unchanged. Vercel ends TLS and
redirects HTTP to HTTPS. `APP_ORIGIN` decides whether cookies are `Secure`, and
Rails accepts [ticketed Cable connections](../reference/api.md#realtime) from
that origin. A Cable connection closes when the function reaches its maximum
duration, and the client connects again.
