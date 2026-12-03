'use strict';
const mongoose = require('mongoose');
const { env } = require('./env');

mongoose.set('strictQuery', true);

/** Connect to MongoDB. Throws if it can't connect (server.js retries). */
async function connectDB() {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log('[db] Connected to MongoDB');
}

/** true when the database connection is up */
function isDbReady() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDbReady };
