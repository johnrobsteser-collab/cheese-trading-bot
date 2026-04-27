/**
 * CHEESE Trading Bot - Whale Tracker
 * Monitors large wallet movements to detect market-moving trades
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

const fetch = globalThis.fetch || require('node-fetch');

// Known whale wallets (top traders on BSC)
const WHALE_WALLETS = {
    bsc: [
        '0x28c6c06298d514db089934071355e5743bf21d60', // Binance Hot Wallet
        '0x21a31ee1afc51d94c2efccaa2092ad1028285549', // Binance 2
        '0xf977814e90da44bfa03b6295a0616a897441acec', // Binance 8
        '0x8894e0a0c962cb723c1976a4421c95949be2d4e3', // Binance 6
        '0xe2fc31f816a9b94326492132018c3aecc4a93ae1', // Huobi
    ],
    ethereum: [
        '0x28c6c06298d514db089934071355e5743bf21d60', // Binance
        '0xbe0eb53f46cd790cd13851d5eff43d12404d33e8', // Binance 7
        '0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503', // Binance 14
    ]
};

class WhaleTracker {
    constructor(config = {}) {
        this.config = {
            minWhaleTrade: config.minWhaleTrade || 100000, // $100k+
            alertThreshold: config.alertThreshold || 500000, // $500k+ = major alert
            checkInterval: config.checkInterval || 60000, // 1 minute
            ...config
        };

        this.lastBalances = {};
        this.alerts = [];
        this.isRunning = false;
    }

    // Get wallet balance from blockchain explorer API
    async getBalance(network, address) {
        try {
            if (network === 'bsc') {
                const response = await fetch(
                    `https://api.bscscan.com/api?module=account&action=balance&address=${address}&tag=latest`
                );
                const data = await response.json();
                return parseFloat(data.result) / 1e18; // Convert from wei
            }
            return null;
        } catch (error) {
            console.error(`Balance check failed for ${address}:`, error.message);
            return null;
        }
    }

    // Get recent transactions for a wallet
    async getRecentTransactions(network, address, limit = 10) {
        try {
            if (network === 'bsc') {
                const response = await fetch(
                    `https://api.bscscan.com/api?module=account&action=txlist&address=${address}&page=1&offset=${limit}&sort=desc`
                );
                const data = await response.json();

                if (data.status === '1' && data.result) {
                    return data.result.map(tx => ({
                        hash: tx.hash,
                        from: tx.from.toLowerCase(),
                        to: tx.to.toLowerCase(),
                        value: parseFloat(tx.value) / 1e18,
                        timestamp: parseInt(tx.timeStamp) * 1000,
                        isIncoming: tx.to.toLowerCase() === address.toLowerCase()
                    }));
                }
            }
            return [];
        } catch (error) {
            console.error('Transaction fetch error:', error.message);
            return [];
        }
    }

    // Analyze whale movements
    async analyzeWhaleMovements(network = 'bsc') {
        const movements = [];
        const wallets = WHALE_WALLETS[network] || [];

        console.log(`🐋 Checking ${wallets.length} whale wallets on ${network}...`);

        for (const wallet of wallets) {
            const txs = await this.getRecentTransactions(network, wallet, 5);

            for (const tx of txs) {
                // Check if transaction is within last hour
                const ageMs = Date.now() - tx.timestamp;
                if (ageMs < 3600000) { // Last hour
                    const valueUSD = tx.value * 700; // Rough BNB price estimate

                    if (valueUSD >= this.config.minWhaleTrade) {
                        movements.push({
                            wallet: wallet.slice(0, 10) + '...',
                            type: tx.isIncoming ? 'ACCUMULATING' : 'DISTRIBUTING',
                            amount: tx.value,
                            valueUSD,
                            hash: tx.hash,
                            age: Math.round(ageMs / 60000) + ' mins ago',
                            signal: tx.isIncoming ? 'bullish' : 'bearish'
                        });

                        console.log(`🐋 Whale ${tx.isIncoming ? 'BUY' : 'SELL'}: $${valueUSD.toLocaleString()}`);
                    }
                }
            }

            // Rate limit: wait between wallet checks
            await new Promise(r => setTimeout(r, 200));
        }

        return this.generateWhaleSignal(movements);
    }

    // Generate trading signal from whale movements
    generateWhaleSignal(movements) {
        if (movements.length === 0) {
            return {
                signal: 'neutral',
                confidence: 0,
                reason: 'No significant whale activity detected',
                movements: []
            };
        }

        let bullishScore = 0;
        let bearishScore = 0;
        let totalValue = 0;

        for (const m of movements) {
            totalValue += m.valueUSD;
            if (m.signal === 'bullish') {
                bullishScore += m.valueUSD;
            } else {
                bearishScore += m.valueUSD;
            }
        }

        const netFlow = bullishScore - bearishScore;
        const ratio = bullishScore / (bearishScore || 1);

        let signal = 'neutral';
        let confidence = 0;

        if (ratio > 1.5) {
            signal = 'buy';
            confidence = Math.min(0.9, 0.5 + (ratio - 1) * 0.2);
        } else if (ratio < 0.67) {
            signal = 'sell';
            confidence = Math.min(0.9, 0.5 + (1 / ratio - 1) * 0.2);
        }

        return {
            signal,
            confidence,
            reason: `Whale net flow: $${(netFlow / 1000).toFixed(0)}K (${movements.length} movements)`,
            bullishVolume: bullishScore,
            bearishVolume: bearishScore,
            netFlow,
            movements: movements.slice(0, 5) // Top 5
        };
    }

    // Add custom wallet to track
    addWallet(network, address) {
        if (!WHALE_WALLETS[network]) {
            WHALE_WALLETS[network] = [];
        }
        WHALE_WALLETS[network].push(address.toLowerCase());
        console.log(`➕ Added whale wallet: ${address}`);
    }

    // Get summary of tracked wallets
    getSummary() {
        return {
            bsc: WHALE_WALLETS.bsc?.length || 0,
            ethereum: WHALE_WALLETS.ethereum?.length || 0,
            lastAlerts: this.alerts.slice(-10)
        };
    }
}

module.exports = WhaleTracker;
