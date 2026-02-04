import 'dotenv/config';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERC_TOKEN, THAI_TZ_OFFSET, getThaiDateBounds, filterIncomingTransactions } from './lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const TOKEN = ERC_TOKEN;

function getConfig() {
  const apiKey = process.env.ETHERSCAN_API_KEY;
  if (!apiKey) {
    throw new Error('ETHERSCAN_API_KEY is required');
  }

  const walletsRaw = process.env.WALLETS;
  if (!walletsRaw) {
    throw new Error('WALLETS is required (comma-separated addresses)');
  }

  const wallets = walletsRaw
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);

  if (wallets.length === 0) {
    throw new Error('At least one wallet address is required');
  }

  const outputDir = process.env.OUTPUT_DIR || path.join(__dirname, '..', 'output');
  // 56 = BSC, see https://docs.etherscan.io/api-reference/endpoint/txlist for supported chains
  const chainId = process.env.CHAIN_ID || '1';

  return { apiKey, wallets, outputDir, chainId };
}

/**
 * Fetches BEP20 token transfers for a single wallet and token contract using
 * Etherscan v2 API.
 * Base query follows txlist docs: module=account, chainid, apikey, etc.,
 * but uses action=tokentx for token transfers.
 */
async function fetchTokenTransfers(apiKey, chainId, wallet, tokenContract) {
  const url = new URL('https://api.etherscan.io/v2/api');
  url.searchParams.set('apikey', apiKey);
  url.searchParams.set('chainid', String(chainId));
  url.searchParams.set('module', 'account');
  url.searchParams.set('action', 'tokentx');
  url.searchParams.set('contractaddress', tokenContract);
  url.searchParams.set('address', wallet);
  url.searchParams.set('sort', 'desc');

  const response = await fetch(url, { method: 'GET' });
  if (!response.ok) {
    throw new Error(`Etherscan request failed with status ${response.status}`);
  }

  const data = await response.json();
  if (data.status !== '1') {
    if (data.message === 'No transactions found') {
      return [];
    }
    if (data.result === 'Max rate limit reached') {
      throw new Error('Etherscan API rate limit reached. Wait and retry.');
    }
    throw new Error(`Etherscan error: ${data.message || data.result || 'unknown error'}`);
  }

  return Array.isArray(data.result) ? data.result : [];
}

function formatTransaction(tx, tokenSymbol) {
  const timestamp = Number.parseInt(tx.timeStamp, 10);
  const date = new Date(timestamp * 1000);
  const decimals = Number.parseInt(tx.tokenDecimal, 10);
  const value = Number.parseFloat(tx.value) / Math.pow(10, decimals);

  return {
    hash: tx.hash,
    from: tx.from,
    to: tx.to,
    token: tokenSymbol,
    value: value.toFixed(6),
    timestamp: date.toISOString(),
    blockNumber: tx.blockNumber,
  };
}

function generateCSV(transactions) {
  const headers = ['hash', 'from', 'to', 'token', 'value', 'timestamp', 'blockNumber'];
  const rows = transactions.map((tx) => headers.map((h) => tx[h]).join(','));

  return [headers.join(','), ...rows].join('\n');
}

function calculateTotals(transactions) {
  const totals = { USDT: 0, USDC: 0 };

  for (const tx of transactions) {
    totals[tx.token] = (totals[tx.token] || 0) + Number.parseFloat(tx.value);
  }

  return totals;
}

async function main() {
  console.log('BEP20 Tracker started');
  console.log(`Thai time now: ${new Date(Date.now() + THAI_TZ_OFFSET).toISOString()}`);

  const { apiKey, wallets, outputDir, chainId } = getConfig();
  const { startTimestamp, endTimestamp, dateStr } = getThaiDateBounds();

  console.log(`Tracking ${wallets.length} wallet(s) for ${dateStr} (Thai day, UTC+7)`);
  console.log(
    `Time range (UTC): ${new Date(startTimestamp * 1000).toISOString()} - ${new Date(
      endTimestamp * 1000,
    ).toISOString()}`,
  );
  console.log(`chainId: ${chainId}`);

  const allTransactions = [];

  for (const wallet of wallets) {
    console.log(`\nProcessing wallet: ${wallet}`);

    for (const [tokenSymbol, tokenContract] of Object.entries(TOKEN)) {
      console.log(`  Fetching ${tokenSymbol} transfers...`);

      try {
        const transfers = await fetchTokenTransfers(apiKey, chainId, wallet, tokenContract);
        const incoming = filterIncomingTransactions(
          transfers,
          wallet,
          startTimestamp,
          endTimestamp,
        );

        console.log(
          `  Found ${incoming.length} incoming ${tokenSymbol} transaction(s) for Thai day ${dateStr}`,
        );

        for (const tx of incoming) {
          allTransactions.push(formatTransaction(tx, tokenSymbol));
        }

        // Respect API rate limit (similar to BscScan free tier: 5 requests/sec)
        await new Promise((r) => setTimeout(r, 250));
      } catch (error) {
        console.error(`  Error fetching ${tokenSymbol} for wallet ${wallet}: ${error.message}`);
      }
    }
  }

  // Sort by timestamp
  allTransactions.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  // Calculate totals
  const totals = calculateTotals(allTransactions);

  console.log('\n--- Summary ---');
  console.log(`Total transactions: ${allTransactions.length}`);
  console.log(`USDT received: ${totals.USDT.toFixed(2)}`);
  console.log(`USDC received: ${totals.USDC.toFixed(2)}`);
  console.log(`Total (combined): ${(totals.USDT + totals.USDC).toFixed(2)}`);

  // Save to CSV
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const csvFilename = `transactions_${dateStr}.csv`;
  const csvPath = path.join(outputDir, csvFilename);
  const csvContent = generateCSV(allTransactions);

  fs.writeFileSync(csvPath, csvContent, 'utf-8');
  console.log(`\nSaved transactions CSV to: ${csvPath}`);

  // Save summary
  const summaryFilename = `summary_${dateStr}.json`;
  const summaryPath = path.join(outputDir, summaryFilename);
  const summary = {
    date: dateStr,
    timezone: 'Asia/Bangkok (UTC+7)',
    wallets,
    transactionCount: allTransactions.length,
    totals,
    combinedTotal: totals.USDT + totals.USDC,
    generatedAt: new Date().toISOString(),
    chainId,
  };

  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf-8');
  console.log(`Summary saved to: ${summaryPath}`);
}

try {
  await main()
}
catch (error) {
  console.error('Fatal error:', error.message);
  process.exit(1);
}
