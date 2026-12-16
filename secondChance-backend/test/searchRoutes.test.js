const assert = require('assert');
const express = require('express');
const request = require('supertest');

let lastQuery;

const dbPath = require.resolve('../models/db');
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: async () => ({
        collection: () => ({
            find: (query) => {
                lastQuery = query;
                return {
                    toArray: async () => [{id: 396}]
                };
            }
        })
    })
};

const router = require('../routes/searchRoutes');
const app = express();
app.use(router);

describe('search route', () => {
    beforeEach(() => {
        process.env.MONGO_COLLECTION = 'secondChanceItems';
        lastQuery = undefined;
    });

    it('applies all supplied filters and returns matching items', async () => {
        const response = await request(app)
            .get('/?name=Curtain&category=Office&condition=Good&age_years=5')
            .expect(200);

        assert.deepStrictEqual(lastQuery, {
            name: {$regex: 'Curtain', $options: 'i'},
            category: 'Office',
            condition: 'Good',
            age_years: {$lte: 5}
        });
        assert.deepStrictEqual(response.body, [{id: 396}]);
    });

    it('omits a blank name filter', async () => {
        await request(app).get('/?name=%20%20').expect(200);
        assert.deepStrictEqual(lastQuery, {});
    });
});
