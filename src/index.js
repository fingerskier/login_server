const express = require('express');
const cookieParser = require('cookie-parser');
const config = require('./config');
const db = require('./db');
const authRoutes = require('./routes/auth');
const errorHandler = require('./middleware/errorHandler');

const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());

app.use(authRoutes);

app.use(errorHandler);

async function start() {
  await db.init();
  console.log(`Database initialized (${config.dbDriver})`);

  app.listen(config.port, () => {
    console.log(`Login server listening on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
