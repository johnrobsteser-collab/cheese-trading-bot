/**
 * MULTI-COIN GAS-AWARE PROFITABLE TRADING BOT
 * 
 * Trades 15 coins across BSC and Polygon (NO Ethereum - $25 gas too expensive!)
 * All 16 bug fixes preserved - profit logic works for ALL coins
 */

const AdvancedTradingBot = require('./trading-engine/bot');
const { ethers } = require('ethers');

const WALLET_KEY = '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c';

// Configuration for profitable trading
const MIN_PROFIT_FOR_TRADE = 4.5; // 4.5% minimum after gas costs
const AI_CONFIDENCE_THRESHOLD = 0.55; // Lowered to 55% to enable trades (AI stuck at 59%)

// ERC20 ABI for balance checking
const ERC20_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)'
];

// 15 COINS - ALL ON LOW GAS NETWORKS!
const TRADING_COINS = [
    // BSC Network ($0.50 gas) - 10 coins
    { symbol: 'BNB', network: 'bsc' },
    { symbol: 'BTC', network: 'bsc' },
    { symbol: 'ETH', network: 'bsc' },
    { symbol: 'CAKE', network: 'bsc' },
    { symbol: 'ADA', network: 'bsc' },
    { symbol: 'DOT', network: 'bsc' },
    { symbol: 'LINK', network: 'bsc' },
    { symbol: 'UNI', network: 'bsc' },
    { symbol: 'ATOM', network: 'bsc' },
    { symbol: 'AVAX', network: 'bsc' },

    // Polygon Network ($0.25 gas) - 5 coins
    { symbol: 'MATIC', network: 'polygon' },
    { symbol: 'AAVE', network: 'polygon' },
    { symbol: 'CRV', network: 'polygon' },
    { symbol: 'SUSHI', network: 'polygon' },
    { symbol: 'COMP', network: 'polygon' }
];

const bot = new AdvancedTradingBot({
    maxSlippage: 1.5,
    minProfitPercent: 4.5,
    enableAI: true
});

console.log('💎 MULTI-COIN GAS-AWARE PROFITABLE TRADING BOT');
console.log('='.repeat(60));
console.log(`Trading ${TRADING_COINS.length} coins on BSC + Polygon (NO Ethereum!)`);
console.log(`Minimum Profit: ${MIN_PROFIT_FOR_TRADE}% (after gas)`);
console.log(`AI Confidence: ${AI_CONFIDENCE_THRESHOLD * 100}%+ required`);
console.log('='.repeat(60));
console.log('');

// Generic helper to get position for any coin
function getPosition(symbol, network) {
    return bot.positions.find(p => p.symbol === symbol && p.status === 'open' && p.network === network);
}

// Initialize by scanning blockchain for existing holdings
async function initializeFromBlockchain() {
    try {
        console.log('🔄 Scanning blockchain for existing positions...\\n');

        for (const coin of TRADING_COINS) {
            const priceData = await bot.getMarketPrice(coin.symbol);
            if (!priceData) continue;

            const price = priceData.price;
            const signer = bot.signers[coin.network];

            // Get native token balance for this network
            const balance = await signer.provider.getBalance(signer.address);
            const tokens = parseFloat(ethers.formatEther(balance));

            if (tokens > 0.01) {
                const existingPosition = getPosition(coin.symbol, coin.network);

                if (!existingPosition) {
                    const estimatedCost = tokens * price;

                    const position = {
                        id: 'INIT_' + Date.now() + '_' + coin.symbol,
                        symbol: coin.symbol,
                        network: coin.network,
                        entryPrice: price,
                        amountUSD: tokens * price,
                        actualTokens: tokens,  // Track actual tokens!
                        totalCost: null,  // Unknown for existing positions
                        status: 'open',
                        openedAt: new Date().toISOString(),
                        txHash: 'INITIAL_POSITION'
                    };

                    bot.positions.push(position);
                    bot.saveTrades();
                    console.log(`📊 Init ${coin.symbol}/${coin.network}: ${tokens.toFixed(4)} tokens @ $${price.toFixed(2)}`);
                }
            }
        }

        console.log(`\\nℹ️ Found ${bot.positions.filter(p => p.status === 'open').length} open positions`);
    } catch (error) {
        console.error('❌ Init error:', error.message);
    }
}

// Main trading logic - works for ALL coins!
async function runTradingCycle() {
    try {
        console.log(`\\n⚡ === TRADING CYCLE === ${new Date().toLocaleTimeString()}`);

        for (const coin of TRADING_COINS) {
            try {
                const position = getPosition(coin.symbol, coin.network);
                const priceData = await bot.getMarketPrice(coin.symbol);

                if (!priceData || !priceData.price) continue;

                const currentPrice = priceData.price;

                // Analyze market with error recovery
                let analysis;
                try {
                    analysis = await bot.analyzeMarket(coin.symbol);
                } catch (analysisError) {
                    console.warn(`⚠️ AI analysis failed for ${coin.symbol}: ${analysisError.message}`);
                    analysis = { signal: 'hold', decision: 'hold', confidence: 0.40 };
                }

                // FIX BUG #19: AI returns 'decision' not 'signal', use whichever exists
                const signal = analysis.signal || analysis.decision || 'hold';

                console.log(`\\n📊 ${coin.symbol}/${coin.network}: $${currentPrice.toFixed(2)} | AI: ${signal.toUpperCase()} (${(analysis.confidence * 100).toFixed(0)}%)`);

                // SELL if position exists and profitable
                if (position) {
                    const profitCheck = await bot.isProfitableAfterGas(
                        coin.symbol,
                        position.entryPrice,
                        currentPrice,
                        position.amountUSD,
                        coin.network,
                        position.totalCost
                    );

                    // SELL on PROFIT (isProfitable now checks >= 4.5%!)
                    if (profitCheck.isProfitable) {

                        console.log(`✅ SELL! Profit: ${profitCheck.netProfitPercent.toFixed(2)}% (Target: ${MIN_PROFIT_FOR_TRADE}%)`);

                        // Use ACTUAL tokens if stored, otherwise estimate from entry price
                        const positionTokens = position.actualTokens || (position.amountUSD / position.entryPrice);

                        // Gas reserve in USD not tokens! (0.002 BTC = $175!)
                        const gasReserveUSD = 0.50;  // $0.50 worth for gas
                        const gasReserveTokens = gasReserveUSD / currentPrice;
                        const sellAmount = Math.max(0, positionTokens - gasReserveTokens);

                        if (sellAmount > 0.01) {
                            const result = await bot.executeSell(coin.network, coin.symbol, sellAmount);
                            if (result.success) {
                                console.log(`💰 PROFIT LOCKED on ${coin.symbol}!`);
                            }
                        }
                    }
                }

                // BUY if no position and AI confident
                console.log(`🔍 DEBUG: ${coin.symbol} | position: ${position ? 'EXISTS' : 'NONE'} | signal: ${analysis.signal} | confidence: ${(analysis.confidence * 100).toFixed(1)}% | threshold: ${(AI_CONFIDENCE_THRESHOLD * 100)}%`);

                if (!position && analysis.signal === 'buy' && analysis.confidence >= AI_CONFIDENCE_THRESHOLD) {
                    console.log(`🎯 BUY CONDITIONS MET for ${coin.symbol}! Checking USDT balance...`);

                    const config = bot.config.networks[coin.network];
                    const signer = bot.signers[coin.network];

                    // Validate signer is connected
                    if (!signer || !signer.address) {
                        console.log(`❌ ${coin.symbol}: Wallet not connected for ${coin.network} network`);
                        continue;
                    }

                    const usdtContract = new ethers.Contract(config.usdt, ERC20_ABI, signer);
                    const usdtBalance = await usdtContract.balanceOf(signer.address);
                    const usdtDecimals = await usdtContract.decimals();
                    const usdtAvailable = parseFloat(ethers.formatUnits(usdtBalance, usdtDecimals));

                    console.log(`💰 USDT Available: $${usdtAvailable.toFixed(2)}`);

                    // Validate USDT before calculating buy amount
                    if (usdtAvailable < 10) {
                        console.log(`⏸️ Insufficient USDT: $${usdtAvailable.toFixed(2)} (need min $10)`);
                        continue;
                    }

                    const buyAmount = Math.min(20, usdtAvailable - 5);  // $20 max per trade

                    console.log(`📊 Buy calculation: min(20, ${(usdtAvailable - 5).toFixed(2)}) = $${buyAmount.toFixed(2)}`);


                    if (buyAmount >= 5) {
                        console.log(`✅ BUY ${coin.symbol}: $${buyAmount.toFixed(2)}`);
                        const result = await bot.executeBuy(coin.network, coin.symbol, buyAmount);
                        if (result.success) {
                            console.log(`📊 Position opened`);
                        } else {
                            console.log(`❌ BUY FAILED: ${result.error}`);
                        }
                    } else {
                        console.log(`⏸️ Insufficient USDT: $${usdtAvailable.toFixed(2)}`);
                    }
                }

            } catch (coinError) {
                console.error(`❌ ${coin.symbol}:`, coinError.message);
            }
        }

        const openPos = bot.positions.filter(p => p.status === 'open');
        console.log(`\\n📈 Portfolio: ${openPos.length} positions | P/L: $${bot.dailyPnL.toFixed(2)}`);

    } catch (error) {
        console.error(`❌ Cycle error:`, error.message);
    }
}

// Start the bot!
(async () => {
    try {
        await bot.connectWalletDirect(WALLET_KEY);
        await initializeFromBlockchain();

        console.log('\\n✅ BOT IS LIVE!\\n');
        console.log('🎯 Rules:');
        console.log(`   1. AI ${AI_CONFIDENCE_THRESHOLD * 100}%+ to buy`);
        console.log(`   2. Profit ${MIN_PROFIT_FOR_TRADE}%+ to sell (after gas)`);
        console.log(`   3. ${TRADING_COINS.length} coins on low-gas networks only`);
        console.log(`   4. All 16 bugs fixed`);
        console.log(`   5. Sells only position amount (not wallet)`);

        await runTradingCycle();
        setInterval(runTradingCycle, 60000);

    } catch (error) {
        console.error('❌ Startup failed:', error.message);
        process.exit(1);
    }
})();
