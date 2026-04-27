/**
 * Trend Agent - Multi-Timeframe Trend Detection
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class TrendAgent {
    constructor() {
        this.shortMA = 10;
        this.mediumMA = 25;
        this.longMA = 50;
    }

    // Calculate Simple Moving Average
    calculateSMA(prices, period) {
        if (prices.length < period) return prices[prices.length - 1] || 0;
        const slice = prices.slice(-period);
        return slice.reduce((a, b) => a + b, 0) / period;
    }

    // Determine trend direction
    getTrendDirection(prices) {
        const shortMA = this.calculateSMA(prices, this.shortMA);
        const mediumMA = this.calculateSMA(prices, this.mediumMA);
        const longMA = this.calculateSMA(prices, this.longMA);
        const currentPrice = prices[prices.length - 1];

        // Strong uptrend: price > short > medium > long
        if (currentPrice > shortMA && shortMA > mediumMA && mediumMA > longMA) {
            return { direction: 'strong_up', strength: 1.0 };
        }
        // Uptrend: short > medium
        if (shortMA > mediumMA && currentPrice > shortMA) {
            return { direction: 'up', strength: 0.7 };
        }
        // Strong downtrend: price < short < medium < long
        if (currentPrice < shortMA && shortMA < mediumMA && mediumMA < longMA) {
            return { direction: 'strong_down', strength: 1.0 };
        }
        // Downtrend: short < medium
        if (shortMA < mediumMA && currentPrice < shortMA) {
            return { direction: 'down', strength: 0.7 };
        }
        // Sideways/consolidation
        return { direction: 'sideways', strength: 0.3 };
    }

    // Analyze trend
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);

        if (prices.length < this.longMA) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data for trend analysis' };
        }

        const trend = this.getTrendDirection(prices);
        const shortMA = this.calculateSMA(prices, this.shortMA);
        const mediumMA = this.calculateSMA(prices, this.mediumMA);
        const longMA = this.calculateSMA(prices, this.longMA);

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        switch (trend.direction) {
            case 'strong_up':
                signal = 'buy';
                confidence = 0.85;
                reason = 'Strong uptrend (all MAs aligned bullish)';
                break;
            case 'up':
                signal = 'buy';
                confidence = 0.7;
                reason = 'Uptrend (short MA above medium MA)';
                break;
            case 'strong_down':
                signal = 'sell';
                confidence = 0.85;
                reason = 'Strong downtrend (all MAs aligned bearish)';
                break;
            case 'down':
                signal = 'sell';
                confidence = 0.7;
                reason = 'Downtrend (short MA below medium MA)';
                break;
            default:
                reason = 'Sideways/consolidation - no clear trend';
        }

        return {
            signal,
            confidence,
            trend: trend.direction,
            trendStrength: trend.strength,
            movingAverages: { short: shortMA, medium: mediumMA, long: longMA },
            reason
        };
    }
}

module.exports = TrendAgent;
