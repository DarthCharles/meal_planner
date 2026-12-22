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
shares. Units, weekdays, and meal types are catalogs in code, and a household's
settings row is created with the household. The database has no household or
user, so every API request answers `403 account_required` until a household and
its owner's user and membership are created. The API listens on
`http://127.0.0.1:3000`.

After changing the Ruby version or gems, stop any running server, select the
pinned Ruby, run `bundle install`, and start the server again. A running
server keeps the Ruby and gems it started with.

The development database holds the household's recipes;
[back it up](backend.md#back-up-and-restore-the-database) before resetting or
bulk-editing it.

### Configure Auth0

Use one Auth0 tenant for development and production. Create a custom API with
RS256 and the standard Auth0 access-token profile. Use its identifier as the
audience in both Rails and the SPA. Create a Single Page Application and
enable only the `Username-Password-Authentication` database connection on it;
keep social connections off. Add the exact callback, logout, and web-origin
URLs for the SPA. See [phone testing](#open-the-app-on-a-phone) for the LAN
URLs.

On the database connection, turn on **Disable Sign Ups**, brute-force
protection, and a password policy of at least "Good". Nobody can create a
login from the sign-in page, so create each development login in **User
Management → Users → Create User** with that connection, set its name, and
send it a verification email.

Deploy a post-login Action and add it to the Login flow. It calls
`api.accessToken.setCustomClaim` for `<namespace>/email` and
`<namespace>/email_verified`, using the user's email and a boolean, and for
`<namespace>/name` when the user has a name. It denies nothing; Rails decides
access.
[Auth0 Action claims](https://support.auth0.com/center/s/article/Set-ID-token-claims-using-actions)

```js
exports.onExecutePostLogin = async (event, api) => {
  const namespace = "https://comal.app/claims";
  api.accessToken.setCustomClaim(`${namespace}/email`, event.user.email);
  api.accessToken.setCustomClaim(`${namespace}/email_verified`, event.user.email_verified === true);
  if (event.user.name) {
    api.accessToken.setCustomClaim(`${namespace}/name`, event.user.name);
  }
};
```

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
  audience: https://api.example.com
  spa_client_id: your-spa-client-id
  postman_client_id: your-postman-client-id # optional
  management_client_id: your-management-client-id
  management_client_secret: your-management-client-secret
  database_connection: Username-Password-Authentication # optional
```

Without the key, set the variables below in the environment instead. Without
either, every request answers `401` and the client returns to sign-in.

| Variable | Value |
| --- | --- |
| `AUTH0_ISSUER` | Exact issuer, including the trailing slash, such as `https://your-tenant.auth0.com/`. |
| `AUTH0_AUDIENCE` | Custom API identifier, matching `VITE_AUTH0_AUDIENCE`. |
| `AUTH0_SPA_CLIENT_ID` | SPA client ID, matching `VITE_AUTH0_CLIENT_ID`. |
| `AUTH0_CLAIMS_NAMESPACE` | Action's claim prefix. Defaults to `https://comal.app/claims`. |
| `AUTH0_POSTMAN_CLIENT_ID` | Optional [Postman application](postman.md) client ID, accepted in Rails development. |
| `AUTH0_MANAGEMENT_CLIENT_ID` | Management application client ID. |
| `AUTH0_MANAGEMENT_CLIENT_SECRET` | Management application client secret. |
| `AUTH0_DATABASE_CONNECTION` | Optional database connection for member invitations. |

Production requires the issuer, audience, SPA client ID, both Management
application credentials, and `CLIENT_ORIGIN` at boot. See the
[Auth0 Management API configuration](backend.md#auth0-management-api).
Development needs network access to Auth0 to sign in and fetch signing keys.
Development and test allow direct browser requests from `http://localhost`
and `http://127.0.0.1` on any port. Set `DEV_CLIENT_ORIGIN` to allow an
additional origin. `bin/dev --lan` sets this automatically for phone testing.

### Set up the client

```bash
cd client
npm install
npm run dev
```

Vite serves the client at `http://localhost:5173/`. The client calls the API
at `VITE_API_URL`, which defaults to `http://127.0.0.1:3000`; copy
`client/.env.example` to `client/.env` and fill in the Auth0 values that
sign-in needs. The [client guide](client.md)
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
that origin, proxies API and WebSocket requests to Rails on `127.0.0.1`, and
reuses the certificate and key in `tmp/dev-certificates/` for that IP address.
If the detected address is wrong, set `LAN_IP` to the computer's Wi-Fi address.

In the development Auth0 application's settings, add the exact LAN URLs while
keeping the local desktop entries. For the example origin above, use these values.

| Auth0 setting | Example value |
| --- | --- |
| Allowed Callback URLs | `https://192.168.1.73:5173/callback` |
| Allowed Logout URLs | `https://192.168.1.73:5173` |
| Allowed Web Origins | `https://192.168.1.73:5173` |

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
`--lan`, the preview server uses the same certificate and API proxy. Restart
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

Use the host's scheduler for [weekly menu generation](backend.md#schedule-menu-generation)
and the [daily household purge](backend.md#restore-and-purge-households).

### Databases

Provision two PostgreSQL 18 databases in the hosted project. Give the
production app role access to those databases. Set both connection URLs with
TLS in the host's secret settings.

| Secret | Database |
| --- | --- |
| `DATABASE_URL` | Application data |
| `CABLE_DATABASE_URL` | Solid Cable messages |

Rails requires both URLs at boot. Run database preparation with the direct
connections before serving traffic.

```bash
RAILS_ENV=production bin/rails db:prepare
RAILS_ENV=production bin/rails ingredients:load
```

The first command prepares the application and Cable schemas. The second, run
after every migration and every change to `db/foods.csv`, adds or updates the
[listed ingredients](backend.md#food-list).

### Origins and realtime

Set `VITE_API_URL` when building the client. See the
[production API URL requirements](client.md#production-api-url).

Serve the API over HTTPS and set `CLIENT_ORIGIN` to the client's exact
origin, such as `https://meals.example.com`, for cross-origin API requests
and Cable handshakes. HTTP requests require an Auth0 bearer access token.
Rails accepts [ticketed Cable connections](../reference/api.md#realtime).
