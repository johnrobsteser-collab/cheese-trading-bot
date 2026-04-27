/**
 * CHEESE DEX Connector - Native CHEESE Network
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class CheeseDeXConnector {
    constructor() {
        this.name = 'CHEESE DEX';
        this.network = 'native';
        this.apiUrl = 'https://dex.cheesecoindev.app';
        this.blockchainApi = 'https://api.cheesecoindev.app';
        this.apiKey = '154db3748b7be24621d9f6a8e90619e150f865de65d72e979fbcbe37876afbf8';

        // Native tokens
        this.tokens = {
            'NCH': { symbol: 'NCH', name: 'Native CHEESE', decimals: 18 },
            'CHEESE': { symbol: 'CHEESE', name: 'CHEESE Token', decimals: 18 },
            'USDT': { symbol: 'USDT', name: 'Tether USD', decimals: 18 }
        };

        this.wallet = null;
        this.privateKey = null;
    }

    async initialize(walletAddress, privateKey) {
        this.wallet = walletAddress;
        this.privateKey = privateKey;
        console.log(`🧀 CHEESE DEX connector initialized for ${walletAddress.slice(0, 6)}...`);
    }

    // Get token price from CHEESE DEX
    async getPrice(tokenSymbol) {
        try {
            // NCH is pegged at $1
            if (tokenSymbol === 'NCH') return 1.0;
            if (tokenSymbol === 'USDT') return 1.0;

            // Get CHEESE price from DEX
            const response = await fetch(`${this.apiUrl}/api/dex/price/CHEESE/USDT`);
            const data = await response.json();
            return data.price || 1.0;
        } catch (error) {
            console.error(`CHEESE DEX price error:`, error.message);
            return tokenSymbol === 'CHEESE' ? 1.0 : null;
        }
    }

    // Get swap quote
    async getQuote(tokenIn, tokenOut, amountIn) {
        try {
            const response = await fetch(
                `${this.apiUrl}/api/dex/quote/${tokenIn}/${tokenOut}/${amountIn}`
            );
            const data = await response.json();
            return {
                amountIn,
                amountOut: data.amountOut || amountIn,
                price: data.price || 1,
                fee: data.fee || 0.003,
                priceImpact: data.priceImpact || 0
            };
        } catch (error) {
            console.error('Quote error:', error.message);
            return { amountIn, amountOut: amountIn, price: 1, priceImpact: 0 };
        }
    }

    // Execute buy via CHEESE DEX API
    async buy(tokenSymbol, amountUSDT, slippage = 0.5) {
        const quote = await this.getQuote('USDT', tokenSymbol, amountUSDT);
        const minAmountOut = quote.amountOut * (1 - slippage / 100);

        console.log(`🛒 [CHEESE DEX] Buying ~${quote.amountOut.toFixed(4)} ${tokenSymbol} for ${amountUSDT} USDT`);

        try {
            const response = await fetch(`${this.apiUrl}/api/dex/swap`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': this.apiKey
                },
                body: JSON.stringify({
                    fromToken: 'USDT',
                    toToken: tokenSymbol,
                    amount: amountUSDT,
                    minAmountOut,
                    walletAddress: this.wallet,
                    privateKey: this.privateKey
                })
            });

            const result = await response.json();

            return {
                success: result.success,
                hash: result.transactionHash,
                amountIn: amountUSDT,
                amountOut: result.amountOut || quote.amountOut,
                token: tokenSymbol,
                network: 'native'
            };
        } catch (error) {
            throw new Error(`CHEESE DEX buy failed: ${error.message}`);
        }
    }

    // Execute sell via CHEESE DEX API
    async sell(tokenSymbol, amount, slippage = 0.5) {
        const quote = await this.getQuote(tokenSymbol, 'USDT', amount);
        const minAmountOut = quote.amountOut * (1 - slippage / 100);

        console.log(`💰 [CHEESE DEX] Selling ${amount} ${tokenSymbol} for ~${quote.amountOut.toFixed(2)} USDT`);

        try {
            const response = await fetch(`${this.apiUrl}/api/dex/swap`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': this.apiKey
                },
                body: JSON.stringify({
                    fromToken: tokenSymbol,
                    toToken: 'USDT',
                    amount,
                    minAmountOut,
                    walletAddress: this.wallet,
                    privateKey: this.privateKey
                })
            });

            const result = await response.json();

            return {
                success: result.success,
                hash: result.transactionHash,
                amountIn: amount,
                amountOut: result.amountOut || quote.amountOut,
                token: tokenSymbol,
                network: 'native'
            };
        } catch (error) {
            throw new Error(`CHEESE DEX sell failed: ${error.message}`);
        }
    }

    // Get wallet balance
    async getBalance(tokenSymbol) {
        try {
            const response = await fetch(
                `${this.blockchainApi}/api/balance/${this.wallet}?apiKey=${this.apiKey}`
            );
            const data = await response.json();
            return data.balance || 0;
        } catch (error) {
            console.error('Balance error:', error.message);
            return 0;
        }
    }
}

module.exports = CheeseDeXConnector;
