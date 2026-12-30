// The owner's own lists for the garment form: categories, garments, brands
// and colors he can add, rename, order, hide and pick a default from.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import request from 'supertest';

process.env.RATE_LIMITS = 'off';
const { setup, helpers, resetData, db } = await import('./helpers.js');

let app;
let h;
before(async () => {
  let token;
  ({ app, token } = await setup());
  h = helpers(app, token);
});
beforeEach(() => resetData());
after(() => db().close());

const lists = async () => (await h.admin('get', '/api/admin/lists')).body.lists;
const labels = (arr) => arr.filter((o) => !o.archived).map((o) => o.label);

describe('owner lists', () => {
  test('start with the old fixed options and Polo Ralph Lauren as the default brand; the summary carries them', async () => {
    const l = await lists();
    assert.ok(labels(l.garment).includes('Camisa'));
    assert.ok(labels(l.color).includes('Negro'));
    assert.deepEqual(l.brand.filter((b) => b.isDefault).map((b) => b.label), ['Polo Ralph Lauren']);
    assert.deepEqual(labels(l.category), ['Deportiva', 'Elegante', 'Casual', 'Calzado', 'Accesorios']);
    const summary = (await h.admin('get', '/api/admin/summary')).body;
    assert.deepEqual(summary.lists.brand.map((b) => b.label), labels(l.brand));
  });

  test('a new category is saved for good, shows on the website and can be used right away', async () => {
    const res = await h.admin('post', '/api/admin/lists/category').send({ label: 'Niños y bebés' });
    assert.equal(res.status, 201);
    assert.equal(res.body.id, 'ninos-y-bebes');
    const pub = (await request(app).get('/api/config')).body.categories.map((c) => c.key);
    assert.ok(pub.includes('ninos-y-bebes'));
    const item = await h.createItem({ category: 'ninos-y-bebes' });
    assert.equal(item.status, 201);
    assert.equal(item.body.item.categoryLabel, 'Niños y bebés');
    assert.equal((await h.admin('post', '/api/admin/lists/category').send({ label: 'niños y bebés' })).status, 409);
  });

  test('renaming a category keeps its key (old links work); hiding it leaves the website but not its garments', async () => {
    const item = (await h.createItem({ category: 'elegante' })).body.item;
    await h.admin('patch', '/api/admin/lists/category/elegante').send({ label: 'Formal' });
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).body.item.categoryLabel, 'Formal');
    await h.admin('patch', '/api/admin/lists/category/elegante').send({ archived: true });
    const pub = (await request(app).get('/api/config')).body.categories.map((c) => c.key);
    assert.ok(!pub.includes('elegante'));
    assert.equal((await request(app).get(`/api/items/${item.ref}`)).status, 200);
    assert.ok(!(await h.admin('get', '/api/admin/summary')).body.lists.category.some((c) => c.id === 'elegante'));
    await h.admin('patch', '/api/admin/lists/category/elegante').send({ archived: false });
    assert.ok((await request(app).get('/api/config')).body.categories.some((c) => c.key === 'elegante'));
  });

  test('one default per list; a hidden option is never the default', async () => {
    let l = await lists();
    const nike = (await h.admin('post', '/api/admin/lists/brand').send({ label: 'Nike' })).body.id;
    l = (await h.admin('patch', `/api/admin/lists/brand/${nike}`).send({ isDefault: true })).body.lists;
    assert.deepEqual(l.brand.filter((b) => b.isDefault).map((b) => b.label), ['Nike']);
    l = (await h.admin('patch', `/api/admin/lists/brand/${nike}`).send({ archived: true })).body.lists;
    assert.equal(l.brand.filter((b) => b.isDefault).length, 0);
    await h.admin('patch', '/api/admin/lists/category/casual').send({ isDefault: true });
    l = await lists();
    assert.deepEqual(l.category.filter((c) => c.isDefault).map((c) => c.id), ['casual']);
  });

  test('renaming a brand fixes the garments that used the old words', async () => {
    const id = (await h.admin('post', '/api/admin/lists/brand').send({ label: 'Tomy Hilfiger' })).body.id;
    const item = (await h.createItem({ brand: 'Tomy Hilfiger' })).body.item;
    const res = await h.admin('patch', `/api/admin/lists/brand/${id}`).send({ label: 'Tommy Hilfiger' });
    assert.equal(res.status, 200);
    assert.equal((await h.admin('get', `/api/admin/items/${item.id}`)).body.item.brand, 'Tommy Hilfiger');
    const other = (await h.admin('post', '/api/admin/lists/brand').send({ label: 'Gap' })).body.id;
    assert.equal((await h.admin('patch', `/api/admin/lists/brand/${other}`).send({ label: 'tommy hilfiger' })).status, 409);
  });

  test('words typed in a new garment join the lists by themselves', async () => {
    await h.createItem({ garment: 'Overol', brand: 'Carhartt', color: 'Mostaza' });
    const l = await lists();
    assert.ok(labels(l.garment).includes('Overol'));
    assert.ok(labels(l.brand).includes('Carhartt'));
    assert.ok(labels(l.color).includes('Mostaza'));
  });

  test('moving an option up swaps it with the one above', async () => {
    const before_ = labels((await lists()).garment);
    const second = (await lists()).garment[1];
    const after_ = labels((await h.admin('patch', `/api/admin/lists/garment/${second.id}`).send({ move: 'up' })).body.lists.garment);
    assert.deepEqual(after_.slice(0, 2), [before_[1], before_[0]]);
  });

  test('bad input is refused', async () => {
    assert.equal((await h.admin('post', '/api/admin/lists/size').send({ label: 'XL' })).status, 404);
    assert.equal((await h.admin('post', '/api/admin/lists/brand').send({ label: '   ' })).status, 400);
    assert.equal((await h.admin('post', '/api/admin/lists/color').send({ label: 'x'.repeat(31) })).status, 400);
    assert.equal((await h.admin('patch', '/api/admin/lists/brand/abc').send({ isDefault: true })).status, 404);
    assert.equal((await h.admin('patch', '/api/admin/lists/brand/999999').send({ isDefault: true })).status, 404);
    assert.equal((await h.admin('patch', '/api/admin/lists/category/casual').send({ isDefault: 'yes' })).status, 400);
    assert.equal((await request(app).get('/api/admin/lists')).status, 401);
  });

  test('the last category cannot be hidden (runs last: it hides the others)', async () => {
    const active = (await lists()).category.filter((c) => !c.archived).map((c) => c.id);
    const last = active.pop();
    for (const key of active) assert.equal((await h.admin('patch', `/api/admin/lists/category/${key}`).send({ archived: true })).status, 200);
    assert.equal((await h.admin('patch', `/api/admin/lists/category/${last}`).send({ archived: true })).status, 409);
  });
});
