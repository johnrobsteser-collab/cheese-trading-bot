/**
 * Uniswap DEX Connector - Ethereum Network
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class UniswapConnector {
    constructor() {
        this.name = 'Uniswap';
        this.network = 'ethereum';
        this.chainId = 1;
        this.rpc = 'https://rpc.ankr.com/eth';

        // Uniswap V2 Router
        this.routerAddress = '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D';

        // Common tokens on Ethereum
        this.tokens = {
            'ETH': { address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', decimals: 18 }, // WETH
            'USDT': { address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
            'USDC': { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
            'DAI': { address: '0x6B175474E89094C44Da98b954EesndF1eC97BE3a', decimals: 18 },
            'WBTC': { address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', decimals: 8 },
            'UNI': { address: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', decimals: 18 }
        };

        this.wallet = null;
        this.provider = null;
        this.signer = null;
    }

    async initialize(walletAddress, privateKey) {
        this.wallet = walletAddress;

        if (typeof ethers !== 'undefined') {
            this.provider = new ethers.JsonRpcProvider(this.rpc);
            this.signer = new ethers.Wallet(privateKey, this.provider);
        }

        console.log(`🦄 Uniswap connector initialized for ${walletAddress.slice(0, 6)}...`);
    }

    // Get token price in USD
    async getPrice(tokenSymbol) {
        try {
            // Use CoinGecko API for ETH prices
            const cgIds = {
                'ETH': 'ethereum',
                'USDT': 'tether',
                'USDC': 'usd-coin',
                'WBTC': 'wrapped-bitcoin',
                'UNI': 'uniswap'
            };

            const id = cgIds[tokenSymbol];
            if (!id) return null;

            const response = await fetch(
                `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`
            );
            const data = await response.json();
            return data[id]?.usd || null;
        } catch (error) {
            console.error(`Uniswap price error for ${tokenSymbol}:`, error.message);
            return null;
        }
    }

    // Get swap quote
    async getQuote(tokenIn, tokenOut, amountIn) {
        const inToken = this.tokens[tokenIn];
        const outToken = this.tokens[tokenOut];

        if (!inToken || !outToken) {
            throw new Error('Token not supported');
        }

        const price = await this.getPrice(tokenIn);
        const outPrice = await this.getPrice(tokenOut);

        if (!price || !outPrice) {
            throw new Error('Unable to get prices');
        }

        const amountOut = (amountIn * price) / outPrice;
        return {
            amountIn,
            amountOut,
            price: price / outPrice,
            priceImpact: 0.3
        };
    }

    // Execute buy
    async buy(tokenSymbol, amountUSD, slippage = 0.5) {
        if (!this.signer) {
            throw new Error('Signer not initialized - ethers.js required');
        }

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdc = this.tokens['USDC'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amountUSD / price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`🛒 [Uniswap] Buying ~${amountOut.toFixed(4)} ${tokenSymbol} for $${amountUSD}`);

        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [usdc.address, token.address];
        const deadline = Math.floor(Date.now() / 1000) + 300;

        const amountIn = ethers.parseUnits(amountUSD.toString(), usdc.decimals);
        const amountOutMin = ethers.parseUnits(minAmountOut.toFixed(6), token.decimals);

        const tx = await router.swapExactTokensForTokens(
            amountIn,
            amountOutMin,
            path,
            this.wallet,
            deadline
        );

        const receipt = await tx.wait();

        return {
            success: true,
            hash: receipt.hash,
            amountIn: amountUSD,
            amountOut: amountOut,
            token: tokenSymbol,
            network: 'ethereum'
        };
    }

    // Execute sell
    async sell(tokenSymbol, amount, slippage = 0.5) {
        if (!this.signer) {
            throw new Error('Signer not initialized - ethers.js required');
        }

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdc = this.tokens['USDC'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amount * price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`💰 [Uniswap] Selling ${amount} ${tokenSymbol} for ~$${amountOut.toFixed(2)}`);

        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [token.address, usdc.address];
        const deadline = Math.floor(Date.now() / 1000) + 300;

        const amountIn = ethers.parseUnits(amount.toString(), token.decimals);
        const amountOutMin = ethers.parseUnits(minAmountOut.toFixed(6), usdc.decimals);

        const tx = await router.swapExactTokensForTokens(
            amountIn,
            amountOutMin,
            path,
            this.wallet,
            deadline
        );

        const receipt = await tx.wait();

        return {
            success: true,
            hash: receipt.hash,
            amountIn: amount,
            amountOut: amountOut,
            token: tokenSymbol,
            network: 'ethereum'
        };
    }

    // Get wallet balance
    async getBalance(tokenSymbol) {
        const token = this.tokens[tokenSymbol];
        if (!token || !this.provider) return 0;

        if (tokenSymbol === 'ETH') {
            const balance = await this.provider.getBalance(this.wallet);
            return parseFloat(ethers.formatEther(balance));
        }

        const abi = ['function balanceOf(address) view returns (uint256)'];
        const contract = new ethers.Contract(token.address, abi, this.provider);
        const balance = await contract.balanceOf(this.wallet);
        return parseFloat(ethers.formatUnits(balance, token.decimals));
    }
}

module.exports = UniswapConnector;
