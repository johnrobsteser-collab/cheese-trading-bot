/**
 * Support/Resistance Agent - Key Price Level Detection
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class SupportResistanceAgent {
    constructor() {
        this.lookback = 50;
        this.touchThreshold = 0.02; // 2% proximity to level
    }

    // Find support and resistance levels
    findLevels(candlesticks) {
        const highs = candlesticks.map(c => c.high || c.close || c);
        const lows = candlesticks.map(c => c.low || c.close || c);

        // Find local maxima (resistance) and minima (support)
        const resistanceLevels = [];
        const supportLevels = [];

        for (let i = 2; i < highs.length - 2; i++) {
            // Local maximum
            if (highs[i] > highs[i - 1] && highs[i] > highs[i - 2] &&
                highs[i] > highs[i + 1] && highs[i] > highs[i + 2]) {
                resistanceLevels.push(highs[i]);
            }
            // Local minimum
            if (lows[i] < lows[i - 1] && lows[i] < lows[i - 2] &&
                lows[i] < lows[i + 1] && lows[i] < lows[i + 2]) {
                supportLevels.push(lows[i]);
            }
        }

        // Cluster nearby levels
        const clusterLevels = (levels) => {
            if (levels.length === 0) return [];
            levels.sort((a, b) => a - b);
            const clustered = [levels[0]];
            for (let i = 1; i < levels.length; i++) {
                const last = clustered[clustered.length - 1];
                if (Math.abs(levels[i] - last) / last < 0.02) {
                    clustered[clustered.length - 1] = (last + levels[i]) / 2;
                } else {
                    clustered.push(levels[i]);
                }
            }
            return clustered;
        };

        return {
            support: clusterLevels(supportLevels),
            resistance: clusterLevels(resistanceLevels)
        };
    }

    // Analyze price relative to support/resistance
    async analyze(candlesticks) {
        if (candlesticks.length < 10) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data' };
        }

        const currentPrice = candlesticks[candlesticks.length - 1].close ||
            candlesticks[candlesticks.length - 1];
        const levels = this.findLevels(candlesticks);

        // Find nearest support and resistance
        const nearestSupport = levels.support.length > 0 ?
            levels.support.reduce((a, b) =>
                Math.abs(b - currentPrice) < Math.abs(a - currentPrice) && b < currentPrice ? b : a
                , levels.support[0]) : null;

        const nearestResistance = levels.resistance.length > 0 ?
            levels.resistance.reduce((a, b) =>
                Math.abs(b - currentPrice) < Math.abs(a - currentPrice) && b > currentPrice ? b : a
                , levels.resistance[0]) : null;

        let signal = 'hold';
        let confidence = 0.5;
        let reason = '';

        // Price at support = potential buy
        if (nearestSupport && Math.abs(currentPrice - nearestSupport) / nearestSupport < this.touchThreshold) {
            signal = 'buy';
            confidence = 0.7;
            reason = `Price at support level $${nearestSupport.toFixed(2)}`;
        }
        // Price at resistance = potential sell
        else if (nearestResistance && Math.abs(currentPrice - nearestResistance) / nearestResistance < this.touchThreshold) {
            signal = 'sell';
            confidence = 0.7;
            reason = `Price at resistance level $${nearestResistance.toFixed(2)}`;
        } else {
            const supportDist = nearestSupport ? ((currentPrice - nearestSupport) / currentPrice * 100).toFixed(1) : 'N/A';
            const resistDist = nearestResistance ? ((nearestResistance - currentPrice) / currentPrice * 100).toFixed(1) : 'N/A';
            reason = `Support: ${supportDist}% away, Resistance: ${resistDist}% away`;
        }

        return {
            signal,
            confidence,
            levels,
            nearestSupport,
            nearestResistance,
            currentPrice,
            reason
        };
    }
}

module.exports = SupportResistanceAgent;
