const assert = require('assert');
const express = require('express');
const fs = require('fs');
const path = require('path');
const request = require('supertest');

let items;
let insertedId;
let uploadedPath;

const collection = {
    find: () => ({
        toArray: async () => items.map((item) => ({ ...item }))
    }),
    findOne: async ({ id }) => items.find((item) => item.id === id) || null,
    insertOne: async (item) => {
        const inserted = { ...item, _id: `mongo-${insertedId}` };
        items.push(inserted);
        insertedId += 1;
        return { insertedId: inserted._id };
    },
    findOneAndUpdate: async ({ id }, { $set }) => {
        const index = items.findIndex((item) => item.id === id);
        if (index === -1) return null;
        items[index] = { ...items[index], ...$set };
        return { ...items[index] };
    },
    deleteOne: async ({ id }) => {
        const index = items.findIndex((item) => item.id === id);
        if (index === -1) return { deletedCount: 0 };
        items.splice(index, 1);
        return { deletedCount: 1 };
    }
};

const dbPath = require.resolve('../models/db');
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: async () => ({
        collection: () => collection
    })
};

const router = require('../routes/secondChanceItemsRoutes');
const app = express();
app.use(express.json());
app.use(router);

describe('secondChanceItems routes', () => {
    beforeEach(() => {
        items = [
            { id: '5', name: 'Desk', category: 'Office' },
            { id: '10', name: 'Lamp', category: 'Home' }
        ];
        insertedId = 1;
        uploadedPath = undefined;
    });

    afterEach(() => {
        if (uploadedPath && fs.existsSync(uploadedPath)) {
            fs.unlinkSync(uploadedPath);
        }
    });

    it('returns all items', async () => {
        const response = await request(app).get('/').expect(200);
        assert.deepStrictEqual(response.body, items);
    });

    it('returns an item by id', async () => {
        const response = await request(app).get('/10').expect(200);
        assert.deepStrictEqual(response.body, items[1]);
    });

    it('returns 404 for a missing item', async () => {
        await request(app).get('/999').expect(404, 'secondChanceItem not found');
    });

    it('adds an item with the next numeric id', async () => {
        const response = await request(app)
            .post('/')
            .send({ name: 'Chair', category: 'Office' })
            .expect(201);

        assert.strictEqual(response.body.id, '11');
        assert.strictEqual(response.body.name, 'Chair');
        assert.strictEqual(typeof response.body.date_added, 'number');
        assert.strictEqual(response.body._id, 'mongo-1');
    });

    it('adds an item with an uploaded image', async () => {
        const filename = `lab-upload-${process.pid}-${Date.now()}.txt`;
        uploadedPath = path.join(__dirname, '..', 'public', 'images', filename);

        const response = await request(app)
            .post('/')
            .field('name', 'Chair')
            .attach('file', Buffer.from('test image'), filename)
            .expect(201);

        assert.strictEqual(response.body.image, `/images/${filename}`);
        assert.strictEqual(fs.existsSync(uploadedPath), true);
    });

    it('updates supported item attributes', async () => {
        const response = await request(app)
            .put('/10')
            .send({
                category: 'Office',
                condition: 'Good',
                age_days: 365,
                description: 'Updated'
            })
            .expect(200);

        assert.deepStrictEqual(response.body, { uploaded: 'success' });
        assert.strictEqual(items[1].category, 'Office');
        assert.strictEqual(items[1].condition, 'Good');
        assert.strictEqual(items[1].age_days, 365);
        assert.strictEqual(items[1].age_years, 1);
        assert.strictEqual(items[1].description, 'Updated');
        assert.ok(items[1].updatedAt instanceof Date);
    });

    it('deletes an item', async () => {
        const response = await request(app).delete('/5').expect(200);

        assert.deepStrictEqual(response.body, { deleted: 'success' });
        assert.strictEqual(items.some((item) => item.id === '5'), false);
    });
});
