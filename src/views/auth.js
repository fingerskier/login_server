// Minimal server-rendered HTML templates with app-branding support.

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout({ title, app, body }) {
  const appName     = escapeHtml(app?.name) || 'Login';
  const primaryColor = escapeHtml(app?.primary_color) || '#3366ff';
  const logoHtml    = app?.logo_url
    ? `<img src="${escapeHtml(app.logo_url)}" alt="${appName}" class="logo" />`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      margin: 0; padding: 0;
      display: flex; align-items: center; justify-content: center;
      min-height: 100vh;
      background: #f5f5f5;
      color: #333;
    }
    .card {
      background: #fff; border-radius: 8px; padding: 2rem;
      width: 100%; max-width: 400px;
      box-shadow: 0 2px 8px rgba(0,0,0,.1);
    }
    .logo { display: block; max-height: 48px; margin: 0 auto 1rem; }
    h1 { text-align: center; margin: 0 0 1.5rem; font-size: 1.4rem; }
    label { display: block; margin-bottom: .25rem; font-size: .9rem; }
    input[type="email"], input[type="password"], input[type="text"] {
      width: 100%; padding: .6rem; margin-bottom: 1rem;
      border: 1px solid #ccc; border-radius: 4px; font-size: 1rem;
    }
    button {
      width: 100%; padding: .7rem; border: none; border-radius: 4px;
      background: ${primaryColor}; color: #fff;
      font-size: 1rem; cursor: pointer;
    }
    button:hover { opacity: .9; }
    .error { color: #d32f2f; font-size: .9rem; margin-bottom: 1rem; }
    .alt { text-align: center; margin-top: 1rem; font-size: .9rem; }
    .alt a { color: ${primaryColor}; }
  </style>
</head>
<body>
  <div class="card">
    ${logoHtml}
    <h1>${appName}</h1>
    ${body}
  </div>
</body>
</html>`;
}

function hiddenAppField(query) {
  const appKey = query?.app;
  if (!appKey) return '';
  return `<input type="hidden" name="app" value="${escapeHtml(appKey)}" />`;
}

function queryString(query) {
  const appKey = query?.app;
  return appKey ? `?app=${encodeURIComponent(appKey)}` : '';
}

function renderLogin({ app, error, query }) {
  const body = `
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    <form method="POST" action="/login">
      ${hiddenAppField(query)}
      <label for="email">Email</label>
      <input id="email" name="email" type="email" required />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required />
      <button type="submit">Log in</button>
    </form>
    <p class="alt">Don't have an account? <a href="/register${queryString(query)}">Register</a></p>
  `;
  return layout({ title: 'Log in', app, body });
}

function renderRegister({ app, error, query }) {
  const body = `
    ${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}
    <form method="POST" action="/register">
      ${hiddenAppField(query)}
      <label for="display_name">Display name</label>
      <input id="display_name" name="display_name" type="text" />
      <label for="email">Email</label>
      <input id="email" name="email" type="email" required />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required />
      <button type="submit">Create account</button>
    </form>
    <p class="alt">Already have an account? <a href="/login${queryString(query)}">Log in</a></p>
  `;
  return layout({ title: 'Register', app, body });
}

module.exports = { renderLogin, renderRegister };
