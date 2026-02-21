const config = require('../config');

let db;

function getDB() {
  if (!db) {
    if (config.dbDriver === 'mysql') {
      db = require('./mysql');
    } else {
      db = require('./postgres');
    }
  }
  return db;
}

module.exports = {
  init:            (...a) => getDB().init(...a),
  findUserByEmail: (...a) => getDB().findUserByEmail(...a),
  createUser:      (...a) => getDB().createUser(...a),
  findAppByKey:    (...a) => getDB().findAppByKey(...a),
  close:           (...a) => getDB().close(...a),
};
