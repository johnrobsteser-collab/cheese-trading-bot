const ethers = require('ethers');

// Hardcoded for speed
const WALLET_ADDRESS = "0x9a4e604ccef19f1ab9a4509dccb2f00d244d394e";
const BSC_RPC = "https://bsc-dataseed.binance.org/";

async function audit() {
    console.log(`🔍 FULL AUDIT: ${WALLET_ADDRESS}`);

    const provider = new ethers.JsonRpcProvider(BSC_RPC);
    const genericAbi = ["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)"];

    // Tokens to check
    const tokens = {
        USDT: '0x55d398326f99059fF775485246999027B3197955',
        BTC: '0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c',
        ETH: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
        BNB: 'NATIVE',
        ADA: '0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47',
        DOT: '0x7083609fCE4d1d8Dc0C979AAb8c869Ea2C873402',
        UNI: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1',
        ATOM: '0x0Eb3a705fc54725037CC9e008bDede697f62F335',
        AVAX: '0x1CE0c2827e2eF14D5C4f29a091d735A204794041',
        LINK: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD',
        CAKE: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82'
    };

    let totalUsdValue = 0;

    for (const [symbol, address] of Object.entries(tokens)) {
        try {
            let val = 0;
            if (symbol === 'BNB') {
                const bal = await provider.getBalance(WALLET_ADDRESS);
                val = parseFloat(ethers.formatEther(bal));
                const price = 600; // Approx
                totalUsdValue += (val * price);
                console.log(`- ${symbol}: ${val.toFixed(4)} (~$${(val * price).toFixed(2)})`);
            } else {
                const contract = new ethers.Contract(address, genericAbi, provider);
                const bal = await contract.balanceOf(WALLET_ADDRESS);
                if (bal > 0) {
                    const dec = await contract.decimals();
                    val = parseFloat(ethers.formatUnits(bal, dec));

                    // Simple hardcoded prices for rough estimation
                    let price = 0;
                    if (symbol === 'USDT') price = 1;
                    if (symbol === 'BTC') price = 96000;
                    if (symbol === 'ETH') price = 3300;
                    if (symbol === 'ADA') price = 0.8;
                    if (symbol === 'DOT') price = 8;
                    if (symbol === 'UNI') price = 12;
                    if (symbol === 'ATOM') price = 8;
                    if (symbol === 'AVAX') price = 45;
                    if (symbol === 'LINK') price = 20;
                    if (symbol === 'CAKE') price = 2;

                    const usdVal = val * price;
                    totalUsdValue += usdVal;
                    console.log(`- ${symbol}: ${val.toFixed(4)} (~$${usdVal.toFixed(2)})`);
                }
            }
        } catch (e) {
            console.log(`X ${symbol}: Error`);
        }
    }

    console.log(`\n💰 TOTAL ESTIMATED EQUITY: $${totalUsdValue.toFixed(2)}`);
}

audit().catch(console.error);
