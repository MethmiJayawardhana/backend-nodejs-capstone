require('dotenv').config();
const MongoClient = require('mongodb').MongoClient;
const fs = require('fs');

const url = process.env.MONGO_URI || process.env.MONGO_URL;
let filename = `${__dirname}/secondChanceItems.json`;
const dbName = process.env.MONGO_DB || 'secondChance';
const collectionName = process.env.MONGO_COLLECTION || 'secondChanceItems';

// notice you have to load the array of items into the data object
const data = JSON.parse(fs.readFileSync(filename, 'utf8')).docs;

// connect to database and insert data into the collection
async function loadData() {
    let client;

    try {
        if (!url) {
            throw new Error('MONGO_URI or MONGO_URL must be configured');
        }

        client = new MongoClient(url);
        // Connect to the MongoDB client
        await client.connect();
        console.log("Connected successfully to server");

        // database will be created if it does not exist
        const db = client.db(dbName);

        // collection will be created if it does not exist
        const collection = db.collection(collectionName);
        let cursor = await collection.find({});
        let documents = await cursor.toArray();

        if(documents.length == 0) {
            // Insert data into the collection
            const insertResult = await collection.insertMany(data);
            console.log('Inserted documents:', insertResult.insertedCount);
        } else {
            console.log("Items already exists in DB")
        }
    } catch (err) {
        console.error(err);
    } finally {
        // Close the connection
        if (client) {
            await client.close();
        }
    }
}

loadData();

module.exports = {
    loadData,
  };
