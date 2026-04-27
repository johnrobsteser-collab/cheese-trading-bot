/**
 * PancakeSwap DEX Connector - BSC Network
 * 
 * Author: Robert Terre
 * © 2025 All Rights Reserved
 */

class PancakeSwapConnector {
    constructor() {
        this.name = 'PancakeSwap';
        this.network = 'bsc';
        this.chainId = 56;
        this.rpc = 'https://rpc.ankr.com/bsc';

        // PancakeSwap V2 Router
        this.routerAddress = '0x10ED43C718714eb63d5aA57B78B54704E256024E';

        // Common tokens on BSC
        this.tokens = {
            'BNB': { address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18 }, // WBNB
            'USDT': { address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
            'USDC': { address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
            'BUSD': { address: '0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56', decimals: 18 },
            'CAKE': { address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', decimals: 18 },
            'ETH': { address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18 },
            'BTCB': { address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18 }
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

        console.log(`🥞 PancakeSwap connector initialized for ${walletAddress.slice(0, 6)}...`);
    }

    // Get token price in USDT
    async getPrice(tokenSymbol) {
        const token = this.tokens[tokenSymbol];
        if (!token) return null;

        try {
            // Use PancakeSwap API
            const response = await fetch(
                `https://api.pancakeswap.info/api/v2/tokens/${token.address}`
            );
            const data = await response.json();
            return parseFloat(data.data?.price || 0);
        } catch (error) {
            console.error(`PancakeSwap price error for ${tokenSymbol}:`, error.message);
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

        // PancakeSwap getAmountsOut simulation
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
            priceImpact: 0.3 // Estimated
        };
    }

    // Execute buy (swap USDT/BNB for token)
    async buy(tokenSymbol, amountUSD, slippage = 0.5) {
        if (!this.signer) {
            throw new Error('Signer not initialized - ethers.js required');
        }

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdt = this.tokens['USDT'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amountUSD / price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`🛒 Buying ~${amountOut.toFixed(4)} ${tokenSymbol} for $${amountUSD}`);

        // Build swap transaction
        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [usdt.address, token.address];
        const deadline = Math.floor(Date.now() / 1000) + 300; // 5 min

        const amountIn = ethers.parseUnits(amountUSD.toString(), usdt.decimals);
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
            network: 'bsc'
        };
    }

    // Execute sell (swap token for USDT)
    async sell(tokenSymbol, amount, slippage = 0.5) {
        if (!this.signer) {
            throw new Error('Signer not initialized - ethers.js required');
        }

        const token = this.tokens[tokenSymbol];
        if (!token) throw new Error(`Token ${tokenSymbol} not supported`);

        const usdt = this.tokens['USDT'];
        const price = await this.getPrice(tokenSymbol);
        const amountOut = amount * price;
        const minAmountOut = amountOut * (1 - slippage / 100);

        console.log(`💰 Selling ${amount} ${tokenSymbol} for ~$${amountOut.toFixed(2)}`);

        const routerABI = [
            'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] path, address to, uint deadline) returns (uint[] amounts)'
        ];

        const router = new ethers.Contract(this.routerAddress, routerABI, this.signer);
        const path = [token.address, usdt.address];
        const deadline = Math.floor(Date.now() / 1000) + 300;

        const amountIn = ethers.parseUnits(amount.toString(), token.decimals);
        const amountOutMin = ethers.parseUnits(minAmountOut.toFixed(6), usdt.decimals);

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
            network: 'bsc'
        };
    }

    // Get wallet balance
    async getBalance(tokenSymbol) {
        const token = this.tokens[tokenSymbol];
        if (!token || !this.provider) return 0;

        if (tokenSymbol === 'BNB') {
            const balance = await this.provider.getBalance(this.wallet);
            return parseFloat(ethers.formatEther(balance));
        }

        // ERC-20 balance
        const abi = ['function balanceOf(address) view returns (uint256)'];
        const contract = new ethers.Contract(token.address, abi, this.provider);
        const balance = await contract.balanceOf(this.wallet);
        return parseFloat(ethers.formatUnits(balance, token.decimals));
    }
}

module.exports = PancakeSwapConnector;
