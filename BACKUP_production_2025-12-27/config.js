// =============================================================================
// CONFIGURATION FILE - EDIT YOUR SETTINGS HERE
// =============================================================================

module.exports = {
    // Your wallet private key (KEEP SECRET!)
    // For security, you can also use environment variable: process.env.WALLET_KEY
    WALLET_KEY: process.env.WALLET_KEY || '0xf562115796e6ccad75c7c125aad6c1741648634cb1534d8169ba4c47838f1c1c',

    // Trading Settings
    TRADE_SIZE_USD: 50,           // Amount per trade in USD
    TAKE_PROFIT_PERCENT: 0.5,     // Take profit at +0.5%
    STOP_LOSS_PERCENT: -1.0,      // Stop loss at -1%
    CHECK_INTERVAL_MS: 20000,     // Check every 20 seconds

    // Safety Settings
    MAX_GAS_USD: 0.05,            // Max gas cost allowed per swap
    MIN_PROFIT_USD: 0.10,         // Min profit required after gas
    SLIPPAGE_PERCENT: 2,          // Max slippage allowed (2%)
    DEADLINE_MINUTES: 20,         // Transaction deadline

    // Gas Limits
    APPROVE_GAS_LIMIT: 100000,
    SWAP_GAS_LIMIT: 300000,

    // RPC Providers (multiple for reliability)
    RPC_URLS: [
        'https://bsc-dataseed1.binance.org',
        'https://bsc-dataseed2.binance.org',
        'https://bsc-dataseed3.binance.org',
        'https://bsc-dataseed4.binance.org'
    ],

    // Contracts
    PANCAKE_ROUTER: '0x10ED43C718714eb63d5aA57B78B54704E256024E',
    USDT: '0x55d398326f99059fF775485246999027B3197955',

    // Verified Tokens with Liquidity (12 tokens)
    TOKENS: {
        WBNB: { address: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c', decimals: 18, enabled: true },
        ETH: { address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8', decimals: 18, enabled: true },
        BTCB: { address: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c', decimals: 18, enabled: true },
        CAKE: { address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82', decimals: 18, enabled: true },
        XRP: { address: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE', decimals: 18, enabled: true },
        DOGE: { address: '0xbA2aE424d960c26247Dd6c32edC70B295c744C43', decimals: 8, enabled: true },
        DOT: { address: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402', decimals: 18, enabled: true },
        LINK: { address: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD', decimals: 18, enabled: true },
        LTC: { address: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94', decimals: 18, enabled: true },
        MATIC: { address: '0xCC42724C6683B7E57334c4E856f4c9965ED682bD', decimals: 18, enabled: true },
        UNI: { address: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1', decimals: 18, enabled: true },
        FIL: { address: '0x0D8Ce2A99Bb6e3B7Db580eD848240e4a0F9aE153', decimals: 18, enabled: true }
    }
};
