# 24/7 Trading Bot Monitoring Plan

## Automated Checks

**Every 15 Minutes**: Check bot status
```powershell
# Run this to verify bot is alive
Get-Process | Where-Object {$_.ProcessName -eq "node"}
```

## What to Watch For

### ✅ Good Signs
- AI confidence climbing toward 60%
- Terminal showing continuous analysis
- No error messages
- Process still running

### 🔴 Warning Signs
- Bot stops outputting
- Errors in terminal
- Confidence stuck at same % for hours
- Process crashed

## Quick Recovery

**If bot crashes**:
```powershell
cd "C:\Users\Robert Terre\Documents\Cheese Trading"
node gas-aware-profit-bot.js
```

**If files corrupt**:
```powershell
Copy-Item "bot.js.backup" -Destination "trading-engine\bot.js"
Copy-Item "gas-aware-profit-bot.js.backup" -Destination "gas-aware-profit-bot.js"
```

## Expected Timeline

**First 24 hours**: Likely to see 1-3 trades (if market cooperates)  
**First week**: Should see 5-15 trades total  
**Profit expectation**: 4.5-10% per winning trade  

## Contact Points

If you see first trade executed, you'll see:
```
✅ BUY ETH: $40.00
📊 Position opened
```

If you see first profit:
```
✅ SELL! Profit: 4.73%
💰 PROFIT LOCKED on ETH!
```

## Status: MONITORING ACTIVE 👁️
