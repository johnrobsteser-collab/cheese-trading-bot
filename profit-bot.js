/**
 * PROFIT-ONLY BOT - NO DRAMA, JUST MONEY
 * 
 * RULES:
 * 1. Price goes UP +0.5% → SELL (take profit)
 * 2. Price goes DOWN -5% → SELL (cut loss)
 * 3. Has USDT + no position → BUY
 * 4. Trade size: $50 minimum (gas ratio 2%)
 * 
 * NO AI. NO RSI. NO CONDITIONS. JUST PROFIT.
 */

const AdvancedTradingBot = require('./trading-engine/bot');
const { ethers } = require('ethers');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

// PROFIT SETTINGS
const TAKE_PROFIT_PERCENT = 0.5;  // Sell at 0.5%+ gain
const STOP_LOSS_PERCENT = -5.0;   // Cut losses at -5%
const MIN_TRADE_SIZE = 50;         // $50 minimum (2% gas impact)

const TRADING_COINS = [
    { symbol: 'BTC', network: 'bsc' },
    { symbol: 'ETH', network: 'bsc' },
    { symbol: 'BNB', network: 'bsc' },
];

const bot = new AdvancedTradingBot({
    maxSlippage: 1.5,
    minProfitPercent: 0.5,
    enableAI: false  // NO AI - just trade
});

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)'
];

console.log('💰 PROFIT-ONLY BOT');
console.log('Sell at: +0.5% profit');
console.log('Cut at: -5% loss');
console.log('Trade size: $50\n');

async function runCycle() {
    try {
        console.log(`\n⚡ CYCLE ${new Date().toLocaleTimeString()}`);

        for (const coin of TRADING_COINS) {
            try {
                const position = bot.positions.find(p => p.symbol === coin.symbol && p.status === 'open');
                const priceData = await bot.getMarketPrice(coin.symbol);

                if (!priceData) continue;

                const currentPrice = priceData.price;
                console.log(`\n${coin.symbol}: $${currentPrice.toFixed(2)}`);

                // SELL LOGIC - Simple price change
                if (position) {
                    const priceChange = ((currentPrice - position.entryPrice) / position.entryPrice) * 100;
                    console.log(`  Position: ${priceChange.toFixed(2)}% change`);

                    // Take profit OR stop loss
                    if (priceChange >= TAKE_PROFIT_PERCENT) {
                        console.log(`  ✅ TAKING PROFIT: ${priceChange.toFixed(2)}%`);

                        const tokens = position.amountUSD / position.entryPrice;
                        // Gas paid in BNB, sell all tokens
                        const sellAmount = tokens;

                        if (sellAmount > 0.001) {
                            await bot.executeSell(coin.network, coin.symbol, sellAmount);
                            console.log(`  💰 SOLD ${coin.symbol}`);
                        }
                    }
                    else if (priceChange <= STOP_LOSS_PERCENT) {
                        console.log(`  🛑 STOP LOSS: ${priceChange.toFixed(2)}%`);

                        const tokens = position.amountUSD / position.entryPrice;
                        // Gas paid in BNB, sell all tokens
                        const sellAmount = tokens;

                        if (sellAmount > 0.001) {
                            await bot.executeSell(coin.network, coin.symbol, sellAmount);
                            console.log(`  🔴 CUT LOSS ${coin.symbol}`);
                        }
                    }
                }

                // BUY LOGIC - If no position and has USDT
                if (!position) {
                    const signer = bot.signers[coin.network];
                    const config = bot.config.networks[coin.network];
                    const usdtContract = new ethers.Contract(config.usdt, ERC20_ABI, signer);
                    const usdtBalance = await usdtContract.balanceOf(signer.address);
                    const usdtDecimals = await usdtContract.decimals();
                    const usdtAvailable = parseFloat(ethers.formatUnits(usdtBalance, 6));  // USDT = 6 decimals

                    console.log(`  USDT: $${usdtAvailable.toFixed(2)}`);

                    if (usdtAvailable >= MIN_TRADE_SIZE + 5) {
                        const buyAmount = MIN_TRADE_SIZE;
                        console.log(`  🎯 BUYING $${buyAmount}`);

                        const result = await bot.executeBuy(coin.network, coin.symbol, buyAmount);
                        if (result.success) {
                            console.log(`  ✅ BOUGHT ${coin.symbol}`);
                        } else {
                            console.log(`  ❌ BUY FAILED: ${result.error}`);
                        }
                    }
                }

            } catch (err) {
                console.error(`${coin.symbol} error:`, err.message);
            }
        }

        const openPos = bot.positions.filter(p => p.status === 'open').length;
        console.log(`\nPositions: ${openPos}`);

    } catch (error) {
        console.error('Cycle error:', error.message);
    }
}

(async () => {
    try {
        await bot.connectWalletDirect(WALLET_KEY);
        console.log('\n✅ CONNECTED\n');

        // Run immediately
        await runCycle();

        // Then every 60 seconds
        setInterval(runCycle, 60000);

        console.log('\n🚀 RUNNING\n');

    } catch (error) {
        console.error('FATAL:', error.message);
        process.exit(1);
    }
})();
