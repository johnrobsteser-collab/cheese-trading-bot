/**
 * ╔════════════════════════════════════════════════════════════════╗
 * ║  ANTIGRAVITY × ROBERT TERRE - SOCIAL SIGNAL SCANNER             ║
 * ║  Detect alpha before others - scan social for trading signals   ║
 * ╚════════════════════════════════════════════════════════════════╝
 * 
 * Monitors crypto social channels for trading opportunities
 * Early detection of pumps, news, and sentiment shifts
 * 
 * Authors: Antigravity AI × Robert Terre
 * © 2025 All Rights Reserved
 */

const fetch = globalThis.fetch || require('node-fetch');

// Keywords that indicate trading signals
const SIGNAL_KEYWORDS = {
    bullish: [
        'buy', 'bullish', 'moon', 'pump', 'breakout', 'accumulate',
        'long', 'undervalued', 'gem', 'rocket', 'ath', 'all time high',
        'parabolic', 'massive', 'huge', '100x', '10x', 'partnership'
    ],
    bearish: [
        'sell', 'bearish', 'dump', 'crash', 'short', 'overvalued',
        'scam', 'rug', 'hack', 'exploit', 'fud', 'warning', 'avoid',
        'breakdown', 'dead', 'rip'
    ],
    news: [
        'listing', 'launch', 'mainnet', 'upgrade', 'fork',
        'announcement', 'breaking', 'just in', 'confirmed'
    ]
};

class SocialSignalScanner {
    constructor(config = {}) {
        this.config = {
            scanInterval: config.scanInterval || 60000, // 1 minute
            minMentions: config.minMentions || 3,
            ...config
        };

        this.signals = [];
        this.trendingTokens = {};
        this.lastScan = null;

        console.log('📱 Social Signal Scanner initialized');
    }

    // Analyze text for trading signals
    analyzeText(text) {
        const lowerText = text.toLowerCase();
        let bullishScore = 0;
        let bearishScore = 0;
        let newsScore = 0;
        const triggers = [];

        for (const keyword of SIGNAL_KEYWORDS.bullish) {
            if (lowerText.includes(keyword)) {
                bullishScore++;
                triggers.push(keyword);
            }
        }

        for (const keyword of SIGNAL_KEYWORDS.bearish) {
            if (lowerText.includes(keyword)) {
                bearishScore++;
                triggers.push(keyword);
            }
        }

        for (const keyword of SIGNAL_KEYWORDS.news) {
            if (lowerText.includes(keyword)) {
                newsScore++;
                triggers.push(keyword);
            }
        }

        // Extract mentioned tokens ($XXX or token names)
        const tokenPattern = /\$([A-Z]{2,10})\b/g;
        const tokens = [...text.matchAll(tokenPattern)].map(m => m[1]);

        return {
            bullishScore,
            bearishScore,
            newsScore,
            sentiment: bullishScore > bearishScore ? 'bullish' :
                bearishScore > bullishScore ? 'bearish' : 'neutral',
            triggers,
            tokens
        };
    }

    // Fetch trending from CoinGecko (free)
    async fetchTrending() {
        try {
            const response = await fetch('https://api.coingecko.com/api/v3/search/trending');
            const data = await response.json();

            if (data.coins) {
                return data.coins.map(c => ({
                    name: c.item.name,
                    symbol: c.item.symbol,
                    marketCapRank: c.item.market_cap_rank,
                    priceBtc: c.item.price_btc,
                    score: c.item.score
                }));
            }
        } catch (e) {
            console.error('Trending fetch failed:', e.message);
        }
        return [];
    }

    // Fetch crypto news (free RSS/API)
    async fetchCryptoNews() {
        try {
            // Use CryptoPanic API (free tier)
            const response = await fetch(
                'https://cryptopanic.com/api/v1/posts/?auth_token=FREE&public=true&kind=news&filter=hot'
            );

            if (!response.ok) {
                // Fallback - generate based on trending
                const trending = await this.fetchTrending();
                return trending.map(t => ({
                    title: `${t.symbol} trending on CoinGecko`,
                    source: 'coingecko',
                    symbol: t.symbol,
                    timestamp: Date.now()
                }));
            }

            const data = await response.json();
            return data.results?.slice(0, 10) || [];
        } catch (e) {
            // Generate synthetic news from trending
            const trending = await this.fetchTrending();
            return trending.slice(0, 5).map(t => ({
                title: `${t.name} (${t.symbol}) gaining attention`,
                symbol: t.symbol,
                timestamp: Date.now()
            }));
        }
    }

    // Scan all sources for signals
    async scan() {
        console.log('\n📡 Scanning social signals...');
        this.lastScan = Date.now();

        const signals = [];

        // 1. Get trending tokens
        const trending = await this.fetchTrending();
        for (const token of trending) {
            const signal = {
                type: 'trending',
                symbol: token.symbol,
                name: token.name,
                source: 'coingecko',
                strength: 0.6 + (10 - (token.score || 0)) * 0.04,
                timestamp: Date.now()
            };
            signals.push(signal);

            // Track trending tokens
            this.trendingTokens[token.symbol] = {
                ...this.trendingTokens[token.symbol],
                mentions: (this.trendingTokens[token.symbol]?.mentions || 0) + 1,
                lastSeen: Date.now()
            };
        }

        // 2. Check news
        const news = await this.fetchCryptoNews();
        for (const item of news) {
            const analysis = this.analyzeText(item.title || '');

            if (analysis.bullishScore > 0 || analysis.bearishScore > 0 || analysis.newsScore > 0) {
                signals.push({
                    type: 'news',
                    headline: item.title,
                    tokens: analysis.tokens,
                    sentiment: analysis.sentiment,
                    triggers: analysis.triggers,
                    source: item.source || 'news',
                    strength: Math.max(analysis.bullishScore, analysis.bearishScore) * 0.2,
                    timestamp: Date.now()
                });
            }
        }

        // Sort by strength
        signals.sort((a, b) => b.strength - a.strength);

        // Keep top signals
        this.signals = signals.slice(0, 20);

        console.log(`   Found ${this.signals.length} signals`);

        // Show top 3
        for (const sig of this.signals.slice(0, 3)) {
            if (sig.type === 'trending') {
                console.log(`   🔥 Trending: ${sig.symbol} (strength: ${sig.strength.toFixed(2)})`);
            } else {
                console.log(`   📰 ${sig.sentiment}: "${sig.headline?.slice(0, 50)}..."`);
            }
        }

        return this.signals;
    }

    // Get trading signals from social data
    getTradingSignals() {
        const tradingSignals = [];

        for (const signal of this.signals) {
            if (signal.strength >= 0.5) {
                tradingSignals.push({
                    symbol: signal.symbol || signal.tokens?.[0],
                    action: signal.sentiment === 'bullish' ? 'buy' :
                        signal.sentiment === 'bearish' ? 'sell' : 'watch',
                    confidence: signal.strength,
                    reason: signal.type === 'trending' ?
                        `${signal.symbol} trending on social` :
                        signal.headline,
                    source: 'social'
                });
            }
        }

        return tradingSignals;
    }

    // Get most mentioned tokens
    getHotTokens() {
        const tokens = Object.entries(this.trendingTokens)
            .map(([symbol, data]) => ({ symbol, ...data }))
            .filter(t => Date.now() - t.lastSeen < 3600000) // Last hour
            .sort((a, b) => b.mentions - a.mentions)
            .slice(0, 10);

        return tokens;
    }

    // Start continuous monitoring
    startMonitoring(callback) {
        console.log('📡 Starting social signal monitoring...');

        const monitor = async () => {
            const signals = await this.scan();
            if (callback && signals.length > 0) {
                callback(signals);
            }
        };

        // Initial scan
        monitor();

        // Continuous monitoring
        return setInterval(monitor, this.config.scanInterval);
    }

    // Get scanner status
    getStatus() {
        return {
            signalCount: this.signals.length,
            lastScan: this.lastScan ? new Date(this.lastScan).toISOString() : 'never',
            hotTokens: this.getHotTokens().slice(0, 5),
            topSignals: this.signals.slice(0, 5)
        };
    }
}

module.exports = SocialSignalScanner;
