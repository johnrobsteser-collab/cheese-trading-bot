/**
 * ╔════════════════════════════════════════════════════════════════════════╗
 * ║  ANTIGRAVITY × ROBERT TERRE - MARKET MAKER BOT                          ║
 * ║  Provide liquidity & profit from the bid-ask spread                     ║
 * ╚════════════════════════════════════════════════════════════════════════╝
 * 
 * Acts as a market maker on DEXes
 * Places orders on both sides, profits from spread
 * Dynamic spread adjustment based on volatility
 * 
 * Authors: Antigravity AI × Robert Terre
 * © 2025 All Rights Reserved
 */

const { ethers } = require('ethers');

class MarketMakerBot {
    constructor(config = {}) {
        this.config = {
            baseSpread: config.baseSpread || 0.3, // 0.3% base spread
            minSpread: config.minSpread || 0.1,
            maxSpread: config.maxSpread || 2.0,
            inventoryTarget: config.inventoryTarget || 0.5, // 50% target
            maxInventorySkew: config.maxInventorySkew || 0.3, // 30% max skew
            orderSize: config.orderSize || 100, // Base order size in USD
            updateInterval: config.updateInterval || 10000, // 10 seconds
            ...config
        };

        this.state = {
            isRunning: false,
            currentSpread: this.config.baseSpread,
            inventory: { base: 0, quote: 0 },
            openOrders: [],
            fills: [],
            pnl: 0
        };

        console.log('📊 Market Maker Bot initialized');
        console.log(`   Base spread: ${this.config.baseSpread}%`);
    }

    // ═══════════════════════════════════════════════════════════════
    // MARKET MAKING LOGIC
    // ═══════════════════════════════════════════════════════════════

    // Calculate optimal spread based on market conditions
    calculateOptimalSpread(volatility, inventoryRatio) {
        let spread = this.config.baseSpread;

        // Increase spread during high volatility
        spread += volatility * 0.5;

        // Adjust spread based on inventory skew
        const skew = Math.abs(inventoryRatio - this.config.inventoryTarget);
        if (skew > 0.1) {
            spread += skew * 1.0; // Add 1% per 10% skew
        }

        // Clamp to min/max
        spread = Math.max(this.config.minSpread,
            Math.min(this.config.maxSpread, spread));

        return spread;
    }

    // Calculate bid and ask prices
    calculateQuotes(midPrice, spread, inventoryRatio) {
        // Skew quotes based on inventory
        const inventoryAdjustment = (inventoryRatio - this.config.inventoryTarget) * spread;

        const halfSpread = spread / 2 / 100;

        // If too much base token, reduce ask (encourage selling)
        // If too little base token, reduce bid (encourage buying)
        const bidPrice = midPrice * (1 - halfSpread + inventoryAdjustment / 100);
        const askPrice = midPrice * (1 + halfSpread + inventoryAdjustment / 100);

        return {
            bid: bidPrice,
            ask: askPrice,
            spread: ((askPrice - bidPrice) / midPrice * 100).toFixed(3) + '%'
        };
    }

    // Generate market making orders
    async generateOrders(midPrice, volatility) {
        const totalValue = this.state.inventory.base * midPrice + this.state.inventory.quote;
        const inventoryRatio = totalValue > 0
            ? (this.state.inventory.base * midPrice) / totalValue
            : 0.5;

        this.state.currentSpread = this.calculateOptimalSpread(volatility, inventoryRatio);
        const quotes = this.calculateQuotes(midPrice, this.state.currentSpread, inventoryRatio);

        // Calculate order sizes (reduce size if inventory skewed)
        const skewPenalty = 1 - Math.abs(inventoryRatio - 0.5) * 2;
        const bidSize = this.config.orderSize * skewPenalty * (inventoryRatio < 0.5 ? 1.2 : 0.8);
        const askSize = this.config.orderSize * skewPenalty * (inventoryRatio > 0.5 ? 1.2 : 0.8);

        return {
            bid: {
                side: 'buy',
                price: quotes.bid,
                size: bidSize / quotes.bid,
                sizeUSD: bidSize
            },
            ask: {
                side: 'sell',
                price: quotes.ask,
                size: askSize / quotes.ask,
                sizeUSD: askSize
            },
            spread: quotes.spread,
            midPrice,
            inventoryRatio: (inventoryRatio * 100).toFixed(1) + '%'
        };
    }

    // ═══════════════════════════════════════════════════════════════
    // ORDER MANAGEMENT
    // ═══════════════════════════════════════════════════════════════

    // Place limit orders on DEX (via limit order protocol)
    async placeOrders(orders, signer, router) {
        console.log(`\n📊 Placing market making orders...`);
        console.log(`   Bid: ${orders.bid.price.toFixed(4)} (${orders.bid.sizeUSD.toFixed(2)} USD)`);
        console.log(`   Ask: ${orders.ask.price.toFixed(4)} (${orders.ask.sizeUSD.toFixed(2)} USD)`);
        console.log(`   Spread: ${orders.spread}`);

        // In production, use 1inch Limit Order Protocol or similar
        // This demonstrates the logic

        this.state.openOrders = [orders.bid, orders.ask];

        return {
            success: true,
            orders: this.state.openOrders,
            message: 'Orders placed (simulation mode)'
        };
    }

    // Handle order fill
    handleFill(fill) {
        console.log(`   ✅ Fill: ${fill.side} ${fill.size} @ ${fill.price}`);

        // Update inventory
        if (fill.side === 'buy') {
            this.state.inventory.base += fill.size;
            this.state.inventory.quote -= fill.size * fill.price;
        } else {
            this.state.inventory.base -= fill.size;
            this.state.inventory.quote += fill.size * fill.price;
        }

        // Calculate PnL from spread capture
        const spreadCapture = fill.size * fill.price * (this.state.currentSpread / 100 / 2);
        this.state.pnl += spreadCapture;

        this.state.fills.push({
            ...fill,
            pnl: spreadCapture,
            timestamp: Date.now()
        });

        console.log(`   💰 Spread captured: $${spreadCapture.toFixed(4)}`);
    }

    // ═══════════════════════════════════════════════════════════════
    // MAIN LOOP
    // ═══════════════════════════════════════════════════════════════

    // Start market making
    async start(pair, getPrice, signer, router) {
        console.log(`\n📊 Starting Market Maker for ${pair}...`);
        this.state.isRunning = true;

        const loop = async () => {
            if (!this.state.isRunning) return;

            try {
                // Get current mid price
                const midPrice = await getPrice();

                // Estimate volatility (simplified)
                const volatility = Math.random() * 2; // Would use real vol calculation

                // Generate quotes
                const orders = await this.generateOrders(midPrice, volatility);

                // Place/update orders
                await this.placeOrders(orders, signer, router);

                // Simulate random fills
                if (Math.random() > 0.7) {
                    const side = Math.random() > 0.5 ? 'buy' : 'sell';
                    this.handleFill({
                        side,
                        price: side === 'buy' ? orders.bid.price : orders.ask.price,
                        size: (side === 'buy' ? orders.bid.size : orders.ask.size) * Math.random()
                    });
                }

            } catch (error) {
                console.error('Market maker error:', error.message);
            }
        };

        // Run immediately and then on interval
        await loop();
        this.loopInterval = setInterval(loop, this.config.updateInterval);

        return { success: true, message: 'Market maker started' };
    }

    // Stop market making
    stop() {
        this.state.isRunning = false;
        if (this.loopInterval) {
            clearInterval(this.loopInterval);
        }
        console.log('📊 Market maker stopped');
        return this.getStats();
    }

    // Get market maker statistics
    getStats() {
        return {
            isRunning: this.state.isRunning,
            currentSpread: this.state.currentSpread.toFixed(3) + '%',
            inventory: this.state.inventory,
            totalFills: this.state.fills.length,
            totalPnL: this.state.pnl.toFixed(4) + ' USD',
            recentFills: this.state.fills.slice(-10)
        };
    }
}

module.exports = MarketMakerBot;
