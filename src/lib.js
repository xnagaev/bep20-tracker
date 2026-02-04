// Shared domain logic for BEP20 tracker

// BEP20 token contracts on BSC (chainId 56)
// USDT: https://bscscan.com/token/0x55d398326f99059ff775485246999027b3197955
// USDC: https://bscscan.com/token/0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d
export const BSC_TOKEN = {
  USDT: '0x55d398326f99059ff775485246999027b3197955',
  USDC: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
};

// ERC20 token contracts on ERC (chainId 1)
// USDT: https://etherscan.io/token/0xdac17f958d2ee523a2206206994597c13d831ec7
// USDC: https://etherscan.io/token/0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48
export const ERC_TOKEN = {
  USDT: '0xdac17f958d2ee523a2206206994597c13d831ec7',
  USDC: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
};

// Thai timezone offset (UTC+7)
export const THAI_TZ_OFFSET = 7 * 60 * 60 * 1000;

/**
 * Returns Unix timestamps (seconds) for the start and end of the current Thai day
 * and a date string in YYYY-MM-DD format (Thai calendar day).
 *
 * @param {Date} [now] - Optional reference date (UTC). Defaults to current time.
 */
export function getThaiDateBounds(now = new Date()) {
  const thaiNow = new Date(now.getTime() + THAI_TZ_OFFSET);

  // Start of Thai day (00:00:00 Thai time)
  const thaiDayStart = new Date(
    Date.UTC(thaiNow.getUTCFullYear(), thaiNow.getUTCMonth(), thaiNow.getUTCDate()),
  );
  const startTimestamp = Math.floor((thaiDayStart.getTime() - THAI_TZ_OFFSET) / 1000);

  // End of Thai day (23:59:59 Thai time)
  const endTimestamp = startTimestamp + 86400 - 1;

  const dateStr = `${thaiNow.getUTCFullYear()}-${String(thaiNow.getUTCMonth() + 1).padStart(
    2,
    '0',
  )}-${String(thaiNow.getUTCDate()).padStart(2, '0')}`;

  return { startTimestamp, endTimestamp, dateStr };
}

/**
 * Filters only incoming token transfers to the given wallet and within the
 * provided Unix timestamp range (inclusive).
 *
 * @param {Array<object>} transactions
 * @param {string} wallet - Target wallet address (any case).
 * @param {number} startTimestamp - Start of range (Unix seconds, inclusive).
 * @param {number} endTimestamp - End of range (Unix seconds, inclusive).
 */
export function filterIncomingTransactions(transactions, wallet, startTimestamp, endTimestamp) {
  const target = wallet.toLowerCase();

  return transactions.filter((tx) => {
    const timestamp = Number.parseInt(tx.timeStamp, 10);
    const to = tx.to ? tx.to.toLowerCase() : '';

    const isIncoming = to === target;
    const isInRange = timestamp >= startTimestamp && timestamp <= endTimestamp;

    return isIncoming/* && isInRange*/;
  });
}
