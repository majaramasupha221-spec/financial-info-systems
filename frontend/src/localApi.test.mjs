import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import { localApi } from './localApi.mjs';

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

async function createAdministrator() {
  const { data } = await localApi.post('/auth/setup', {
    name: 'Demo Administrator',
    email: 'admin@example.test',
    password: 'a',
  });
  return data.user;
}

test('first-run setup creates a local administrator and account administration stays local', async () => {
  await assert.rejects(localApi.get('/auth/me'), error => {
    assert.equal(error.response.status, 401);
    assert.equal(error.response.data.setupRequired, true);
    return true;
  });

  const administrator = await createAdministrator();
  const { data: created } = await localApi.post('/admin/users', {
    name: 'Finance User',
    email: 'finance@example.test',
    password: 'finance-pass',
    role: 'finance',
  });
  const financeId = created.user.id;

  const { data: accounts } = await localApi.get('/admin/users');
  assert.equal(accounts.length, 2);
  assert.equal(Object.hasOwn(accounts.find(account => account.id === financeId), 'passwordHash'), false);

  const { data: changed } = await localApi.patch(`/admin/users/${financeId}`, {
    role: 'operations',
    active: true,
  });
  assert.equal(changed.user.role, 'operations');

  await localApi.post(`/admin/users/${financeId}/reset-password`, { password: 'temporary' });
  await localApi.post('/auth/logout');
  const { data: loggedIn } = await localApi.post('/auth/login', {
    email: 'finance@example.test',
    password: 'temporary',
  });
  assert.equal(loggedIn.user.role, 'operations');
  assert.notEqual(administrator.id, financeId);
});

test('finance workflows persist balance sheets and reject invalid double-entry transactions', async () => {
  await createAdministrator();
  await localApi.post('/admin/users', {
    name: 'Finance User',
    email: 'finance@example.test',
    password: 'finance-pass',
    role: 'finance',
  });
  await localApi.post('/auth/logout');
  await localApi.post('/auth/login', {
    email: 'finance@example.test',
    password: 'finance-pass',
  });

  const year = new Date().getFullYear();
  const { data: before } = await localApi.get('/balancesheet', { params: { year } });
  const { data: result } = await localApi.post('/balancesheet/transactions', {
    year,
    description: 'Sample capital contribution',
    debitAccount: 'cash',
    creditAccount: 'retainedEarnings',
    amount: 125,
  });
  assert.equal(result.message, 'Transaction added and balance sheet updated.');

  const { data: after } = await localApi.get('/balancesheet', { params: { year } });
  assert.equal(after.balanceSheet.cash, before.balanceSheet.cash + 125);
  assert.equal(after.balanceSheet.retainedEarnings, before.balanceSheet.retainedEarnings + 125);

  await assert.rejects(
    localApi.post('/balancesheet/transactions', {
      year,
      description: 'Invalid transaction',
      debitAccount: 'cash',
      creditAccount: 'retainedEarnings',
      amount: 0,
    }),
    error => error.response.status === 400,
  );
  const { data: transactions } = await localApi.get('/balancesheet/transactions', { params: { year } });
  assert.equal(transactions.length, 1);

  const nextYear = year + 1;
  await localApi.post('/balancesheet', { year: nextYear });
  const { data: newSheet } = await localApi.get('/balancesheet', { params: { year: nextYear } });
  assert.equal(newSheet.balanceSheet.cash, 0);
});

test('customer payment simulations update local partner totals and the balance sheet', async () => {
  await createAdministrator();
  await localApi.post('/admin/users', {
    name: 'Operations User',
    email: 'operations@example.test',
    password: 'operations-pass',
    role: 'operations',
  });
  await localApi.post('/auth/signup', {
    name: 'Local Customer',
    email: 'customer@example.test',
    password: 'customer-pass',
  });
  const { data: channels } = await localApi.get('/channels');
  const channel = channels[0];
  const year = new Date().getFullYear();
  const { data: paymentResult } = await localApi.post('/customer-payments', {
    partnerChannelId: channel._id,
    amountLSL: 100,
  });
  assert.equal(paymentResult.payment.feeAmountLSL, 2);
  assert.equal(paymentResult.payment.status, 'simulated');

  const { data: customerPayments } = await localApi.get('/customer-payments/recent');
  assert.equal(customerPayments.length, 1);

  await localApi.post('/auth/logout');
  await localApi.post('/auth/login', {
    email: 'operations@example.test',
    password: 'operations-pass',
  });
  const { data: updatedChannels } = await localApi.get('/channels');
  const { data: balanceSheet } = await localApi.get('/balancesheet', { params: { year } });
  assert.equal(updatedChannels[0].transactionCount, channel.transactionCount + 1);
  assert.equal(updatedChannels[0].grossVolumeLSL, channel.grossVolumeLSL + 100);
  assert.equal(balanceSheet.balanceSheet.cash, 1250098);
  assert.equal(balanceSheet.balanceSheet.retainedEarnings, 1000098);
  assert.equal((await localApi.get('/customer-payments/recent')).data.length, 1);
});
