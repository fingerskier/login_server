# Use-Case Integration Guide

This guide covers how to integrate the login server into three common architectures:

1. [Standard Web Site / App](#1-standard-web-site--app) — server-rendered or SPA with a browser
2. [API-Only Clients](#2-api-only-clients) — mobile apps, CLI tools, service-to-service
3. [MCP Client / Server](#3-mcp-client--server) — Model Context Protocol tool authentication

---

## 1. Standard Web Site / App

This is the most common pattern: a web application running in a browser that delegates authentication to the login server and receives users back via redirect.

### Overview

```
Browser              Your App              Login Server
  │                    │                       │
  │── click "Log in" ──>│                       │
  │                    │── redirect ──────────>│
  │                    │                       │── render login form
  │                    │                       │<── user submits creds
  │                    │                       │── validate + sign JWT
  │<─── redirect with ?token=JWT ──────────────│
  │── /callback?token= ─>│                       │
  │                    │── store token          │
  │                    │── verify (optional) ──>│
  │                    │<── { valid, user } ────│
  │<── authenticated ──│                       │
```

### Step 1 — Register your app

Insert a row in the `apps` table so the login server can brand the page and knows where to redirect after authentication:

```sql
INSERT INTO apps (app_key, name, redirect_uri, logo_url, primary_color)
VALUES (
  'mywebapp',
  'My Web App',
  'https://mywebapp.example.com/auth/callback',
  'https://mywebapp.example.com/logo.png',
  '#4a90d9'
);
```

### Step 2 — Redirect to the login server

When an unauthenticated user tries to access a protected page, redirect them:

```html
<a href="https://login.example.com/login?app=mywebapp">Log in</a>
```

Or programmatically:

```js
// Express middleware example
function requireAuth(req, res, next) {
  const token = req.cookies.token;
  if (!token) {
    return res.redirect('https://login.example.com/login?app=mywebapp');
  }
  next();
}
```

### Step 3 — Handle the callback

After successful login the user is redirected to your `redirect_uri` with the JWT appended as a query parameter. A cookie named `token` is also set (useful when login server and app share a parent domain).

```js
// GET /auth/callback
app.get('/auth/callback', (req, res) => {
  const token = req.query.token;
  if (!token) return res.redirect('/login-failed');

  // Option A: set your own httpOnly cookie
  res.cookie('session_token', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  res.redirect('/dashboard');
});
```

### Step 4 — Verify the token

On subsequent requests, verify the token either locally or via the login server:

**Option A — Local verification (recommended for performance)**

Use the same `JWT_SECRET` configured on the login server:

```js
const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET;

function authenticate(req, res, next) {
  const token = req.cookies.session_token;
  if (!token) return res.redirect('https://login.example.com/login?app=mywebapp');

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.clearCookie('session_token');
    res.redirect('https://login.example.com/login?app=mywebapp');
  }
}
```

**Option B — Remote verification via `/verify`**

If you don't want to share the JWT secret with downstream apps:

```js
async function authenticate(req, res, next) {
  const token = req.cookies.session_token;
  if (!token) return res.redirect('https://login.example.com/login?app=mywebapp');

  const resp = await fetch(
    `https://login.example.com/verify?token=${encodeURIComponent(token)}`
  );
  const data = await resp.json();

  if (!data.valid) {
    res.clearCookie('session_token');
    return res.redirect('https://login.example.com/login?app=mywebapp');
  }

  req.user = data.user; // { id, email }
  next();
}
```

### Step 5 — Logout

Link to the login server's logout endpoint with a redirect back to your app:

```html
<a href="https://login.example.com/logout?redirect=https://mywebapp.example.com">
  Log out
</a>
```

### SPA (Single-Page Application) Notes

For client-side SPAs (React, Vue, etc.) the flow is the same, but you handle the callback in the browser:

```js
// On your callback page (e.g. /auth/callback)
const params = new URLSearchParams(window.location.search);
const token = params.get('token');

if (token) {
  // Store for API calls
  localStorage.setItem('token', token);

  // Clean the URL
  window.history.replaceState({}, '', '/dashboard');
}
```

Then include the token on API requests to your backend:

```js
fetch('/api/data', {
  headers: { Authorization: `Bearer ${token}` },
});
```

> **Security note:** `localStorage` is vulnerable to XSS. For higher-security apps prefer an httpOnly cookie set by your backend callback handler (see Step 3 above).

---

## 2. API-Only Clients

For clients that don't have a browser — mobile apps, CLI tools, scripts, or service-to-service calls — you authenticate directly against the login server's API endpoints.

### Overview

```
Client                          Login Server
  │                                │
  │── POST /login (JSON) ────────>│
  │                                │── validate credentials
  │<── 302 redirect with ?token ──│
  │                                │
  │── extract token from Location  │
  │── GET /verify?token=... ─────>│  (optional)
  │<── { valid: true, user } ─────│
  │                                │
  │── use token for your APIs ──> │
```

### Authentication

POST credentials to `/login` as form data or JSON. The server responds with a `302` redirect containing the token. API clients should **not follow the redirect** and instead extract the token from the `Location` header.

**cURL example:**

```bash
# -D - dumps headers, -o /dev/null discards body, --max-redirs 0 prevents following
TOKEN=$(curl -s -D - -o /dev/null --max-redirs 0 \
  -X POST https://login.example.com/login \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'email=user@example.com&password=secret123' \
  2>&1 | grep -i '^location:' | sed 's/.*token=//;s/\r//')

echo "Token: $TOKEN"
```

**Node.js example:**

```js
async function login(email, password) {
  const resp = await fetch('https://login.example.com/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }),
    redirect: 'manual', // don't follow the 302
  });

  const location = resp.headers.get('location');
  const url = new URL(location, 'https://login.example.com');
  return url.searchParams.get('token');
}
```

**Python example:**

```python
import requests

def login(email, password):
    resp = requests.post(
        "https://login.example.com/login",
        data={"email": email, "password": password},
        allow_redirects=False,
    )
    location = resp.headers["Location"]
    # Extract token from query string
    from urllib.parse import urlparse, parse_qs
    qs = parse_qs(urlparse(location).query)
    return qs["token"][0]
```

### Registration

Same pattern, but POST to `/register`:

```bash
TOKEN=$(curl -s -D - -o /dev/null --max-redirs 0 \
  -X POST https://login.example.com/register \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'email=new@example.com&password=secret123&display_name=New+User' \
  2>&1 | grep -i '^location:' | sed 's/.*token=//;s/\r//')
```

### Token Verification

Verify a token from your backend before trusting it:

```bash
curl -s https://login.example.com/verify?token=YOUR_JWT_HERE
# {"valid":true,"user":{"id":1,"email":"user@example.com"}}
```

### Using the Token

Once you have a token, include it in requests to your own API services:

```js
// Client side
const resp = await fetch('https://api.example.com/resource', {
  headers: { Authorization: `Bearer ${token}` },
});
```

```js
// Your API service middleware
function authenticate(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing token' });
  }
  const token = auth.slice(7);

  // Verify locally or via /verify endpoint (see web app section)
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}
```

### Mobile App Notes

For mobile apps the flow is similar, but you typically:

1. Show a login form natively in the app
2. POST credentials to `/login` with `redirect: 'manual'`
3. Extract the token from the redirect `Location` header
4. Store the token in the platform's secure storage (Keychain on iOS, EncryptedSharedPreferences on Android)
5. Attach it as a `Bearer` token on all API requests

### Token Refresh

The login server issues tokens with a configurable expiry (default: 7 days). There is no refresh-token endpoint — when a token expires, the client must re-authenticate. For long-lived sessions, consider:

- Setting a longer `JWT_EXPIRES_IN` on the login server
- Prompting the user to re-login when a `401` is received

---

## 3. MCP Client / Server

[Model Context Protocol (MCP)](https://modelcontextprotocol.io) is a standard for connecting AI assistants to external tools and data sources. This section explains how to use the login server to authenticate MCP tool calls.

The login server itself does not implement MCP directly. Instead, your MCP server uses the login server as its **auth backend** — verifying that tool requests come from authenticated users.

### Architecture

```
AI Host / Client         MCP Server              Login Server
  │                       │                         │
  │── user logs in ──────────────────────────────>│
  │<── JWT token ─────────────────────────────────│
  │                       │                         │
  │── tool call ────────>│                         │
  │   (Bearer JWT)        │── GET /verify?token= ─>│
  │                       │<── { valid, user } ────│
  │                       │── execute tool          │
  │<── tool result ──────│                         │
```

### Step 1 — Authenticate the user

Before issuing MCP tool calls, the client obtains a JWT from the login server. This can be done through either the browser-based flow or the API-only flow described in the sections above, depending on your client type.

### Step 2 — Build your MCP server with auth middleware

Your MCP server should verify the JWT on every incoming request. Here is an example using the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk):

```js
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import express from 'express';
import jwt from 'jsonwebtoken';

const LOGIN_SERVER_URL = process.env.LOGIN_SERVER_URL || 'https://login.example.com';
const JWT_SECRET = process.env.JWT_SECRET; // shared secret, or use /verify

// --- Auth middleware ---
async function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = auth.slice(7);

  // Option A: verify locally with shared secret
  if (JWT_SECRET) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid token' });
    }
  }

  // Option B: verify via login server
  const resp = await fetch(`${LOGIN_SERVER_URL}/verify?token=${encodeURIComponent(token)}`);
  const data = await resp.json();
  if (!data.valid) {
    return res.status(401).json({ error: 'Invalid token' });
  }
  req.user = data.user;
  next();
}

// --- MCP server setup ---
const server = new McpServer({
  name: 'my-mcp-server',
  version: '1.0.0',
});

// Register your tools
server.tool('get-user-profile', 'Retrieve the current user profile', {}, async (params, extra) => {
  // Access user from auth context
  const user = extra.requestContext?.user;
  return {
    content: [{ type: 'text', text: JSON.stringify(user) }],
  };
});

// --- HTTP transport with auth ---
const app = express();

app.use('/mcp', requireAuth, async (req, res) => {
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  // Pass user context through to tool handlers
  transport.requestContext = { user: req.user };
  await server.connect(transport);
  await transport.handleRequest(req, res);
});

app.listen(4000, () => console.log('MCP server on :4000'));
```

### Step 3 — Configure the MCP client

MCP clients pass the token as a Bearer header. In an MCP client configuration:

```json
{
  "mcpServers": {
    "my-server": {
      "url": "https://mcp.example.com/mcp",
      "headers": {
        "Authorization": "Bearer <JWT_TOKEN>"
      }
    }
  }
}
```

For clients that support dynamic token injection, you can fetch the token at startup:

```js
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';

async function createMcpClient(token) {
  const client = new Client({ name: 'my-client', version: '1.0.0' });

  const transport = new StreamableHTTPClientTransport(
    new URL('https://mcp.example.com/mcp'),
    {
      requestInit: {
        headers: { Authorization: `Bearer ${token}` },
      },
    }
  );

  await client.connect(transport);
  return client;
}

// Usage
const token = await login('user@example.com', 'password'); // from API-only section
const client = await createMcpClient(token);
const result = await client.callTool({ name: 'get-user-profile', arguments: {} });
```

### Step 4 — Per-user tool authorization (optional)

Since the JWT payload contains `sub` (user ID) and `email`, your MCP tools can enforce per-user access control:

```js
server.tool('get-orders', 'Retrieve orders for the authenticated user', {}, async (params, extra) => {
  const userId = extra.requestContext?.user.sub || extra.requestContext?.user.id;
  if (!userId) {
    return { content: [{ type: 'text', text: 'Not authenticated' }], isError: true };
  }
  const orders = await db.getOrdersByUser(userId);
  return {
    content: [{ type: 'text', text: JSON.stringify(orders) }],
  };
});
```

### MCP with stdio transport

If your MCP server uses **stdio** transport (local process) rather than HTTP, the token can be passed as an environment variable:

```json
{
  "mcpServers": {
    "my-server": {
      "command": "node",
      "args": ["./mcp-server.js"],
      "env": {
        "AUTH_TOKEN": "<JWT_TOKEN>"
      }
    }
  }
}
```

Your stdio-based MCP server reads the token at startup:

```js
const token = process.env.AUTH_TOKEN;
// Verify once at startup
const resp = await fetch(`${LOGIN_SERVER_URL}/verify?token=${encodeURIComponent(token)}`);
const { valid, user } = await resp.json();
if (!valid) {
  console.error('Invalid auth token');
  process.exit(1);
}
// user context is now available for all tool calls
```

---

## Token Reference

All use cases share the same JWT structure:

| Field | Description |
|-------|-------------|
| `sub` | User ID (numeric) |
| `email` | User's email address |
| `iat` | Issued-at timestamp |
| `exp` | Expiration timestamp |

Example decoded payload:

```json
{
  "sub": 42,
  "email": "alice@example.com",
  "iat": 1700000000,
  "exp": 1700604800
}
```

## Security Considerations

- **Always use HTTPS** in production for all communication with the login server.
- **Local verification** (shared `JWT_SECRET`) is faster but requires distributing the secret to every service. Use this for trusted internal services.
- **Remote verification** (`/verify` endpoint) avoids sharing the secret but adds a network round-trip per request. Good for third-party or less-trusted services.
- **Token storage:** Prefer httpOnly cookies for browsers, secure platform storage for mobile, and environment variables or encrypted config for server-to-server.
- **Token expiry:** The default 7-day expiry suits most web apps. Shorten it for higher-security contexts. There is no refresh token mechanism — clients re-authenticate when the token expires.
