// db.js
require('dotenv').config();
const MongoClient = require('mongodb').MongoClient;

const url = process.env.MONGO_URL || process.env.MONGO_URI;
const dbName = process.env.MONGO_DB || 'secondChance';

let dbInstance = null;
let connectionPromise = null;

async function connectToDatabase() {
    if (dbInstance) {
        return dbInstance;
    }

    if (!url) {
        throw new Error('MONGO_URI or MONGO_URL must be configured');
    }

    if (!connectionPromise) {
        const client = new MongoClient(url);
        connectionPromise = (async () => {
            try {
                await client.connect();
                dbInstance = client.db(dbName);
                return dbInstance;
            } catch (error) {
                connectionPromise = null;
                try {
                    await client.close();
                } catch {
                    // Preserve the original connection error.
                }
                throw error;
            }
        })();
    }

    return connectionPromise;
}

module.exports = connectToDatabase;
