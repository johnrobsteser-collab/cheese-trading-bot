/**
 * Pattern Recognition Agent - Chart Pattern Detection
 * Part of the 18-Agent AI Trading System
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class PatternAgent {
    constructor() {
        this.patterns = [];
    }

    // Detect Double Bottom pattern (bullish)
    detectDoubleBottom(prices) {
        if (prices.length < 20) return null;

        const recent = prices.slice(-20);
        const min1Idx = recent.indexOf(Math.min(...recent.slice(0, 10)));
        const min2Idx = 10 + recent.slice(10).indexOf(Math.min(...recent.slice(10)));

        const min1 = recent[min1Idx];
        const min2 = recent[min2Idx];
        const peak = Math.max(...recent.slice(min1Idx, min2Idx));

        // Two lows within 3% of each other with a peak in between
        if (Math.abs(min1 - min2) / min1 < 0.03 && peak > min1 * 1.05) {
            return {
                pattern: 'double_bottom',
                signal: 'buy',
                confidence: 0.75,
                description: 'Double bottom reversal pattern detected'
            };
        }
        return null;
    }

    // Detect Double Top pattern (bearish)
    detectDoubleTop(prices) {
        if (prices.length < 20) return null;

        const recent = prices.slice(-20);
        const max1Idx = recent.indexOf(Math.max(...recent.slice(0, 10)));
        const max2Idx = 10 + recent.slice(10).indexOf(Math.max(...recent.slice(10)));

        const max1 = recent[max1Idx];
        const max2 = recent[max2Idx];
        const trough = Math.min(...recent.slice(max1Idx, max2Idx));

        // Two highs within 3% of each other with a trough in between
        if (Math.abs(max1 - max2) / max1 < 0.03 && trough < max1 * 0.95) {
            return {
                pattern: 'double_top',
                signal: 'sell',
                confidence: 0.75,
                description: 'Double top reversal pattern detected'
            };
        }
        return null;
    }

    // Detect Higher Highs and Higher Lows (uptrend)
    detectUptrend(prices) {
        if (prices.length < 10) return null;

        const recent = prices.slice(-10);
        let higherHighs = 0;
        let higherLows = 0;

        for (let i = 2; i < recent.length; i += 2) {
            if (recent[i] > recent[i - 2]) higherHighs++;
        }
        for (let i = 1; i < recent.length; i += 2) {
            if (recent[i] > recent[i - 2]) higherLows++;
        }

        if (higherHighs >= 2 && higherLows >= 2) {
            return {
                pattern: 'uptrend',
                signal: 'buy',
                confidence: 0.65,
                description: 'Higher highs and higher lows - uptrend'
            };
        }
        return null;
    }

    // Detect Lower Highs and Lower Lows (downtrend)
    detectDowntrend(prices) {
        if (prices.length < 10) return null;

        const recent = prices.slice(-10);
        let lowerHighs = 0;
        let lowerLows = 0;

        for (let i = 2; i < recent.length; i += 2) {
            if (recent[i] < recent[i - 2]) lowerHighs++;
        }
        for (let i = 1; i < recent.length; i += 2) {
            if (recent[i] < recent[i - 2]) lowerLows++;
        }

        if (lowerHighs >= 2 && lowerLows >= 2) {
            return {
                pattern: 'downtrend',
                signal: 'sell',
                confidence: 0.65,
                description: 'Lower highs and lower lows - downtrend'
            };
        }
        return null;
    }

    // Main analysis function
    async analyze(candlesticks) {
        const prices = candlesticks.map(c => c.close || c);

        if (prices.length < 10) {
            return { signal: 'hold', confidence: 0.5, reason: 'Insufficient data for pattern detection' };
        }

        // Check all patterns
        const patterns = [
            this.detectDoubleBottom(prices),
            this.detectDoubleTop(prices),
            this.detectUptrend(prices),
            this.detectDowntrend(prices)
        ].filter(p => p !== null);

        if (patterns.length === 0) {
            return {
                signal: 'hold',
                confidence: 0.5,
                patterns: [],
                reason: 'No clear patterns detected'
            };
        }

        // Return strongest pattern
        const strongest = patterns.reduce((a, b) => a.confidence > b.confidence ? a : b);

        return {
            signal: strongest.signal,
            confidence: strongest.confidence,
            patterns: patterns.map(p => p.pattern),
            reason: strongest.description
        };
    }
}

module.exports = PatternAgent;
