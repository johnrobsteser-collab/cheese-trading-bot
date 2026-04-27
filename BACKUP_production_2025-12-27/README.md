# Production Multi-Token Trading Bot

## Quick Start

```bash
cd production
npm install
npm start
```

## Files

| File | Description |
|------|-------------|
| `bot.js` | Main trading bot |
| `config.js` | All settings (edit this!) |
| `dashboard.html` | Live monitoring dashboard |
| `package.json` | Dependencies |
| `trades.log` | Trade history (auto-created) |

## Configuration

Edit `config.js` to customize:

```javascript
TRADE_SIZE_USD: 50,           // Amount per trade
TAKE_PROFIT_PERCENT: 0.5,     // Take profit at +0.5%
STOP_LOSS_PERCENT: -1.0,      // Stop loss at -1%
```

## Tokens (12 Verified)

1. BNB (native)
2. ETH
3. BTC
4. CAKE
5. XRP
6. DOGE
7. DOT
8. LINK
9. LTC
10. MATIC
11. UNI
12. FIL

## Security

**NEVER share your private key!**

For better security, use environment variable:
```bash
set WALLET_KEY=your_private_key
npm start
```

## Gas Costs

- Current: ~$0.01-0.02 per swap
- Bot only trades if profit > gas

## Bug Fixes Applied

- #49: Router needs 18 decimals
- #50: BSC USDT uses 18 decimals
- Slippage protection: 2%
- Execution lock prevents overlaps
