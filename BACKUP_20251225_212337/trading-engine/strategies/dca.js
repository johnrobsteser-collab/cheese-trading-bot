/**
 * DCA (Dollar Cost Averaging) Strategy
 * Buy fixed amounts at regular intervals
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class DCAStrategy {
    constructor(config = {}) {
        this.name = 'DCA (Dollar Cost Average)';

        this.config = {
            // Trading settings
            token: config.token || 'BNB',
            network: config.network || 'bsc',

            // DCA settings
            amount: config.amount || 50,           // USD per purchase
            interval: config.interval || 3600000,  // 1 hour in ms (default)

            // State
            active: true,
            ...config
        };

        this.lastBuyTime = 0;
        this.purchases = [];
        this.totalInvested = 0;
        this.totalTokens = 0;
    }

    // Main execution loop
    async execute(bot) {
        if (!this.config.active) return;

        const now = Date.now();

        // Check if it's time for next purchase
        if (now - this.lastBuyTime < this.config.interval) {
            return; // Not yet time
        }

        const connector = bot.connectors[this.config.network];
        if (!connector) return;

        try {
            console.log(`📅 [DCA] Time to buy $${this.config.amount} of ${this.config.token}`);

            const currentPrice = await connector.getPrice(this.config.token);
            if (!currentPrice) {
                console.log('⚠️ [DCA] Could not get price, skipping');
                return;
            }

            // Execute buy
            const result = await bot.executeTrade(
                this.config.network,
                'buy',
                this.config.token,
                this.config.amount
            );

            if (result.success) {
                this.lastBuyTime = now;
                this.totalInvested += this.config.amount;
                this.totalTokens += result.amountOut;

                this.purchases.push({
                    timestamp: new Date(),
                    price: currentPrice,
                    amountUSD: this.config.amount,
                    amountTokens: result.amountOut,
                    hash: result.hash
                });

                const avgPrice = this.totalInvested / this.totalTokens;
                console.log(`✅ [DCA] Bought ${result.amountOut.toFixed(4)} ${this.config.token} @ $${currentPrice.toFixed(2)}`);
                console.log(`📊 [DCA] Total: ${this.totalTokens.toFixed(4)} ${this.config.token}, Avg: $${avgPrice.toFixed(2)}`);
            }
        } catch (error) {
            console.error(`DCA error: ${error.message}`);
        }
    }

    // Get strategy status
    getStatus() {
        const avgPrice = this.totalTokens > 0 ? this.totalInvested / this.totalTokens : 0;

        return {
            name: this.name,
            token: this.config.token,
            network: this.config.network,
            amountPerBuy: `$${this.config.amount}`,
            interval: this.formatInterval(this.config.interval),
            totalInvested: `$${this.totalInvested.toFixed(2)}`,
            totalTokens: this.totalTokens.toFixed(4),
            averagePrice: `$${avgPrice.toFixed(2)}`,
            purchases: this.purchases.length,
            active: this.config.active,
            nextBuyIn: this.getNextBuyTime()
        };
    }

    // Format interval for display
    formatInterval(ms) {
        const hours = ms / 3600000;
        if (hours >= 24) return `${(hours / 24).toFixed(0)} day(s)`;
        if (hours >= 1) return `${hours.toFixed(0)} hour(s)`;
        return `${(ms / 60000).toFixed(0)} minute(s)`;
    }

    // Get time until next buy
    getNextBuyTime() {
        const elapsed = Date.now() - this.lastBuyTime;
        const remaining = this.config.interval - elapsed;
        if (remaining <= 0) return 'Now';
        return this.formatInterval(remaining);
    }

    // Set custom interval
    setInterval(minutes) {
        this.config.interval = minutes * 60 * 1000;
    }

    // Start/stop
    start() { this.config.active = true; }
    stop() { this.config.active = false; }
}

module.exports = DCAStrategy;
