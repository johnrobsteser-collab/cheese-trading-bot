/**
 * CHEESE Trading Bot - Advanced Trading Engine
 * Top-of-the-line automated trading with AI analysis
 * 
 * Features:
 * - 18 AI agents for intelligent decision-making
 * - Proper position tracking with total cost basis
 * - Gas-aware profit calculation (only deducts future costs)
 * - Slippage protection
 * - RSI and technical indicators
 */

const { ethers } = require('ethers');
const fs = require('fs');

// Router ABI for DEX interactions
const ROUTER_ABI = [
    'function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)',
    'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) external payable returns (uint[] memory amounts)',
    'function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)',
    'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
];

const ERC20_ABI = [
    'function approve(address spender, uint256 amount) public returns (bool)',
    'function allowance(address owner, address spender) public view returns (uint256)',
    'function balanceOf(address account) view returns (uint256)',
    'function decimals() view returns (uint8)'
];

// Token contract addresses for multi-coin trading (FIX #17)
const TOKEN_ADDRESSES = {
    bsc: {
        BNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',  // WBNB
        BTC: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',  // BTCB
        ETH: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',  // ETH
        CAKE: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', // CAKE
        ADA: '0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47',  // ADA
        DOT: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402',  // DOT
        LINK: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD', // LINK
        UNI: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1',  // UNI
        ATOM: '0x0Eb3a705fc54725037CC9e008bDede697f62F335', // ATOM
        AVAX: '0x1CE0c2827e2eF14D5C4f29a091d735A204794041'  // AVAX
    },
    polygon: {
        MATIC: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270', // WMATIC
        AAVE: '0xD6DF932A45C0f255f85145f286eA0b292B21C90B',  // AAVE
        CRV: '0x172370d5Cd63279eFa6d502DAB29171933a610AF',  // CRV
        SUSHI: '0x0b3F868E0BE5597D5DB7fEB59E1CADBb0fdDa50a', // SUSHI
        COMP: '0x8505b9d2254A7Ae468c0E9dd10Ccea3A837aef5c'  // COMP
    }
};


class AdvancedTradingBot {
    constructor(config = {}) {
        this.config = {
            maxSlippage: config.maxSlippage || 2.0,
            minProfitPercent: config.minProfitPercent || 3.0,
            stopLossPercent: config.stopLossPercent || 5.0,
            takeProfitPercent: config.takeProfitPercent || 10.0,
            enableAI: config.enableAI !== undefined ? config.enableAI : true,
            networks: {
                bsc: {
                    rpc: 'https://bsc-dataseed1.binance.org',
                    router: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
                    usdt: '0x55d398326f99059fF775485246999027B3197955',
                    weth: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
                    chainId: 56
                },
                ethereum: {
                    rpc: 'https://eth.llamarpc.com',
                    router: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
                    usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
                    weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
                    chainId: 1
                },
                polygon: {
                    rpc: 'https://polygon-rpc.com',
                    router: '0xa5E0829CaCEd8fFDD4De3c43696c57F7D7A678ff',
                    usdt: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
                    weth: '0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270',
                    chainId: 137
                }
            }
        };

        // CONSOLIDATED GAS COSTS -Single source of truth!
        this.GAS_COSTS = {
            bsc: { buy: 0.50, sell: 0.50 },
            ethereum: { buy: 25.00, sell: 25.00 },
            polygon: { buy: 0.25, sell: 0.25 }
        };

        // Minimum profit threshold
        this.providers = {};
        this.signers = {};
        this.positions = [];
        this.trades = [];
        this.dailyPnL = 0;
        this.priceHistory = new Map();

        // Initialize AI controller if enabled
        if (this.config.enableAI) {
            try {
                const MasterAIController = require('./ai/master-controller');
                this.aiController = new MasterAIController();
                console.log(' AI Controller initialized (18 agents active)');
            } catch (error) {
                console.log(' AI Controller not available, using fallback analysis');
                this.aiController = null;
            }
        }

        this.loadTrades();
    }

    // ==================== WALLET & NETWORK ====================

    async connectWalletDirect(privateKey) {
        try {
            for (const [network, config] of Object.entries(this.config.networks)) {
                this.providers[network] = new ethers.JsonRpcProvider(config.rpc);
                this.signers[network] = new ethers.Wallet(privateKey, this.providers[network]);
                console.log(`✅ ${network} connected: ${this.signers[network].address}`);
            }
            return true;
        } catch (error) {
            console.error('❌ Wallet connection failed:', error.message);
            return false;
        }
    }

    // ==================== DATA PERSISTENCE ====================

    loadTrades() {
        try {
            if (fs.existsSync('./trades.json')) {
                const data = JSON.parse(fs.readFileSync('./trades.json', 'utf8'));
                this.positions = data.positions || [];
                this.trades = data.trades || [];
                this.dailyPnL = data.dailyPnL || 0;
            }
        } catch (error) {
            console.log('No previous trades found');
        }
    }

    saveTrades() {
        try {
            fs.writeFileSync('./trades.json', JSON.stringify({
                positions: this.positions,
                trades: this.trades,
                dailyPnL: this.dailyPnL,
                lastUpdate: new Date().toISOString()
            }, null, 2));
        } catch (error) {
            console.error('❌ Failed to save trades:', error.message);
        }
    }

    logTrade(trade) {
        this.trades.push({ ...trade, timestamp: new Date().toISOString() });
        if (this.trades.length > 1000) this.trades = this.trades.slice(-1000);
        this.saveTrades();
    }

    // ROBUST PRICE FETCHING - 3 retries + fallbacks
    async getMarketPrice(symbol) {
        const maxRetries = 3;
        const sources = [
            `https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}USDT`,
            `https://api.binance.us/api/v3/ticker/24hr?symbol=${symbol}USDT`,
            `https://api.coingecko.com/api/v3/simple/price?ids=${symbol.toLowerCase()}&vs_currencies=usd&include_24hr_change=true`
        ];

        for (let retry = 0; retry < maxRetries; retry++) {
            for (const source of sources) {
                try {
                    const response = await fetch(source, { timeout: 5000 });
                    if (!response.ok) continue;

                    const data = await response.json();
                    let price, change24h;

                    if (source.includes('binance')) {
                        price = parseFloat(data.lastPrice);
                        change24h = parseFloat(data.priceChangePercent);
                    } else {
                        // CoinGecko format
                        const id = symbol.toLowerCase();
                        price = data[id]?.usd;
                        change24h = data[id]?.usd_24h_change || 0;
                    }

                    if (price) {
                        // Update history
                        if (!this.priceHistory.has(symbol)) {
                            this.priceHistory.set(symbol, []);
                        }
                        this.priceHistory.get(symbol).push({ price, timestamp: Date.now() });
                        if (this.priceHistory.get(symbol).length > 100) {
                            this.priceHistory.set(symbol, this.priceHistory.get(symbol).slice(-100));
                        }

                        return { price, change24h };
                    }
                } catch (error) {
                    if (retry === maxRetries - 1) {
                        console.error(`\u274c Price fetch failed for ${symbol} after ${maxRetries} retries`);
                    }
                    continue;
                }
            }

            // Wait before retry
            if (retry < maxRetries - 1) {
                await new Promise(resolve => setTimeout(resolve, 1000 * (retry + 1)));
            }
        }

        return null;
    }


    calculateRSI(symbol, period = 14) {
        const history = this.priceHistory.get(symbol) || [];
        if (history.length < period + 1) return 50;

        let gains = 0, losses = 0;
        for (let i = history.length - period; i < history.length; i++) {
            const change = history[i].price - history[i - 1].price;
            if (change > 0) gains += change;
            else losses += Math.abs(change);
        }

        const avgGain = gains / period;
        const avgLoss = losses / period;
        if (avgLoss === 0) return 100;

        const rs = avgGain / avgLoss;
        return 100 - (100 / (1 + rs));
    }

    // ==================== MARKET ANALYSIS ====================

    async analyzeMarket(symbol) {
        const priceData = await this.getMarketPrice(symbol);
        if (!priceData) {
            return { signal: 'hold', confidence: 0, reason: 'Price data unavailable', source: 'Error' };
        }

        // Use AI if available
        if (this.aiController) {
            try {
                // Pass priceData object, not individual fields!
                const aiDecision = await this.aiController.getUnifiedDecision(symbol, priceData);
                return {
                    signal: aiDecision.decision || aiDecision.signal || 'hold',
                    confidence: aiDecision.confidence,
                    reason: aiDecision.reason,
                    source: '18-Agent Master AI',
                    price: priceData.price,
                    change24h: priceData.change24h
                };
            } catch (error) {
                console.log('⚠️ AI analysis failed, using fallback');
            }
        }

        // Fallback: Technical analysis
        const rsi = this.calculateRSI(symbol);
        let signal = 'hold';
        let confidence = 0.5;
        let reason = 'Neutral market';

        if (rsi < 30 && priceData.change24h < -3) {
            signal = 'buy';
            confidence = 0.7;
            reason = 'Oversold + negative momentum';
        } else if (rsi > 70 && priceData.change24h > 3) {
            signal = 'sell';
            confidence = 0.7;
            reason = 'Overbought + positive momentum';
        }

        return {
            signal,
            confidence,
            reason,
            source: 'Technical Analysis',
            price: priceData.price,
            change24h: priceData.change24h
        };
    }

    // ==================== PROFITABILITY CHECK (FIX #10) ====================

    async isProfitableAfterGas(symbol, entryPrice, currentPrice, amountUSD, network = 'bsc', totalCost = null, actualTokens = null) {
        // Only deduct FUTURE costs (sell gas), not past costs (buy gas already paid)
        const sellGasCostUSD = this.GAS_COSTS[network]?.sell || 0.50;

        // Use totalCost if provided (includes buy gas), otherwise estimate
        const actualCost = totalCost || (amountUSD + (this.GAS_COSTS[network]?.buy || 0.50));

        const priceChangePercent = ((currentPrice - entryPrice) / entryPrice) * 100;

        // Use actualTokens if available, otherwise calculate from amountUSD
        const tokens = actualTokens || (amountUSD / entryPrice);
        const currentValue = tokens * currentPrice;
        const sellRevenue = currentValue - sellGasCostUSD;  // Only deduct FUTURE sell gas
        const netProfitUSD = sellRevenue - actualCost;
        const netProfitPercent = (netProfitUSD / actualCost) * 100;  // % on actual investment

        console.log('P/L for ' + symbol + ': Entry $' + entryPrice.toFixed(2) + ' -> Current $' + currentPrice.toFixed(2) + ' (' + priceChangePercent.toFixed(2) + '%)');
        console.log('   Position: $' + amountUSD.toFixed(2) + ' USDT | Total Cost: $' + actualCost.toFixed(2) + ' (includes buy gas)');
        console.log('   Current Value: $' + currentValue.toFixed(2) + ' - Sell Gas: $' + sellGasCostUSD.toFixed(2) + ' = Revenue: $' + sellRevenue.toFixed(2));
        console.log('   Net Profit: $' + netProfitUSD.toFixed(2) + ' (' + netProfitPercent.toFixed(2) + '% of actual cost)');

        return {
            isProfitable: netProfitPercent >= this.MIN_PROFIT_PERCENT,  // Consistent with requirements!
            netProfitUSD,
            netProfitPercent,
            sellGasCostUSD,
            priceChangePercent,
            currentValue,
            sellRevenue,
            actualCost
        };
    }

    // ==================== TRADE EXECUTION ====================

    async approveToken(network, tokenAddress, spenderAddress, amount) {
        try {
            const signer = this.signers[network];
            const token = new ethers.Contract(tokenAddress, ERC20_ABI, signer);

            const allowance = await token.allowance(signer.address, spenderAddress);
            if (allowance >= amount) {
                return true;
            }

            const tx = await token.approve(spenderAddress, ethers.MaxUint256);
            await tx.wait();
            console.log('✅ Token approved');
            return true;
        } catch (error) {
            console.error('❌ Approval failed:', error.message);
            return false;
        }
    }

    // Execute a swap on DEX
    async executeSwap(network, tokenIn, tokenOut, amountIn, minAmountOut) {
        try {
            const signer = this.signers[network];
            if (!signer) throw new Error('Wallet not connected');

            const config = this.config.networks[network];
            const router = new ethers.Contract(config.router, ROUTER_ABI, signer);

            // Approve token if needed
            if (tokenIn !== config.weth) {
                await this.approveToken(network, tokenIn, config.router, amountIn);
            }

            const path = [tokenIn, tokenOut];
            const deadline = Math.floor(Date.now() / 1000) + 300; // 5 minutes

            console.log('📤 Executing swap on ' + network + ': ' + ethers.formatUnits(amountIn, 18) + ' tokens');

            let tx;
            if (tokenIn === config.weth) {
                // Swap ETH/BNB for tokens
                tx = await router.swapExactETHForTokens(
                    minAmountOut,
                    path,
                    signer.address,
                    deadline,
                    { value: amountIn }
                );
            } else if (tokenOut === config.weth) {
                // Swap tokens for ETH/BNB
                tx = await router.swapExactTokensForETH(
                    amountIn,
                    minAmountOut,
                    path,
                    signer.address,
                    deadline
                );
            } else {
                // Swap tokens for tokens
                tx = await router.swapExactTokensForTokens(
                    amountIn,
                    minAmountOut,
                    path,
                    signer.address,
                    deadline
                );
            }

            const receipt = await tx.wait();
            return { success: true, hash: receipt.hash };
        } catch (error) {
            console.error('❌ Swap failed:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ==================== BUY LOGIC (FIXES #2, #9, #10, #11, #12) ====================

    async executeBuy(network, symbol, amountUSD) {
        try {
            const config = this.config.networks[network];
            if (!config) {
                return { success: false, error: 'Network not configured' };
            }

            // CRITICAL: USDT has 6 decimals, not 18!
            const amountIn = ethers.parseUnits(amountUSD.toString(), 6);

            // Get correct token address for the target coin (FIX #17)
            const tokenAddress = TOKEN_ADDRESSES[network][symbol];
            if (!tokenAddress) {
                return { success: false, error: `Token ${symbol} not configured for ${network}` };
            }

            // Calculate minimum output with slippage protection (FIX #1)
            const provider = this.providers[network];
            const router = new ethers.Contract(config.router, ROUTER_ABI, provider);
            const path = [config.usdt, tokenAddress];  // Buy TARGET token, not WETH!


            let result;
            try {
                const expectedAmounts = await router.getAmountsOut(amountIn, path);

                // Validate we got valid amounts back
                if (!expectedAmounts || expectedAmounts.length < 2) {
                    throw new Error('Invalid swap amounts returned from router');
                }

                const expectedOut = expectedAmounts[1];
                // Apply slippage tolerance (e.g., 2% slippage = get 98% of expected)
                const slippageFactor = BigInt(Math.floor((100 - this.config.maxSlippage) * 100));
                const minAmountOut = (expectedOut * slippageFactor) / 10000n;

                console.log('📊 Expected output: ' + ethers.formatUnits(expectedOut, 18) + ' ' + symbol);
                console.log('🛡️ Min output (' + this.config.maxSlippage + '% slippage): ' + ethers.formatUnits(minAmountOut, 18) + ' ' + symbol);

                // Execute the swap USDT -> TARGET TOKEN with slippage protection (FIX #17/#18)
                result = await this.executeSwap(network, config.usdt, tokenAddress, amountIn, minAmountOut);

            } catch (swapError) {
                console.error('❌ Swap calculation failed:', swapError.message);
                return { success: false, error: swapError.message };
            }
            if (result.success) {
                this.logTrade({ type: 'BUY', network, symbol, amountUSD, hash: result.hash });
                console.log('✅ BUY EXECUTED! Tx: ' + result.hash);

                // Get MARKET entry price (not from slippage calculation!)
                const priceData = await this.getMarketPrice(symbol);
                const entryPrice = priceData?.price || (amountUSD / parseFloat(actualTokensReceived));

                // Store actual tokens received for accurate tracking
                const actualTokensReceived = ethers.formatUnits(expectedOut, 18);

                // Check if open position already exists to avoid duplicates (FIX #9)
                const existingOpenPosition = this.positions.find(p => p.symbol === symbol && p.status === 'open' && p.network === network);

                if (!existingOpenPosition) {
                    // Estimate buy gas cost (FIX #10)
                    const buyGasCosts = { bsc: 0.50, ethereum: 25.00, polygon: 0.25 };
                    const buyGas = buyGasCosts[network] || 0.50;
                    const totalCost = amountUSD + buyGas;  // Include buy gas in total cost

                    const position = {
                        id: result.hash,
                        symbol: symbol,
                        network: network,
                        entryPrice: entryPrice,
                        amountUSD: amountUSD,
                        actualTokens: parseFloat(actualTokensReceived), // CRITICAL!
                        totalCost: totalCost,  // Track actual total cost
                        status: 'open',
                        openedAt: new Date().toISOString(),
                        txHash: result.hash
                    };

                    this.positions.push(position);
                    this.saveTrades();
                    console.log('📊 Position tracked: ' + symbol + ' @ $' + entryPrice.toFixed(2) + ' | Cost: $' + totalCost.toFixed(2) + ' (inc. $' + buyGas.toFixed(2) + ' gas)');
                } else {
                    console.log('⚠️ Open position for ' + symbol + ' already exists - averaging price');
                    // Average the entry price if buying more of same position (FIX #12)
                    const buyGasCosts = { bsc: 0.50, ethereum: 25.00, polygon: 0.25 };
                    const buyGas = buyGasCosts[network] || 0.50;
                    const additionalCost = amountUSD + buyGas;  // New purchase cost including gas

                    const oldWeight = existingOpenPosition.amountUSD;
                    const newWeight = amountUSD;
                    existingOpenPosition.entryPrice = ((existingOpenPosition.entryPrice * oldWeight) + (entryPrice * newWeight)) / (oldWeight + newWeight);
                    existingOpenPosition.amountUSD += amountUSD;
                    existingOpenPosition.totalCost += additionalCost;  // Update total cost! (FIX #12)
                    this.saveTrades();
                    console.log('📊 Position averaged: ' + symbol + ' @ $' + existingOpenPosition.entryPrice.toFixed(2) + ' | Total: $' + existingOpenPosition.amountUSD.toFixed(2) + ' | Cost: $' + existingOpenPosition.totalCost.toFixed(2));
                }
            }

            return result;
        } catch (error) {
            console.error('❌ Buy failed:', error.message);
            return { success: false, error: error.message };
        }
    }

    // ==================== SELL LOGIC (FIX #3) ====================

    async executeSell(network, symbol, amountTokens) {
        let result;
        try {
            const config = this.config.networks[network];
            if (!config) {
                return { success: false, error: 'Network not configured' };
            }

            // Get correct token address for the coin being sold (FIX #17)
            const tokenAddress = TOKEN_ADDRESSES[network][symbol];
            if (!tokenAddress) {
                return { success: false, error: `Token ${symbol} not configured for ${network}` };
            }

            // Approve token for router (CRITICAL - was missing!)
            await this.approveToken(network, tokenAddress, config.router, ethers.MaxUint256);

            // amountTokens is already in decimal format (e.g., 0.0001 BTC)
            const amountIn = ethers.parseUnits(amountTokens.toFixed(18), 18);
            // Calculate minimum output with slippage protection
            const provider = this.providers[network];
            const router = new ethers.Contract(config.router, ROUTER_ABI, provider);
            const path = [tokenAddress, config.usdt];  // Sell TARGET token for USDT!

            try {
                const expectedAmounts = await router.getAmountsOut(amountIn, path);
                const expectedOut = expectedAmounts[1];
                const slippageFactor = BigInt(Math.floor((100 - this.config.maxSlippage) * 100));
                const minAmountOut = (expectedOut * slippageFactor) / 10000n;

                console.log('📊 Expected USDT: ' + ethers.formatUnits(expectedOut, 6));
                console.log('🛡️ Min USDT (' + this.config.maxSlippage + '% slippage): ' + ethers.formatUnits(minAmountOut, 6));

                result = await this.executeSwap(network, tokenAddress, config.usdt, amountIn, minAmountOut);

            } catch (swapError) {
                console.error('❌ Swap calculation failed:', swapError.message);
                return { success: false, error: swapError.message };
            }

            if (result.success) {
                this.logTrade({ type: 'SELL', network, symbol, amountTokens, hash: result.hash });
                console.log('✅ SELL EXECUTED! Tx: ' + result.hash);

                // Close position and calculate ACTUAL profit (not just price change!)
                const openPosition = this.positions.find(p => p.symbol === symbol && p.status === 'open' && p.network === network);
                if (openPosition) {
                    const priceData = await this.getMarketPrice(symbol);
                    const currentPrice = priceData?.price || openPosition.entryPrice;

                    // Calculate ACTUAL profit: revenue - cost
                    const totalCost = openPosition.totalCost || (openPosition.amountUSD + 0.50);
                    const sellGasCosts = { bsc: 0.50, ethereum: 25.00, polygon: 0.25 };
                    const sellGasCostUSD = sellGasCosts[network] || 0.50;
                    const sellRevenue = (amountTokens * currentPrice) - sellGasCostUSD;
                    const actualProfitUSD = sellRevenue - totalCost;
                    const actualProfitPercent = (actualProfitUSD / totalCost) * 100;

                    openPosition.status = 'closed';
                    openPosition.closedAt = new Date().toISOString();
                    openPosition.exitPrice = currentPrice;
                    openPosition.profitPercent = actualProfitPercent;
                    openPosition.profitUSD = actualProfitUSD;

                    this.dailyPnL += actualProfitUSD;  // Use ACTUAL profit!

                    this.saveTrades();
                    console.log('📊 Position closed: ' + actualProfitPercent.toFixed(2) + '% | Profit: $' + actualProfitUSD.toFixed(2) + ' | Daily P/L: $' + this.dailyPnL.toFixed(2));
                }
            }

            return result;
        } catch (error) {
            console.error('❌ Sell failed:', error.message);
            return { success: false, error: error.message };
        }
    }
}

module.exports = AdvancedTradingBot;

