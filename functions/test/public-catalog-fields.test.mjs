import test from 'node:test';
import assert from 'node:assert/strict';
import { projectPublicCatalogDocument } from '../src/public-catalog-fields.js';

test('public branch/category/FAQ/translation projections preserve client fields and exclude internal fields', () => {
  const sensitive = { baseSalary: 90000, monthlyTargets: { talkha: 1 }, privatePhone: 'secret', internal: 'secret', accessToken: 'secret' };
  const cases = [
    ['branches', { nameAr: 'فرع', phone: '010', openingTime: '11:00', ...sensitive }, ['nameAr','phone','openingTime']],
    ['categories', { nameAr: 'تصنيف', icon: 'scissors', active: true, ...sensitive }, ['nameAr','icon','active']],
    ['faqs', { questionAr: 'سؤال', answerAr: 'إجابة', keywords: ['حجز'], branchIds: ['talkha'], active: true, ...sensitive }, ['questionAr','answerAr','keywords','branchIds','active']],
    ['translations', { key: 'book', ar: 'احجز', en: 'Book', ...sensitive }, ['key','ar','en']],
  ];
  for (const [collection, data, expected] of cases) {
    const result = projectPublicCatalogDocument(collection, { id: 'synthetic', data: () => data });
    assert.deepEqual(Object.keys(result).sort(), ['id', ...expected].sort());
    assert.equal(JSON.stringify(result).includes('secret'), false);
  }
});

test('unknown public catalog collection fails closed', () => {
  assert.equal(projectPublicCatalogDocument('users', { id: 'synthetic', data: () => ({ name: 'private' }) }), null);
});
