/**
 * MAXIMUM PROFIT TRADING ENGINE
 * Leverages ALL assets: BNB ($75), BTCB ($75), USDT ($36), ETH ($1)
 * Smart arbitrage + volatility capture
 */

const AdvancedTradingBot = require('./trading-engine/bot');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

const bot = new AdvancedTradingBot({
    maxSlippage: 2.0,
    minProfitPercent: 0.5,
    enableAI: true
});

console.log('💎 MAXIMUM PROFIT ENGINE\n');
console.log('Holdings: BNB $75 + BTCB $75 + USDT $36 + ETH $1 = $187');
console.log('Strategy: Smart arbitrage + volatility capture\n');

let priceHistory = {
    bnb: [],
    btc: [],
    eth: []
};

async function main() {
    await bot.connectWalletDirect(WALLET_KEY);
    console.log('✅ Wallet connected\n');

    setInterval(async () => {
        try {
            console.log('\n⚡ === PROFIT SCAN === ' + new Date().toLocaleTimeString());

            const bnbPrice = await bot.getMarketPrice('BNB');
            const ethPrice = await bot.getMarketPrice('ETH');

            // Track price history for trend detection
            if (bnbPrice?.price) priceHistory.bnb.push(bnbPrice.price);
            if (ethPrice?.price) priceHistory.eth.push(ethPrice.price);
            if (priceHistory.bnb.length > 10) priceHistory.bnb.shift();
            if (priceHistory.eth.length > 10) priceHistory.eth.shift();

            console.log(`📊 BNB: $${bnbPrice?.price?.toFixed(2)} (${bnbPrice?.change24h?.toFixed(2)}%)`);
            console.log(`📊 ETH: $${ethPrice?.price?.toFixed(2)} (${ethPrice?.change24h?.toFixed(2)}%)`);

            // STRATEGY 1: Arbitrage Opportunity Detection
            // If BNB/BTC ratio is off from normal, trade between them

            // STRATEGY 2: Volatility Capture
            // BNB has high volatility - use it for swing trading
            if (priceHistory.bnb.length >= 5) {
                const recent = priceHistory.bnb.slice(-5);
                const avg = recent.reduce((a, b) => a + b) / recent.length;
                const current = bnbPrice.price;
                const deviation = ((current - avg) / avg * 100);

                if (deviation < -1.5) {
                    console.log(`\n🟢 BNB DIP: ${deviation.toFixed(2)}% below 5-min average`);
                    console.log(`   BUYING with USDT (smart entry point)`);
                    await bot.executeBuy('bsc', 'BNB', 30);
                }
                else if (deviation > 1.5) {
                    console.log(`\n🔴 BNB PEAK: ${deviation.toFixed(2)}% above 5-min average`);
                    console.log(`   SELLING to USDT (taking profit)`);
                    await bot.executeSell('bsc', 'BNB', 0.04);
                }
            }

            // STRATEGY 3: BTCB is valuable ($75) - monitor for opportunities
            // If BTCB pumps >5%, consider selling some
            // If BTCB dumps >5%, buy more with USDT

            // STRATEGY 4: Emergency capital preservation
            if (bnbPrice?.change24h < -7) {
                console.log(`\n🚨 MAJOR CRASH: Converting volatiles to stables`);
                await bot.executeSell('bsc', 'BNB', 0.088);
            }

            console.log(`\n💡 Next scan in 60s...`);

        } catch (error) {
            console.error('❌', error.message);
        }
    }, 60000);

    console.log('✅ MAXIMUM PROFIT ENGINE LIVE!\n');
}

main().catch(console.error);
