# Withdraw: hand test ($0.20 USDC, real money)

Run this yourself, signed in with your own wallet. It sends **$0.20 USDC on Solana mainnet** to a second
address **you own** (for example a Phantom or Solflare wallet). Nothing here is automated: every send needs your
confirm tap, and signing happens in your wallet.

**Before you start:** the owó wallet needs at least $0.20 USDC and about 0.003 SOL. Have your second address ready
and open it on Solscan (`https://solscan.io/account/<address>`) to see its USDC before and after.

## 1. Form checks (nothing is sent)

- [ ] Open Home → **Withdraw**. "$X available" matches your USDC on Home.
- [ ] Tap **Max**: the amount is your whole USDC balance (all decimals). Clear it.
- [ ] Type `abc` in **To**: "That isn't a Solana address" shows and **Review** stays disabled.
- [ ] Paste **your own owó address**: the yellow "This is your own owó address" note shows.
- [ ] Type an amount above your balance: "You have $X available" shows and **Review** stays disabled.

## 2. Cancel in the wallet (nothing is sent)

- [ ] Amount `0.20`, To = your second address, **Review**.
- [ ] The review shows $0.20 USDC, Network Solana, the full address, a network fee, and the red warning
      "Only send to a USDC address on the Solana network…".
- [ ] If the second address has never held USDC, the fee line says "incl. one-time USDC account setup for the
      recipient" (about 0.0015 SOL). If it has, there's no such line and the fee is tiny.
- [ ] Tap **Confirm and send $0.20**, then **reject** in the wallet (external wallets show a popup; for the
      embedded wallet, close the prompt if one shows). Expected: "You cancelled … Nothing was sent". Your balance
      is unchanged.

## 3. The real send ($0.20)

- [ ] **Review** again (or wait more than 45 s on the review screen first: tapping Confirm should then show "The
      network fee was updated. Check the details and confirm again" instead of signing; tap Confirm again).
- [ ] Confirm and approve. Expected within ~20 s: **Sent $0.20 USDC** to `abcd…wxyz`, with **View on Solscan**.
- [ ] The Solscan link opens a successful transaction: a USDC transfer of 0.2 to your second address (plus
      "Create Associated Token Account" if it was new).
- [ ] Your second address now holds 0.2 more USDC. Your owó balance dropped by $0.20, and SOL by the fee.
- [ ] If it says **Still confirming** instead: don't send again. Check Activity/Solscan after a minute.

## 4. Activity

- [ ] Open **Activity**: a row "Sent $0.20 USDC to abcd…wxyz", amount "−$0.20", under Today, and its link opens the
      same transaction on Solscan.

## Report back

Note anything that differed, the Solscan link, and the fee shown vs the fee on Solscan.
