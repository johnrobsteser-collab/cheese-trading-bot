/**
 * SPARTAN TRADING BOT - 300 Spartans Strategy
 * 
 * Philosophy: Strike fast, strike hard, hold the pass.
 * - Spartans didn't wait for perfect conditions
 * - They attacked when they had advantage
 * - Small force, maximum efficiency
 * - Every move strategic
 */

const AdvancedTradingBot = require('./trading-engine/bot');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

const bot = new AdvancedTradingBot({
    maxSlippage: 1.5,
    minProfitPercent: 0.3,  // Lower threshold = more opportunities
    enableAI: true
});

console.log('⚔️  SPARTAN TRADING ENGINE');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('Strategy: Strike when advantage appears.');
console.log('          No hesitation. Maximum efficiency.');
console.log('Portfolio: $187 → Target: $2,000+');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

let priceHistory = {
    bnb: [],
    eth: [],
    btcb: []
};

let lastAction = Date.now();
const STRIKE_COOLDOWN = 30000; // 30 seconds between strikes (precision, not spam)

async function spartanStrategy() {
    await bot.connectWalletDirect(WALLET_KEY);
    console.log('✅ Spartan ready. Wallet connected.\n');

    setInterval(async () => {
        try {
            const now = Date.now();
            console.log('\n⚔️  === BATTLEFIELD SCAN === ' + new Date().toLocaleTimeString());

            const bnbPrice = await bot.getMarketPrice('BNB');
            const ethPrice = await bot.getMarketPrice('ETH');

            if (!bnbPrice?.price || !ethPrice?.price) {
                console.log('❌ Battlefield obscured (price fetch failed)');
                return;
            }

            // Track price movements
            priceHistory.bnb.push(bnbPrice.price);
            priceHistory.eth.push(ethPrice.price);
            if (priceHistory.bnb.length > 20) priceHistory.bnb.shift();
            if (priceHistory.eth.length > 20) priceHistory.eth.shift();

            console.log(`📊 BNB: $${bnbPrice.price.toFixed(2)} (${bnbPrice.change24h?.toFixed(2)}%)`);
            console.log(`📊 ETH: $${ethPrice.price.toFixed(2)} (${ethPrice.change24h?.toFixed(2)}%)`);

            // SPARTAN TACTICS: Strike on opportunity
            if (priceHistory.bnb.length >= 10 && now - lastAction > STRIKE_COOLDOWN) {

                const recent = priceHistory.bnb.slice(-10);
                const avg = recent.reduce((a, b) => a + b) / recent.length;
                const current = bnbPrice.price;
                const deviation = ((current - avg) / avg * 100);

                // STRIKE 1: Price dips below 10-period average
                if (deviation < -0.8 && current < 855) {
                    console.log('\n⚔️  OPPORTUNITY DETECTED: BNB below average');
                    console.log(`   Deviation: ${deviation.toFixed(2)}% | Price: $${current}`);
                    console.log('   🎯 STRIKE: Buying BNB with USDT');

                    await bot.executeBuy('bsc', 'BNB', 25); // Use $25 (keep $10 USDT reserve)
                    lastAction = now;
                }

                // STRIKE 2: Price jumps above 10-period average
                else if (deviation > 0.8 && current > 845) {
                    console.log('\n⚔️  PROFIT OPPORTUNITY: BNB above average');
                    console.log(`   Deviation: ${deviation.toFixed(2)}% | Price: $${current}`);
                    console.log('   💰 STRIKE: Selling partial BNB position');

                    await bot.executeSell('bsc', 'BNB', 0.03); // Sell ~$25 worth
                    lastAction = now;
                }

                // STRIKE 3: Extreme drops (protect capital)
                else if (bnbPrice.change24h < -4) {
                    console.log('\n🛡️  DEFENSIVE POSITION: Market crash detected');
                    console.log(`   24h Change: ${bnbPrice.change24h.toFixed(2)}%`);
                    console.log('   🎯 STRIKE: Converting to stables');

                    await bot.executeSell('bsc', 'BNB', 0.05);
                    lastAction = now;
                }
            }

            // STRATEGIC INTEL
            const timeSinceAction = Math.floor((now - lastAction) / 1000);
            console.log(`\n💡 Ready to strike in: ${Math.max(0, 30 - timeSinceAction)}s`);
            console.log(`   Portfolio: $187 (BNB $75 + BTCB $75 + USDT $36)`);

        } catch (error) {
            console.error('⚠️  Battlefield error:', error.message);
        }
    }, 45000); // Scan every 45 seconds (Spartans were patient)

    console.log('\n⚔️  SPARTAN ENGINE ACTIVE');
    console.log('   "Spartans: What is your profession?"');
    console.log('   "PROFIT! PROFIT! PROFIT!"\n');
}

spartanStrategy().catch(console.error);
