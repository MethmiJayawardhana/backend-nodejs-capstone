const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const router = express.Router();
const connectToDatabase = require('../models/db');
const logger = require('../logger');

// Define the upload directory path
const directoryPath = path.join(__dirname, '..', 'public', 'images');

// Set up storage for uploaded files
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    fs.mkdir(directoryPath, { recursive: true }, (error) => {
      cb(error, directoryPath);
    });
  },
  filename: function (req, file, cb) {
    const originalName = file.originalname;
    const parsedName = path.parse(originalName);
    let filename = originalName;
    let suffix = 1;

    while (fs.existsSync(path.join(directoryPath, filename))) {
      filename = `${parsedName.name}-${suffix}${parsedName.ext}`;
      suffix += 1;
    }

    cb(null, filename);
  },
});

const upload = multer({ storage: storage });


// Get all secondChanceItems
router.get('/', async (req, res, next) => {
    logger.info('/ called');
    try {
        const db = await connectToDatabase();
        const collection = db.collection("secondChanceItems");
        const secondChanceItems = await collection.find({}).toArray();
        res.json(secondChanceItems);
    } catch (e) {
        logger.error('oops something went wrong', e);
        next(e);
    }
});

// Add a new item
router.post('/', upload.single('file'), async(req, res,next) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("secondChanceItems");
        const existingItems = await collection.find({}, { projection: { id: 1 } }).toArray();
        const highestExistingId = existingItems.reduce((highestId, item) => {
            const id = Number(item.id);
            return Number.isSafeInteger(id) && id > highestId ? id : highestId;
        }, 0);
        const nextId = highestExistingId + 1;

        if (req.file) {
            req.body.image = `/images/${req.file.filename}`;
        }

        const secondChanceItem = {
            ...(req.body || {}),
            id: String(nextId),
            date_added: Math.floor(Date.now() / 1000)
        };
        const result = await collection.insertOne(secondChanceItem);
        res.status(201).json({ ...secondChanceItem, _id: result.insertedId });
    } catch (e) {
        next(e);
    }
});

// Get a single secondChanceItem by ID
router.get('/:id', async (req, res, next) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("secondChanceItems");
        const id = req.params.id;
        const secondChanceItem = await collection.findOne({ id: id });

        if (!secondChanceItem) {
            return res.status(404).send('secondChanceItem not found');
        }

        res.json(secondChanceItem);
    } catch (e) {
        next(e);
    }
});

// Update and existing item
router.put('/:id', async(req, res,next) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("secondChanceItems");
        const id = req.params.id;
        const secondChanceItem = await collection.findOne({ id });

        if (!secondChanceItem) {
            return res.status(404).json({ error: "secondChanceItem not found" });
        }

        const { category, condition, age_days, description } = req.body;
        const update = {
            category,
            condition,
            age_days,
            age_years: Number((age_days / 365).toFixed(1)),
            description,
            updatedAt: new Date()
        };
        const updatedItem = await collection.findOneAndUpdate(
            { id },
            { $set: update },
            { returnDocument: "after", includeResultMetadata: false }
        );

        if (!updatedItem) {
            return res.status(404).json({ error: "secondChanceItem not found" });
        }

        res.json({ uploaded: "success" });
    } catch (e) {
        next(e);
    }
});

// Delete an existing item
router.delete('/:id', async(req, res,next) => {
    try {
        const db = await connectToDatabase();
        const collection = db.collection("secondChanceItems");
        const id = req.params.id;
        const secondChanceItem = await collection.findOne({ id });

        if (!secondChanceItem) {
            return res.status(404).json({ error: "secondChanceItem not found" });
        }

        const result = await collection.deleteOne({ id });
        if (result.deletedCount !== 1) {
            return res.status(404).json({ error: "secondChanceItem not found" });
        }

        res.json({ deleted: "success" });
    } catch (e) {
        next(e);
    }
});

module.exports = router;
