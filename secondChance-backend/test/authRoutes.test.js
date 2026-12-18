const assert = require('assert');
const express = require('express');
const bcryptjs = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');

let existingUser;
let insertedUser;
let databaseError;
let update;

const dbPath = require.resolve('../models/db');
require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: async () => {
        if (databaseError) {
            throw databaseError;
        }

        return {
            collection: () => ({
                findOne: async ({ email }) => (
                    existingUser && existingUser.email === email ? existingUser : null
                ),
                insertOne: async (user) => {
                    insertedUser = user;
                    return { insertedId: 'mongo-user-1' };
                },
                findOneAndUpdate: async ({ email }, updateOperation) => {
                    if (!existingUser || existingUser.email !== email) {
                        return null;
                    }

                    update = updateOperation;
                    existingUser = {
                        ...existingUser,
                        ...updateOperation.$set
                    };
                    return existingUser;
                }
            })
        };
    }
};

process.env.JWT_SECRET = 'test-jwt-secret';
const router = require('../routes/authRoutes');
const app = express();
app.use(express.json());
app.use('/api/auth', router);

describe('auth routes', () => {
    beforeEach(() => {
        existingUser = null;
        insertedUser = null;
        databaseError = null;
        update = null;
    });

    it('registers a user and returns an authentication token', async () => {
        const response = await request(app)
            .post('/api/auth/register')
            .send({
                firstName: 'Lachlan',
                lastName: 'Baker',
                email: 'lachie@gmail.com',
                password: 'lac123'
            })
            .expect(200);

        assert.strictEqual(response.body.email, 'lachie@gmail.com');
        assert.strictEqual(typeof response.body.authtoken, 'string');
        assert.strictEqual(insertedUser.email, 'lachie@gmail.com');
        assert.strictEqual(insertedUser.firstName, 'Lachlan');
        assert.strictEqual(insertedUser.lastName, 'Baker');
        assert.notStrictEqual(insertedUser.password, 'lac123');
        assert.ok(insertedUser.createdAt instanceof Date);

        const payload = jwt.verify(response.body.authtoken, process.env.JWT_SECRET);
        assert.strictEqual(payload.user.id, 'mongo-user-1');
    });

    it('rejects a duplicate email', async () => {
        existingUser = { email: 'lachie@gmail.com' };

        const response = await request(app)
            .post('/api/auth/register')
            .send({
                firstName: 'Lachlan',
                lastName: 'Baker',
                email: 'lachie@gmail.com',
                password: 'lac123'
            })
            .expect(400);

        assert.deepStrictEqual(response.body, { error: 'Email id already exists' });
        assert.strictEqual(insertedUser, null);
    });

    it('returns 500 when registration fails', async () => {
        databaseError = new Error('Database unavailable');

        await request(app)
            .post('/api/auth/register')
            .send({
                firstName: 'Lachlan',
                lastName: 'Baker',
                email: 'lachie@gmail.com',
                password: 'lac123'
            })
            .expect(500, 'Internal server error');
    });

    it('logs in a user and returns their details and token', async () => {
        existingUser = {
            _id: 'mongo-user-1',
            email: 'lachie@gmail.com',
            firstName: 'Lachlan',
            password: await bcryptjs.hash('lac123', 10)
        };

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'lachie@gmail.com',
                password: 'lac123'
            })
            .expect(200);

        assert.strictEqual(response.body.userName, 'Lachlan');
        assert.strictEqual(response.body.userEmail, 'lachie@gmail.com');
        assert.strictEqual(typeof response.body.authtoken, 'string');

        const payload = jwt.verify(response.body.authtoken, process.env.JWT_SECRET);
        assert.strictEqual(payload.user.id, 'mongo-user-1');
    });

    it('rejects an incorrect password', async () => {
        existingUser = {
            _id: 'mongo-user-1',
            email: 'lachie@gmail.com',
            firstName: 'Lachlan',
            password: await bcryptjs.hash('lac123', 10)
        };

        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'lachie@gmail.com',
                password: 'wrong-password'
            })
            .expect(404);

        assert.deepStrictEqual(response.body, { error: 'Wrong password' });
    });

    it('returns 404 when the user does not exist', async () => {
        const response = await request(app)
            .post('/api/auth/login')
            .send({
                email: 'missing@gmail.com',
                password: 'lac123'
            })
            .expect(404);

        assert.deepStrictEqual(response.body, { error: 'User not found' });
    });

    it('returns 500 when login fails', async () => {
        databaseError = new Error('Database unavailable');

        await request(app)
            .post('/api/auth/login')
            .send({
                email: 'lachie@gmail.com',
                password: 'lac123'
            })
            .expect(500, 'Internal server error');
    });

    it('updates a user and returns an authentication token', async () => {
        existingUser = {
            _id: 'mongo-user-1',
            email: 'lachie@gmail.com',
            firstName: 'Lachlan'
        };

        const response = await request(app)
            .put('/api/auth/update')
            .set('Email', 'lachie@gmail.com')
            .send({ name: 'Laura' })
            .expect(200);

        assert.strictEqual(typeof response.body.authtoken, 'string');
        assert.strictEqual(existingUser.firstName, 'Laura');
        assert.ok(existingUser.updatedAt instanceof Date);
        assert.strictEqual(update.$set.firstName, 'Laura');
        assert.ok(update.$set.updatedAt instanceof Date);

        const payload = jwt.verify(response.body.authtoken, process.env.JWT_SECRET);
        assert.strictEqual(payload.user.id, 'mongo-user-1');
    });

    it('rejects an update without an email header', async () => {
        const response = await request(app)
            .put('/api/auth/update')
            .send({ name: 'Laura' })
            .expect(400);

        assert.deepStrictEqual(response.body, {
            error: 'Email not found in the request headers'
        });
    });

    it('rejects an update with an invalid name', async () => {
        const response = await request(app)
            .put('/api/auth/update')
            .set('Email', 'lachie@gmail.com')
            .send({ name: '' })
            .expect(400);

        assert.strictEqual(Array.isArray(response.body.errors), true);
    });

    it('returns 404 when the update user does not exist', async () => {
        const response = await request(app)
            .put('/api/auth/update')
            .set('Email', 'missing@gmail.com')
            .send({ name: 'Laura' })
            .expect(404);

        assert.deepStrictEqual(response.body, { error: 'User not found' });
    });

    it('returns 500 when update fails', async () => {
        databaseError = new Error('Database unavailable');

        await request(app)
            .put('/api/auth/update')
            .set('Email', 'lachie@gmail.com')
            .send({ name: 'Laura' })
            .expect(500, 'Internal server error');
    });
});
