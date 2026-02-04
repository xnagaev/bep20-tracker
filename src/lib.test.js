import test from 'node:test';
import assert from 'node:assert/strict';

import { THAI_TZ_OFFSET, getThaiDateBounds, filterIncomingTransactions } from './lib.js';

test('getThaiDateBounds returns correct bounds for a fixed UTC time', () => {
  // 2024-01-01T12:00:00Z
  const now = new Date(Date.UTC(2024, 0, 1, 12, 0, 0));

  const { startTimestamp, endTimestamp, dateStr } = getThaiDateBounds(now);

  const thaiNow = new Date(now.getTime() + THAI_TZ_OFFSET);
  const expectedThaiDayStart = new Date(
    Date.UTC(thaiNow.getUTCFullYear(), thaiNow.getUTCMonth(), thaiNow.getUTCDate()),
  );
  const expectedStart = Math.floor((expectedThaiDayStart.getTime() - THAI_TZ_OFFSET) / 1000);
  const expectedEnd = expectedStart + 86400 - 1;
  const expectedDateStr = `${thaiNow.getUTCFullYear()}-${String(
    thaiNow.getUTCMonth() + 1,
  ).padStart(2, '0')}-${String(thaiNow.getUTCDate()).padStart(2, '0')}`;

  assert.equal(startTimestamp, expectedStart);
  assert.equal(endTimestamp, expectedEnd);
  assert.equal(dateStr, expectedDateStr);
});

test('filterIncomingTransactions keeps only incoming transactions in time range', () => {
  const wallet = '0xWallet';
  const start = 1000;
  const end = 2000;

  const txs = [
    // Incoming and in range -> keep
    {
      timeStamp: String(1500),
      to: wallet,
    },
    // Outgoing but in range -> drop
    {
      timeStamp: String(1500),
      to: '0xOther',
    },
    // Incoming but before range -> drop
    {
      timeStamp: String(999),
      to: wallet,
    },
    // Incoming but after range -> drop
    {
      timeStamp: String(2001),
      to: wallet,
    },
    // Incoming, mixed case address, in range -> keep
    {
      timeStamp: String(1500),
      to: '0xWaLlEt',
    },
  ];

  const result = filterIncomingTransactions(txs, wallet, start, end);

  assert.equal(result.length, 2);
  assert.ok(result.every((tx) => tx.to.toLowerCase() === wallet.toLowerCase()));
  assert.ok(
    result.every(
      (tx) =>
        Number.parseInt(tx.timeStamp, 10) >= start &&
        Number.parseInt(tx.timeStamp, 10) <= end,
    ),
  );
});

