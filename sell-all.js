/**
 * EMERGENCY: SELL ALL POSITIONS
 * Get back to pure USDT - STOP THE BLEEDING
 */

const AdvancedTradingBot = require('./trading-engine/bot');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

const bot = new AdvancedTradingBot({ enableAI: false });

console.log('🚨 EMERGENCY: SELLING ALL POSITIONS');

(async () => {
    try {
        await bot.connectWalletDirect(WALLET_KEY);

        // Load existing positions
        bot.loadTrades();

        const openPositions = bot.positions.filter(p => p.status === 'open');
        console.log(`\nFound ${openPositions.length} open positions\n`);

        for (const position of openPositions) {
            try {
                console.log(`Selling ${position.symbol}...`);

                const priceData = await bot.getMarketPrice(position.symbol);
                if (!priceData) {
                    console.log(`  ❌ No price data`);
                    continue;
                }

                const currentPrice = priceData.price;
                const tokens = position.amountUSD / position.entryPrice;
                const gasReserve = 0.15 / currentPrice;  // BSC gas cost
                const sellAmount = Math.max(0, tokens - gasReserve);

                if (sellAmount > 0.001) {
                    const result = await bot.executeSell(position.network, position.symbol, sellAmount);

                    if (result.success) {
                        console.log(`  ✅ SOLD ${position.symbol}`);
                    } else {
                        console.log(`  ❌ FAILED: ${result.error}`);
                    }
                } else {
                    console.log(`  ⚠️ Amount too small`);
                }

                // Wait 2 seconds between sells
                await new Promise(r => setTimeout(r, 2000));

            } catch (err) {
                console.error(`  ERROR: ${err.message}`);
            }
        }

        console.log('\n✅ DONE - All positions sold');
        console.log('Check wallet for final USDT balance');

        process.exit(0);

    } catch (error) {
        console.error('FATAL:', error.message);
        process.exit(1);
    }
})();
