/**
 * Arbitrage Strategy
 * Profit from price differences between DEXes
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class ArbitrageStrategy {
    constructor(config = {}) {
        this.name = 'Cross-DEX Arbitrage';

        this.config = {
            // Tokens to monitor for arbitrage
            tokens: config.tokens || ['BNB', 'ETH', 'MATIC'],

            // Minimum profit threshold (percentage)
            minProfitPercent: config.minProfitPercent || 1.0,  // 1% minimum

            // Trade size
            tradeSize: config.tradeSize || 100,  // USD per trade

            // Networks to compare
            networks: config.networks || ['bsc', 'ethereum', 'polygon'],

            // State
            active: true,
            ...config
        };

        this.opportunities = [];
        this.executedArbs = [];
        this.totalProfit = 0;
    }

    // Main execution loop
    async execute(bot) {
        if (!this.config.active) return;

        // Check for arbitrage opportunities
        for (const token of this.config.tokens) {
            await this.checkArbitrage(bot, token);
        }
    }

    // Check for arbitrage opportunity on a token
    async checkArbitrage(bot, token) {
        try {
            // Get prices from all networks
            const prices = {};
            for (const network of this.config.networks) {
                const connector = bot.connectors[network];
                if (connector) {
                    const price = await connector.getPrice(token);
                    if (price) prices[network] = price;
                }
            }

            // Find lowest and highest prices
            let lowest = { network: null, price: Infinity };
            let highest = { network: null, price: 0 };

            for (const [network, price] of Object.entries(prices)) {
                if (price < lowest.price) lowest = { network, price };
                if (price > highest.price) highest = { network, price };
            }

            // Calculate potential profit
            if (lowest.network && highest.network && lowest.network !== highest.network) {
                const spread = ((highest.price - lowest.price) / lowest.price) * 100;

                if (spread >= this.config.minProfitPercent) {
                    const opportunity = {
                        token,
                        buyNetwork: lowest.network,
                        buyPrice: lowest.price,
                        sellNetwork: highest.network,
                        sellPrice: highest.price,
                        spreadPercent: spread,
                        potentialProfit: (spread / 100) * this.config.tradeSize,
                        timestamp: new Date()
                    };

                    console.log(`🔔 [Arb] Found opportunity: ${token}`);
                    console.log(`   Buy on ${lowest.network} @ $${lowest.price.toFixed(2)}`);
                    console.log(`   Sell on ${highest.network} @ $${highest.price.toFixed(2)}`);
                    console.log(`   Spread: ${spread.toFixed(2)}% | Profit: $${opportunity.potentialProfit.toFixed(2)}`);

                    this.opportunities.push(opportunity);

                    // Execute arbitrage
                    await this.executeArbitrage(bot, opportunity);
                }
            }
        } catch (error) {
            console.error(`Arbitrage check error for ${token}:`, error.message);
        }
    }

    // Execute arbitrage trade
    async executeArbitrage(bot, opportunity) {
        try {
            console.log(`⚡ [Arb] Executing arbitrage for ${opportunity.token}...`);

            // Step 1: Buy on cheaper network
            const buyResult = await bot.executeTrade(
                opportunity.buyNetwork,
                'buy',
                opportunity.token,
                this.config.tradeSize
            );

            if (!buyResult.success) {
                console.log('❌ [Arb] Buy failed, aborting');
                return;
            }

            console.log(`✅ [Arb] Bought ${buyResult.amountOut.toFixed(4)} ${opportunity.token} on ${opportunity.buyNetwork}`);

            // Note: In real scenario, would need to bridge tokens between chains
            // For now, assume we have inventory on all chains

            // Step 2: Sell on higher-priced network
            const sellResult = await bot.executeTrade(
                opportunity.sellNetwork,
                'sell',
                opportunity.token,
                buyResult.amountOut
            );

            if (!sellResult.success) {
                console.log('⚠️ [Arb] Sell failed, holding position');
                return;
            }

            const profit = sellResult.amountOut - this.config.tradeSize;
            this.totalProfit += profit;

            this.executedArbs.push({
                ...opportunity,
                buyAmount: buyResult.amountOut,
                sellAmount: sellResult.amountOut,
                actualProfit: profit,
                buyHash: buyResult.hash,
                sellHash: sellResult.hash
            });

            console.log(`💰 [Arb] Completed! Profit: $${profit.toFixed(2)}`);
            console.log(`📊 [Arb] Total Profit: $${this.totalProfit.toFixed(2)}`);
        } catch (error) {
            console.error(`Arbitrage execution error: ${error.message}`);
        }
    }

    // Get strategy status
    getStatus() {
        const recentOpportunities = this.opportunities.slice(-10);

        return {
            name: this.name,
            tokens: this.config.tokens,
            networks: this.config.networks,
            minProfitThreshold: `${this.config.minProfitPercent}%`,
            tradeSize: `$${this.config.tradeSize}`,
            opportunitiesFound: this.opportunities.length,
            tradesExecuted: this.executedArbs.length,
            totalProfit: `$${this.totalProfit.toFixed(2)}`,
            recentOpportunities,
            active: this.config.active
        };
    }

    // Start/stop
    start() { this.config.active = true; }
    stop() { this.config.active = false; }
}

module.exports = ArbitrageStrategy;
