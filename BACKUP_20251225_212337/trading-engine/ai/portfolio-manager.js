/**
 * CHEESE Trading Bot - Autonomous Portfolio Manager
 * Self-managing portfolio that rebalances and optimizes 24/7
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const fetch = globalThis.fetch || require('node-fetch');
const fs = require('fs');
const path = require('path');

class AutonomousPortfolioManager {
    constructor(config = {}) {
        this.config = {
            targetAllocation: config.targetAllocation || {
                'USDT': 0.40,   // 40% stable
                'BNB': 0.25,    // 25% BNB
                'ETH': 0.20,    // 20% ETH
                'BTC': 0.15     // 15% BTC
            },
            rebalanceThreshold: config.rebalanceThreshold || 5, // 5% deviation triggers rebalance
            minTradeSize: config.minTradeSize || 10,            // $10 minimum trade
            maxTradeSize: config.maxTradeSize || 500,           // $500 maximum trade
            checkInterval: config.checkInterval || 3600000,      // Check every hour
            ...config
        };

        this.portfolio = {};
        this.totalValue = 0;
        this.lastRebalance = null;
        this.isRunning = false;
        this.rebalanceHistory = [];

        console.log('📊 Autonomous Portfolio Manager initialized');
    }

    // Get current portfolio holdings
    async fetchPortfolio(signer, network) {
        const assets = {};

        try {
            // Get native token balance (BNB/ETH/MATIC)
            const nativeBalance = await signer.provider.getBalance(signer.address);
            const nativeSymbol = network === 'bsc' ? 'BNB' :
                network === 'ethereum' ? 'ETH' : 'MATIC';

            assets[nativeSymbol] = {
                balance: parseFloat(nativeBalance.toString()) / 1e18,
                usdValue: 0 // Will fetch price
            };

            // Common token addresses by network
            const tokens = {
                bsc: {
                    'USDT': '0x55d398326f99059fF775485246999027B3197955',
                    'BTCB': '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',
                    'ETH': '0x2170Ed0880ac9A755fd29B2688956BD959F933F8'
                }
            };

            // Get ERC20 token balances
            const ERC20_ABI = [
                'function balanceOf(address) view returns (uint256)',
                'function decimals() view returns (uint8)'
            ];

            const tokenList = tokens[network] || {};
            for (const [symbol, address] of Object.entries(tokenList)) {
                try {
                    const contract = new (require('ethers')).Contract(address, ERC20_ABI, signer);
                    const balance = await contract.balanceOf(signer.address);
                    const decimals = await contract.decimals();

                    if (balance > 0n) {
                        assets[symbol] = {
                            balance: parseFloat(balance.toString()) / Math.pow(10, decimals),
                            address,
                            usdValue: 0
                        };
                    }
                } catch (e) {
                    // Token not found or no balance
                }
            }

            // Fetch USD prices
            await this.fetchPrices(assets);

            this.portfolio = assets;
            this.calculateTotalValue();

            return assets;
        } catch (error) {
            console.error('Portfolio fetch error:', error.message);
            return {};
        }
    }

    // Fetch current prices from Binance
    async fetchPrices(assets) {
        for (const symbol of Object.keys(assets)) {
            try {
                if (symbol === 'USDT') {
                    assets[symbol].price = 1;
                    assets[symbol].usdValue = assets[symbol].balance;
                    continue;
                }

                const response = await fetch(
                    `https://api.binance.com/api/v3/ticker/price?symbol=${symbol}USDT`
                );
                const data = await response.json();

                if (data.price) {
                    assets[symbol].price = parseFloat(data.price);
                    assets[symbol].usdValue = assets[symbol].balance * assets[symbol].price;
                }
            } catch (e) {
                // Use fallback price
                assets[symbol].price = 0;
                assets[symbol].usdValue = 0;
            }
        }
    }

    // Calculate total portfolio value
    calculateTotalValue() {
        this.totalValue = Object.values(this.portfolio).reduce(
            (sum, asset) => sum + (asset.usdValue || 0), 0
        );
        return this.totalValue;
    }

    // Calculate current allocation vs target
    analyzeAllocation() {
        const analysis = {
            total: this.totalValue,
            current: {},
            target: this.config.targetAllocation,
            deviations: {},
            needsRebalance: false,
            trades: []
        };

        // Calculate current allocation percentages
        for (const [symbol, asset] of Object.entries(this.portfolio)) {
            analysis.current[symbol] = this.totalValue > 0
                ? (asset.usdValue / this.totalValue) * 100
                : 0;
        }

        // Calculate deviations from target
        for (const [symbol, targetPercent] of Object.entries(this.config.targetAllocation)) {
            const currentPercent = analysis.current[symbol] || 0;
            const deviation = currentPercent - (targetPercent * 100);
            analysis.deviations[symbol] = deviation;

            if (Math.abs(deviation) > this.config.rebalanceThreshold) {
                analysis.needsRebalance = true;

                const targetValue = this.totalValue * targetPercent;
                const currentValue = this.portfolio[symbol]?.usdValue || 0;
                const difference = targetValue - currentValue;

                if (Math.abs(difference) >= this.config.minTradeSize) {
                    analysis.trades.push({
                        symbol,
                        action: difference > 0 ? 'BUY' : 'SELL',
                        amount: Math.min(Math.abs(difference), this.config.maxTradeSize),
                        reason: `${deviation > 0 ? 'Overweight' : 'Underweight'} by ${Math.abs(deviation).toFixed(1)}%`
                    });
                }
            }
        }

        return analysis;
    }

    // Generate rebalance recommendations
    getRebalanceRecommendations() {
        const analysis = this.analyzeAllocation();

        console.log('\n📊 Portfolio Analysis:');
        console.log(`   Total Value: $${this.totalValue.toFixed(2)}`);
        console.log('\n   Current Allocation:');

        for (const [symbol, percent] of Object.entries(analysis.current)) {
            const target = (this.config.targetAllocation[symbol] || 0) * 100;
            const deviation = analysis.deviations[symbol] || 0;
            const status = Math.abs(deviation) > this.config.rebalanceThreshold
                ? (deviation > 0 ? '📈 OVERWEIGHT' : '📉 UNDERWEIGHT')
                : '✅ ON TARGET';

            console.log(`   ${symbol}: ${percent.toFixed(1)}% (target: ${target}%) ${status}`);
        }

        if (analysis.needsRebalance) {
            console.log('\n   🔄 Recommended Trades:');
            for (const trade of analysis.trades) {
                console.log(`   ${trade.action} $${trade.amount.toFixed(2)} ${trade.symbol} - ${trade.reason}`);
            }
        } else {
            console.log('\n   ✅ Portfolio is balanced');
        }

        return analysis;
    }

    // Execute automatic rebalancing
    async executeRebalance(tradingBot) {
        const analysis = this.analyzeAllocation();

        if (!analysis.needsRebalance) {
            console.log('Portfolio already balanced');
            return { executed: false, reason: 'Already balanced' };
        }

        const results = [];

        for (const trade of analysis.trades) {
            console.log(`\n🔄 Executing: ${trade.action} $${trade.amount.toFixed(2)} ${trade.symbol}`);

            try {
                let result;
                if (trade.action === 'BUY') {
                    result = await tradingBot.executeBuy('bsc', trade.symbol, trade.amount);
                } else {
                    // For sells, calculate token amount based on price
                    const tokenAmount = trade.amount / (this.portfolio[trade.symbol]?.price || 1);
                    result = await tradingBot.executeSell('bsc', trade.symbol, tokenAmount);
                }

                results.push({ ...trade, result });
            } catch (error) {
                results.push({ ...trade, error: error.message });
            }
        }

        this.lastRebalance = new Date().toISOString();
        this.rebalanceHistory.push({
            timestamp: this.lastRebalance,
            trades: results
        });

        // Save history
        this.saveHistory();

        return {
            executed: true,
            trades: results,
            timestamp: this.lastRebalance
        };
    }

    // Save rebalance history
    saveHistory() {
        const dataPath = path.join(__dirname, '../data');
        if (!fs.existsSync(dataPath)) {
            fs.mkdirSync(dataPath, { recursive: true });
        }

        fs.writeFileSync(
            path.join(dataPath, 'rebalance-history.json'),
            JSON.stringify(this.rebalanceHistory.slice(-100), null, 2)
        );
    }

    // Get portfolio summary
    getSummary() {
        return {
            totalValue: this.totalValue,
            holdings: Object.entries(this.portfolio).map(([symbol, data]) => ({
                symbol,
                balance: data.balance,
                usdValue: data.usdValue,
                allocation: this.totalValue > 0 ? (data.usdValue / this.totalValue * 100).toFixed(1) + '%' : '0%'
            })),
            targetAllocation: this.config.targetAllocation,
            lastRebalance: this.lastRebalance
        };
    }
}

module.exports = AutonomousPortfolioManager;
