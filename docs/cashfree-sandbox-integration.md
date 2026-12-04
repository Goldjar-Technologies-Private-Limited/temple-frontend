# Cashfree Payment Mode Configuration — Temple Seva Donations

## Overview

Cashfree payment mode is configured independently per application environment (`development`, `staging`, `production`) via `NEXT_PUBLIC_CASHFREE_MODE` (`sandbox` | `production`), loaded by `scripts/with-env.js` from `.env.development`, `.env.staging`, and `.env.production`.

## Current Configuration

All three environments are currently configured as **Sandbox**:

- `.env.development`: `NEXT_PUBLIC_CASHFREE_MODE=sandbox`
- `.env.staging`: `NEXT_PUBLIC_CASHFREE_MODE=sandbox`
- `.env.production`: `NEXT_PUBLIC_CASHFREE_MODE=sandbox`

## Architecture

- **Centralized Config**: `config/cashfree.config.ts` (`getCashfreeConfig()`, `resolveCashfreeConfig()`)
  - Strictly validates `NEXT_PUBLIC_CASHFREE_MODE` (`"sandbox"` or `"production"`).
  - Fails safely if missing or invalid (never silently falls back to `production`).
- **Cashfree SDK Service**: `services/temple/cashfree.service.ts` (`getCashfreeInstance()`, `openCashfreeCheckout()`)
  - Initializes `@cashfreepayments/cashfree-js` using `getCashfreeConfig().sdkMode`.
- **Response Validation**: `utils/donationValidation.ts` (`validateCreateDonationResponse()`)
  - Enforces that `donation.paymentEnvironment` matches `getCashfreeConfig().expectedBackendEnvironment` (`SANDBOX` or `PRODUCTION`).

## Switching an Environment to Production in the Future

1. Update `NEXT_PUBLIC_CASHFREE_MODE=production` in the target `.env.<environment>` file (or deployment environment variables).
2. Coordinate with the backend team so the corresponding backend environment also returns `paymentEnvironment: "PRODUCTION"` and a Production `paymentSessionId`.
3. Never place Cashfree Client Secrets in `NEXT_PUBLIC_*` variables.
