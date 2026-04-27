/**
 * ╔═══════════════════════════════════════════════════════════════════╗
 * ║                                                                    ║
 * ║     █████╗ ███╗   ██╗████████╗██╗ ██████╗ ██████╗  █████╗ ██╗   ██╗ ║
 * ║    ██╔══██╗████╗  ██║╚══██╔══╝██║██╔════╝ ██╔══██╗██╔══██╗██║   ██║ ║
 * ║    ███████║██╔██╗ ██║   ██║   ██║██║  ███╗██████╔╝███████║██║   ██║ ║
 * ║    ██╔══██║██║╚██╗██║   ██║   ██║██║   ██║██╔══██╗██╔══██║╚██╗ ██╔╝ ║
 * ║    ██║  ██║██║ ╚████║   ██║   ██║╚██████╔╝██║  ██║██║  ██║ ╚████╔╝  ║
 * ║    ╚═╝  ╚═╝╚═╝  ╚═══╝   ╚═╝   ╚═╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝  ╚═══╝   ║
 * ║                                                                    ║
 * ║              × ROBERT TERRE ULTIMATE TRADING SYSTEM ×              ║
 * ║                                                                    ║
 * ║     The Most Advanced AI-Powered Crypto Trading Bot Ever Built     ║
 * ║                                                                    ║
 * ╚═══════════════════════════════════════════════════════════════════╝
 * 
 * LLM Integration Module
 * Uses FREE local AI models (Ollama/Llama) for market analysis
 * No API keys required - runs 100% locally
 * 
 * Authors: Antigravity AI × Robert Terre
 * © 2025 All Rights Reserved
 */

const fetch = globalThis.fetch || require('node-fetch');

class LLMAnalyzer {
    constructor(config = {}) {
        this.config = {
            // Local Ollama endpoint (free, runs locally)
            ollamaUrl: config.ollamaUrl || 'http://localhost:11434',
            model: config.model || 'llama2',
            // Fallback to rule-based if Ollama not available
            useFallback: true,
            ...config
        };

        this.isAvailable = false;
        this.analysisCache = {};

        console.log('🦙 LLM Analyzer initialized');
        this.checkAvailability();
    }

    // Check if Ollama is running locally
    async checkAvailability() {
        try {
            const response = await fetch(`${this.config.ollamaUrl}/api/tags`, {
                timeout: 2000
            });
            if (response.ok) {
                const data = await response.json();
                this.isAvailable = true;
                console.log(`✅ Ollama available with ${data.models?.length || 0} models`);
                return true;
            }
        } catch (e) {
            console.log('⚠️ Ollama not running - using rule-based analysis');
            this.isAvailable = false;
        }
        return false;
    }

    // Generate trading analysis using LLM
    async analyze(marketData) {
        const prompt = this.buildPrompt(marketData);

        if (this.isAvailable) {
            return await this.queryOllama(prompt, marketData);
        } else {
            return this.fallbackAnalysis(marketData);
        }
    }

    // Build analysis prompt
    buildPrompt(data) {
        return `You are ANTIGRAVITY, an elite crypto trading AI. Analyze this market data and give a trading recommendation.

MARKET DATA:
- Symbol: ${data.symbol}
- Current Price: $${data.price}
- 24h Change: ${data.change24h}%
- RSI: ${data.rsi || 'N/A'}
- Fear & Greed Index: ${data.fearGreed || 'N/A'}
- Whale Activity: ${data.whaleSignal || 'neutral'}
- Volume: ${data.volume || 'normal'}

Respond in this exact JSON format:
{
  "action": "BUY" or "SELL" or "HOLD",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation",
  "entry_price": suggested entry price or null,
  "stop_loss": suggested stop loss or null,
  "take_profit": suggested take profit or null
}`;
    }

    // Query local Ollama
    async queryOllama(prompt, marketData) {
        try {
            const response = await fetch(`${this.config.ollamaUrl}/api/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.config.model,
                    prompt,
                    stream: false,
                    options: {
                        temperature: 0.3, // Low temp for consistent trading advice
                        num_predict: 256
                    }
                })
            });

            const data = await response.json();

            // Parse JSON from response
            try {
                const jsonMatch = data.response.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const analysis = JSON.parse(jsonMatch[0]);
                    return {
                        success: true,
                        source: 'llm',
                        ...analysis,
                        rawResponse: data.response
                    };
                }
            } catch (e) {
                // Couldn't parse JSON, extract manually
                const action = data.response.includes('BUY') ? 'BUY' :
                    data.response.includes('SELL') ? 'SELL' : 'HOLD';
                return {
                    success: true,
                    source: 'llm',
                    action,
                    confidence: 0.6,
                    reasoning: data.response.slice(0, 200)
                };
            }
        } catch (error) {
            console.error('LLM query failed:', error.message);
            return this.fallbackAnalysis(marketData);
        }
    }

    // Fallback rule-based analysis when LLM unavailable
    fallbackAnalysis(data) {
        let score = 0.5;
        let reasons = [];

        // Price momentum
        if (data.change24h > 5) {
            score += 0.15;
            reasons.push('Strong upward momentum');
        } else if (data.change24h < -5) {
            score -= 0.15;
            reasons.push('Strong downward pressure');
        }

        // RSI signals
        if (data.rsi) {
            if (data.rsi < 30) {
                score += 0.2;
                reasons.push('RSI oversold - potential bounce');
            } else if (data.rsi > 70) {
                score -= 0.2;
                reasons.push('RSI overbought - potential pullback');
            }
        }

        // Fear & Greed
        if (data.fearGreed) {
            if (data.fearGreed < 25) {
                score += 0.1;
                reasons.push('Extreme fear - contrarian buy');
            } else if (data.fearGreed > 75) {
                score -= 0.1;
                reasons.push('Extreme greed - caution');
            }
        }

        // Whale activity
        if (data.whaleSignal === 'buy') {
            score += 0.15;
            reasons.push('Whales accumulating');
        } else if (data.whaleSignal === 'sell') {
            score -= 0.15;
            reasons.push('Whales distributing');
        }

        // Generate action
        let action = 'HOLD';
        if (score > 0.65) action = 'BUY';
        else if (score < 0.35) action = 'SELL';

        return {
            success: true,
            source: 'rule-based',
            action,
            confidence: Math.abs(score - 0.5) * 2,
            reasoning: reasons.join('. ') || 'Neutral market conditions'
        };
    }

    // Generate market narrative
    async generateNarrative(symbol, priceHistory) {
        if (!this.isAvailable) {
            return this.generateSimpleNarrative(symbol, priceHistory);
        }

        const prompt = `You are ANTIGRAVITY, a crypto market analyst. Write a brief 2-3 sentence market update for ${symbol}. Current price trend shows ${priceHistory.length > 0 ? (priceHistory[priceHistory.length - 1] > priceHistory[0] ? 'upward' : 'downward') : 'sideways'} movement. Be confident and actionable.`;

        try {
            const response = await fetch(`${this.config.ollamaUrl}/api/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: this.config.model,
                    prompt,
                    stream: false
                })
            });
            const data = await response.json();
            return data.response;
        } catch (e) {
            return this.generateSimpleNarrative(symbol, priceHistory);
        }
    }

    generateSimpleNarrative(symbol, priceHistory) {
        const trend = priceHistory.length > 1 && priceHistory[priceHistory.length - 1] > priceHistory[0]
            ? 'bullish' : 'bearish';
        return `${symbol} showing ${trend} momentum. ANTIGRAVITY AI monitoring for optimal entry points.`;
    }
}

module.exports = LLMAnalyzer;
