/**
 * GRID TRADING BOT
 * 
 * Places buy/sell orders in a grid
 * Profits from volatility in both directions
 * BTC bounces $87K-$88K? We profit on every swing.
 */

const AdvancedTradingBot = require('./trading-engine/bot');
const { ethers } = require('ethers');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

// Grid settings
const COIN = { symbol: 'BTC', network: 'bsc' };
const GRID_LEVELS = 10;           // 10 price levels
const PRICE_RANGE_LOW = 87000;    // $87K
const PRICE_RANGE_HIGH = 88000;   // $88K
const TRADE_SIZE_USD = 50;        // $50 per grid level

const bot = new AdvancedTradingBot({ enableAI: false });

const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)'
];

console.log('📊 GRID TRADING BOT\n');
console.log(`Coin: ${COIN.symbol}`);
console.log(`Range: $${PRICE_RANGE_LOW.toLocaleString()} - $${PRICE_RANGE_HIGH.toLocaleString()}`);
console.log(`Levels: ${GRID_LEVELS}`);
console.log(`Size per level: $${TRADE_SIZE_USD}\n`);

// Calculate grid levels
const priceStep = (PRICE_RANGE_HIGH - PRICE_RANGE_LOW) / GRID_LEVELS;
const gridLevels = [];

for (let i = 0; i <= GRID_LEVELS; i++) {
    gridLevels.push({
        price: PRICE_RANGE_LOW + (i * priceStep),
        hasBuyOrder: false,
        hasSellOrder: false,
        position: null
    });
}

console.log('Grid levels:');
gridLevels.forEach((level, i) => {
    console.log(`  ${i + 1}. $${level.price.toFixed(2)}`);
});
console.log('');

async function checkGridOrders() {
    try {
        const priceData = await bot.getMarketPrice(COIN.symbol);
        if (!priceData) return;

        const currentPrice = priceData.price;
        console.log(`\n[${new Date().toLocaleTimeString()}] ${COIN.symbol}: $${currentPrice.toFixed(2)}`);

        // Find which grid levels to trade
        for (const level of gridLevels) {
            // Price crossed below this level (time to BUY)
            if (currentPrice < level.price && !level.hasBuyOrder) {
                console.log(`  📉 Price below $${level.price.toFixed(2)} - BUYING`);

                // Check USDT balance
                const signer = bot.signers[COIN.network];
                const config = bot.config.networks[COIN.network];
                const usdtContract = new ethers.Contract(config.usdt, ERC20_ABI, signer);
                const balance = await usdtContract.balanceOf(signer.address);
                const usdtDecimals = await usdtContract.decimals();
                const usdtAvailable = parseFloat(ethers.formatUnits(balance, 6));  // USDT = 6 decimals

                if (usdtAvailable >= TRADE_SIZE_USD + 5) {
                    const result = await bot.executeBuy(COIN.network, COIN.symbol, TRADE_SIZE_USD);

                    if (result.success) {
                        level.hasBuyOrder = true;
                        level.position = {
                            buyPrice: currentPrice,
                            size: TRADE_SIZE_USD
                        };
                        console.log(`  ✅ BOUGHT at $${currentPrice.toFixed(2)}`);
                    }
                }
            }

            // Price crossed above this level AND we have a position (time to SELL)
            if (currentPrice > level.price && level.position && !level.hasSellOrder) {
                const profit = ((currentPrice - level.position.buyPrice) / level.position.buyPrice) * 100;

                if (profit >= 0.2) { // 0.2% profit minimum
                    console.log(`  📈 Price above $${level.price.toFixed(2)} + profit ${profit.toFixed(2)}% - SELLING`);

                    const tokens = level.position.size / level.position.buyPrice;
                    // Gas paid in BNB, sell all tokens
                    const sellAmount = tokens;

                    if (sellAmount > 0.001) {
                        const result = await bot.executeSell(COIN.network, COIN.symbol, sellAmount);

                        if (result.success) {
                            level.hasSellOrder = true;
                            level.position = null;
                            level.hasBuyOrder = false; // Reset for next cycle
                            console.log(`  ✅ SOLD at $${currentPrice.toFixed(2)} - Profit: ${profit.toFixed(2)}%`);
                        }
                    }
                }
            }
        }

        const activeOrders = gridLevels.filter(l => l.position).length;
        console.log(`  Active positions: ${activeOrders}/${GRID_LEVELS}`);

    } catch (err) {
        console.error('Error:', err.message);
    }
}

(async () => {
    try {
        await bot.connectWalletDirect(WALLET_KEY);
        console.log('✅ Connected\n');

        // Check grid every 30 seconds
        await checkGridOrders();
        setInterval(checkGridOrders, 30000);

        console.log('🚀 Grid bot running\n');

    } catch (error) {
        console.error('FATAL:', error.message);
        process.exit(1);
    }
})();
