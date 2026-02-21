# login_server
Ecosystem login server

## Features
* Allows a user to register and login to a particular ecosystem of apps
* Post-login redirect
* Branding to mimic the target app
* Database backend with connectors for **PostgreSQL** or **MySQL**
* JWT-based authentication
* Token verification endpoint for downstream apps

## User Experiences
* Click "login" from an app
  * if they have JWT the app gets credentials and handles them
  * if they aren't authenticated then they get the login flow, after which they're redirected to the app

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy and edit the environment file
cp .env.example .env
# Edit .env — set DB_DRIVER, database credentials, and JWT_SECRET

# 3. Start the server
npm start          # production
npm run dev        # development (auto-restart on changes)
```

The server auto-creates the `users` and `apps` tables on first run.

## Configuration (.env)

| Variable | Default | Description |
|---|---|---|
| `DB_DRIVER` | `postgres` | `postgres` or `mysql` |
| `PG_HOST` / `MYSQL_HOST` | `localhost` | Database host |
| `PG_PORT` / `MYSQL_PORT` | `5432` / `3306` | Database port |
| `PG_USER` / `MYSQL_USER` | `login_server` | Database user |
| `PG_PASSWORD` / `MYSQL_PASSWORD` | | Database password |
| `PG_DATABASE` / `MYSQL_DATABASE` | `login_server` | Database name |
| `JWT_SECRET` | `change-me` | Secret used to sign JWTs |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime (e.g. `1h`, `7d`) |
| `PORT` | `3000` | HTTP listen port |

## Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/login?app=KEY` | Render login form (branded if `app` is provided) |
| POST | `/login` | Authenticate & redirect with JWT |
| GET | `/register?app=KEY` | Render registration form |
| POST | `/register` | Create account & redirect with JWT |
| GET | `/logout?redirect=URL` | Clear cookie, redirect |
| GET | `/verify?token=TOKEN` | Verify a JWT, returns `{ valid, user }` |

## App Branding

Register an app in the `apps` table to enable branded login pages:

```sql
INSERT INTO apps (app_key, name, redirect_uri, logo_url, primary_color)
VALUES ('myapp', 'My App', 'https://myapp.example.com/callback', 'https://myapp.example.com/logo.png', '#e91e63');
```

Then link users to `/login?app=myapp` — the login page will show the app's name, logo, and accent color.

## Integration Guides

See **[docs/use-cases.md](docs/use-cases.md)** for detailed implementation guides covering:

* **Standard web site / app** — redirect-based login with cookie or token handling
* **API-only clients** — mobile apps, CLI tools, and service-to-service auth
* **MCP client / server** — authenticating Model Context Protocol tool calls

## Project Structure

```
src/
  index.js              # Express server entry point
  config.js             # Environment / configuration loader
  db/
    index.js            # Database abstraction (picks driver)
    postgres.js         # PostgreSQL connector
    mysql.js            # MySQL connector
  routes/
    auth.js             # Login, register, logout, verify routes
  middleware/
    errorHandler.js     # Global error handler
  views/
    auth.js             # Server-rendered HTML templates
```
