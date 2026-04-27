/**
 * SMART PROFIT-FOCUSED TRADING BOT
 * Goal: ALWAYS MAKING MONEY - Trade what you HAVE, not what you need
 */

const AdvancedTradingBot = require('./trading-engine/bot');

console.log('🎯 Starting PROFIT-FOCUSED Trading Bot...\n');
console.log('Goal: GENERATE PROFIT by actively trading your assets\n');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

const bot = new AdvancedTradingBot({
    maxSlippage: 2.0,
    minProfitPercent: 0.3, // Take even 0.3% gains
    enableAI: true
});

async function main() {
    await bot.connectWalletDirect(WALLET_KEY);
    console.log('✅ Wallet connected\n');

    // SMART PROFIT STRATEGY
    setInterval(async () => {
        try {
            console.log('\n⚡ === PROFIT CYCLE === ' + new Date().toLocaleTimeString());

            // Get current prices
            const ethPrice = await bot.getMarketPrice('ETH');
            const bnbPrice = await bot.getMarketPrice('BNB');

            console.log(`\n📊 Current Prices:`);
            console.log(`   ETH: $${ethPrice?.price?.toFixed(2)} (${ethPrice?.change24h?.toFixed(2)}%)`);
            console.log(`   BNB: $${bnbPrice?.price?.toFixed(2)} (${bnbPrice?.change24h?.toFixed(2)}%)`);

            // SMART LOGIC 1: Sell losers, keep winners
            // If price dropped >2% today, SELL to prevent more loss
            if (ethPrice?.change24h < -2) {
                console.log(`\n🔴 ETH DROPPING (${ethPrice.change24h.toFixed(2)}%) - SELL TO PROTECT!`);
                await bot.executeSell('bsc', 'ETH', 0.033);
            }

            if (bnbPrice?.change24h < -2) {
                console.log(`\n🔴 BNB DROPPING (${bnbPrice.change24h.toFixed(2)}%) - SELL TO PROTECT!`);
                await bot.executeSell('bsc', 'BNB', 0.015);
            }

            // SMART LOGIC 2: Take profits on gains
            // If price up >3% today, SELL to lock in profit
            if (ethPrice?.change24h > 3) {
                console.log(`\n🟢 ETH UP ${ethPrice.change24h.toFixed(2)}% - TAKE PROFIT!`);
                await bot.executeSell('bsc', 'ETH', 0.033);
            }

            if (bnbPrice?.change24h > 3) {
                console.log(`\n🟢 BNB UP ${bnbPrice.change24h.toFixed(2)}% - TAKE PROFIT!`);
                await bot.executeSell('bsc', 'BNB', 0.015);
            }

            // SMART LOGIC 3: Swing between assets
            // If we have USDT, buy the one with better momentum
            // If ETH performing better than BNB - focus on ETH
            // If BNB performing better - focus on BNB

            const ethMomentum = ethPrice?.change24h || 0;
            const bnbMomentum = bnbPrice?.change24h || 0;

            console.log(`\n📈 Momentum Comparison:`);
            console.log(`   ETH: ${ethMomentum.toFixed(2)}%`);
            console.log(`   BNB: ${bnbMomentum.toFixed(2)}%`);

            // If both positive and similar, HOLD
            // If one clearly outperforming, switch to it
            if (ethMomentum > bnbMomentum + 1 && bnbMomentum > 0) {
                console.log(`\n🔄 ETH outperforming BNB - Consider switching`);
                console.log('   (Would sell BNB, buy ETH if we had USDT buffer)');
            } else if (bnbMomentum > ethMomentum + 1 && ethMomentum > 0) {
                console.log(`\n🔄 BNB outperforming ETH - Consider switching`);
                console.log('   (Would sell ETH, buy BNB if we had USDT buffer)');
            }

            console.log(`\n💰 Strategy: Protect capital first, then seek gains`);
            console.log('   Next check in 60 seconds...');

        } catch (error) {
            console.error('❌ Error:', error.message);
        }
    }, 60000);

    console.log('✅ PROFIT-FOCUSED bot is LIVE!');
    console.log('🎯 Strategy: Sell losers, take profits on winners');
    console.log('📊 Active protection: Auto-sell on -2% drops');
    console.log('💰 Active profit: Auto-sell on +3% gains\n');
}

main().catch(console.error);
