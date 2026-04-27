/**
 * Grid Trading Strategy
 * Buy and sell at fixed price intervals
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class GridStrategy {
    constructor(config = {}) {
        this.name = 'Grid Trading';

        this.config = {
            // Trading pair
            token: config.token || 'BNB',
            network: config.network || 'bsc',

            // Grid settings
            lowerPrice: config.lowerPrice || 200,    // Bottom of grid
            upperPrice: config.upperPrice || 300,    // Top of grid
            gridLevels: config.gridLevels || 10,     // Number of grid lines
            orderSize: config.orderSize || 50,       // USD per order

            // State
            active: true,
            ...config
        };

        // Calculate grid prices
        this.gridPrices = this.calculateGridPrices();
        this.openOrders = []; // Track open orders
        this.completedTrades = [];
    }

    // Calculate grid price levels
    calculateGridPrices() {
        const prices = [];
        const step = (this.config.upperPrice - this.config.lowerPrice) / this.config.gridLevels;

        for (let i = 0; i <= this.config.gridLevels; i++) {
            prices.push(this.config.lowerPrice + (step * i));
        }

        return prices;
    }

    // Main execution loop
    async execute(bot) {
        if (!this.config.active) return;

        const connector = bot.connectors[this.config.network];
        if (!connector) return;

        try {
            // Get current price
            const currentPrice = await connector.getPrice(this.config.token);
            if (!currentPrice) return;

            console.log(`📊 [Grid] ${this.config.token} Price: $${currentPrice.toFixed(2)}`);

            // Check each grid level
            for (let i = 0; i < this.gridPrices.length; i++) {
                const gridPrice = this.gridPrices[i];

                // Check for buy opportunity (price dropped to grid level)
                if (currentPrice <= gridPrice && !this.hasOrderAtLevel(i, 'buy')) {
                    await this.placeBuyOrder(bot, i, gridPrice);
                }

                // Check for sell opportunity (price rose above grid level)
                if (currentPrice >= gridPrice && this.hasFilledBuyAtLevel(i)) {
                    await this.placeSellOrder(bot, i, gridPrice);
                }
            }
        } catch (error) {
            console.error(`Grid strategy error: ${error.message}`);
        }
    }

    // Check if we have an order at this grid level
    hasOrderAtLevel(level, type) {
        return this.openOrders.some(o => o.level === level && o.type === type);
    }

    // Check if we have a filled buy at this level (ready to sell)
    hasFilledBuyAtLevel(level) {
        return this.completedTrades.some(t => t.level === level && t.type === 'buy' && !t.sold);
    }

    // Place buy order
    async placeBuyOrder(bot, level, price) {
        console.log(`🟢 [Grid] Buy order at $${price.toFixed(2)} (Level ${level})`);

        try {
            const result = await bot.executeTrade(
                this.config.network,
                'buy',
                this.config.token,
                this.config.orderSize
            );

            if (result.success) {
                this.completedTrades.push({
                    level,
                    type: 'buy',
                    price,
                    amount: result.amountOut,
                    sold: false,
                    timestamp: new Date()
                });
            }
        } catch (error) {
            console.error(`Grid buy failed: ${error.message}`);
        }
    }

    // Place sell order
    async placeSellOrder(bot, level, price) {
        const buyTrade = this.completedTrades.find(t => t.level === level && t.type === 'buy' && !t.sold);
        if (!buyTrade) return;

        console.log(`🔴 [Grid] Sell order at $${price.toFixed(2)} (Level ${level})`);

        try {
            const result = await bot.executeTrade(
                this.config.network,
                'sell',
                this.config.token,
                buyTrade.amount
            );

            if (result.success) {
                buyTrade.sold = true;

                const profit = result.amountOut - this.config.orderSize;
                console.log(`💰 [Grid] Profit: $${profit.toFixed(2)}`);
            }
        } catch (error) {
            console.error(`Grid sell failed: ${error.message}`);
        }
    }

    // Get strategy status
    getStatus() {
        const totalBuys = this.completedTrades.filter(t => t.type === 'buy').length;
        const totalSells = this.completedTrades.filter(t => t.sold).length;

        return {
            name: this.name,
            token: this.config.token,
            network: this.config.network,
            gridLevels: this.config.gridLevels,
            priceRange: `$${this.config.lowerPrice} - $${this.config.upperPrice}`,
            totalBuys,
            totalSells,
            active: this.config.active
        };
    }

    // Start/stop
    start() { this.config.active = true; }
    stop() { this.config.active = false; }
}

module.exports = GridStrategy;
