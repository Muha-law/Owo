# Earn: hand test ($0.50 USDC, real money)

Run this yourself, signed in with your own wallet, on the live site. It deposits **$0.50 USDC on Solana mainnet**
into Jupiter Lend Earn and withdraws it again. Every step needs your confirm tap; signing happens in your wallet.

**Before you start:** the owó wallet needs at least $0.50 USDC and about 0.003 SOL (the first deposit also pays
about 0.0015 SOL once, to set up your jlUSDC account). Note your USDC balance on Home.

## 1. The card (nothing is sent)

- [ ] Home shows **Earn on your dollars** with a rate like "3.23% a year". Compare with USDC on
      https://jup.ag/lend/earn: Jupiter shows it compounded (APY), so its number is a little higher (3.23% APR ≈
      3.28% APY). If they differ by more than that, tell me.
- [ ] In Earn $0.00, Earned so far $0.00, **Withdraw** disabled.

## 2. Deposit $0.50

- [ ] **Deposit** → amount `0.50` → **Review**. The review shows You deposit $0.50 USDC, the rate, a network fee
      "incl. one-time Earn account setup" (about 0.0015 SOL, first time only) and the risk note.
- [ ] Optional: tap **Confirm deposit $0.50**, then **reject** in the wallet → "You cancelled … Nothing was sent".
- [ ] Review again, confirm and approve. Expected within ~20 s: **Deposited $0.50 to Earn** with **View on Solscan**.
- [ ] Solscan: a successful transaction calling Jupiter Lend (`jup3YeL8…`), your USDC −0.5, jlUSDC + about 0.466.
- [ ] Home: In Earn about **$0.50**, your USDC $0.50 lower, **Total value about the same as before** (Earn is counted),
      and "Where your money is" shows an **Earning** share.
- [ ] Activity: a row **Moved $0.50 to Earn**, "Jupiter Lend", linking to the same transaction.

## 3. Earned so far (the next day is fine)

- [ ] After some hours, **Earned so far** shows a tiny amount ($0.0000x is displayed as $0.00; it rises slowly:
      $0.50 at ~3% earns about $0.00004 a day). Tell me if it ever shows more than In Earn minus $0.50.

## 4. Withdraw everything

- [ ] **Withdraw** → **Max** → **Review**: You withdraw ≈ $0.50 USDC. Confirm and approve.
- [ ] Expected: **Withdrew $0.50 from Earn**; Solscan shows your jlUSDC going to 0 and USDC coming back
      (≈ $0.50 plus any interest).
- [ ] Home: In Earn $0.00, **Withdraw** disabled again. Activity: **Moved $0.50 from Earn**.

## Report back

The two Solscan links, the fee shown vs the fee on Solscan, and anything that differed.
