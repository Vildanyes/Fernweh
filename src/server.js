'use strict';
const { erstelleApp } = require('./app');

const port = Number(process.env.PORT) || 3000;
const app = erstelleApp();
app.listen(port, () => {
  console.log(`Fernweh läuft auf http://localhost:${port}`);
});
