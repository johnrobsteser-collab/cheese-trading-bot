/**
 * VOLATILITY PROFIT ENGINE
 * "The market is volatile and unpredictable - that is our ADVANTAGE"
 * 
 * Strategy: Use swings to BUY LOW, SELL HIGH repeatedly
 * Goal: Turn $112 into $200+ through smart volatility trading
 */

const AdvancedTradingBot = require('./trading-engine/bot');

console.log('🎯 VOLATILITY PROFIT ENGINE ACTIVE\n');
console.log('💡 Philosophy: Market chaos = Our profit opportunity\n');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

const bot = new AdvancedTradingBot({
    maxSlippage: 2.0,
    minProfitPercent: 0.5,
    enableAI: true
});

// Track price points for swing trading
let lastBNBPrice = 0;
let lastETHPrice = 0;
let bnbLowPoint = Infinity;
let bnbHighPoint = 0;

async function main() {
    await bot.connectWalletDirect(WALLET_KEY);
    console.log('✅ Wallet connected: 0x9a4E...394E\n');

    // VOLATILITY PROFIT CYCLE
    setInterval(async () => {
        try {
            console.log('\n⚡ === VOLATILITY PROFIT CYCLE === ' + new Date().toLocaleTimeString());

            // Get current prices and 24h movement
            const bnbPrice = await bot.getMarketPrice('BNB');
            const ethPrice = await bot.getMarketPrice('ETH');

            console.log(`\n📊 Market Status:`);
            console.log(`   BNB: $${bnbPrice?.price?.toFixed(2)} (${bnbPrice?.change24h?.toFixed(2)}%)`);
            console.log(`   ETH: $${ethPrice?.price?.toFixed(2)} (${ethPrice?.change24h?.toFixed(2)}%)`);

            // Track swing points
            if (bnbPrice?.price) {
                if (bnbPrice.price < bnbLowPoint) bnbLowPoint = bnbPrice.price;
                if (bnbPrice.price > bnbHighPoint) bnbHighPoint = bnbPrice.price;

                const swingRange = ((bnbHighPoint - bnbLowPoint) / bnbLowPoint * 100).toFixed(2);
                console.log(`\n📈 BNB 24h Swing: ${swingRange}% (Low: $${bnbLowPoint.toFixed(2)} → High: $${bnbHighPoint.toFixed(2)})`);
            }

            // STRATEGY 1: Buy Dips, Sell Rallies (BNB)
            // We have: 0.088 BNB (~$75) + $35 USDT

            if (bnbPrice?.price && lastBNBPrice) {
                const priceChange = ((bnbPrice.price - lastBNBPrice) / lastBNBPrice * 100);

                // BUY on dips (if we have USDT and price dropped >1%)
                if (priceChange < -1 && priceChange > -5) {
                    console.log(`\n🟢 BNB DIP DETECTED: ${priceChange.toFixed(2)}%`);
                    console.log(`   💰 BUY OPPORTUNITY - Using USDT to buy more BNB at discount`);

                    // Buy $30 worth of BNB (keep $5 USDT for gas)
                    const result = await bot.executeBuy('bsc', 'BNB', 30);
                    if (result.success) {
                        console.log(`   ✅ BOUGHT BNB at dip! Will sell when it bounces.`);
                    } else {
                        console.log(`   ⚠️ Buy failed: ${result.error}`);
                    }
                }

                // SELL on rallies (if we have BNB and price jumped >2%)
                else if (priceChange > 2 && priceChange < 10) {
                    console.log(`\n🔴 BNB RALLY DETECTED: +${priceChange.toFixed(2)}%`);
                    console.log(`   💰 SELL OPPORTUNITY - Taking profit!`);

                    // Sell half our BNB holdings to lock in profit
                    const result = await bot.executeSell('bsc', 'BNB', 0.044);
                    if (result.success) {
                        console.log(`   ✅ SOLD BNB at peak! Profit locked in USDT.`);
                    } else {
                        console.log(`   ⚠️ Sell failed: ${result.error}`);
                    }
                }
            }

            // STRATEGY 2: Emergency Exit on Major Crash
            if (bnbPrice?.change24h < -5) {
                console.log(`\n🚨 MAJOR CRASH DETECTED: ${bnbPrice.change24h.toFixed(2)}%`);
                console.log(`   Converting ALL to USDT to preserve capital`);
                await bot.executeSell('bsc', 'BNB', 0.088);
            }

            // STRATEGY 3: Aggressive Buy on Extreme Dip
            if (bnbPrice?.change24h < -3 && bnbPrice.change24h > -5) {
                console.log(`\n💎 EXTREME DIP: ${bnbPrice.change24h.toFixed(2)}%`);
                console.log(`   This is a BUYING opportunity - discounted assets!`);
                // Will execute on next cycle when price change triggers buy
            }

            // Update tracking
            lastBNBPrice = bnbPrice?.price || lastBNBPrice;
            lastETHPrice = ethPrice?.price || lastETHPrice;

            console.log(`\n💡 Next volatility check in 60 seconds...`);
            console.log(`🎯 Strategy: Buy dips, sell rallies, profit from chaos`);

        } catch (error) {
            console.error('❌ Error:', error.message);
        }
    }, 60000);

    console.log('✅ VOLATILITY PROFIT ENGINE is LIVE!');
    console.log('🎯 Strategy: Turn market chaos into profit');
    console.log('📊 Holdings: BNB $74.91 + USDT $35.74 = $110.65');
    console.log('💰 Goal: Grow to $200+ through swing trading\n');
}

main().catch(console.error);
