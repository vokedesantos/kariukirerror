# Rudy Trader — Rise/Fall Trading App

A self-hosted Rise/Fall trading app built on the Deriv WebSocket API. Supports CALL (Rise) and PUT (Fall) contract types with an interactive SmartCharts chart, real-time tick streaming, and open/closed position management.

The chart defaults to **candlesticks** on a **1-minute** timeframe, with a built-in **Precision Trade indicator** (swing-structure BUY/SELL signals plus premium/discount zones) layered on top in real time — see [Precision Trade indicator](#precision-trade-indicator) below.

## Prerequisites

- Node.js 18.18 or later

## Step 1: Register Your App ID

1. Log in to your Deriv account and go to the [API Token page](https://app.deriv.com/account/api-token) to create a token with the required scopes.
2. Navigate to [App Registration](https://developers.deriv.com/dashboard/) and register a new application.
3. Set the **Redirect URI** to the URL where you will host this app (e.g. `http://localhost:3000` for local development).
4. Copy the **App ID** shown after registration — you will need it in the next step.

## Step 2: Configure `.env.production`

Copy `.env.example` to `.env.production` and fill in your values:

```bash
cp .env.example .env.production
```

Edit `.env.production`:

```env
NEXT_PUBLIC_DERIV_APP_ID=your_app_id_here
NEXT_PUBLIC_DERIV_REDIRECT_URI=https://your-registered-redirect-uri.com
NEXT_PUBLIC_DERIV_APP_NAME=your_app_name_here
NEXT_PUBLIC_DERIV_REFERRAL_LINK=your_referral_link_here
NEXT_PUBLIC_DERIV_OAUTH_SCOPES=trade,account_manage
NEXT_PUBLIC_DERIV_ENV=production
```

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_DERIV_APP_ID` | Your Deriv app ID from the App Registration dashboard |
| `NEXT_PUBLIC_DERIV_REDIRECT_URI` | OAuth redirect URI — must exactly match the URI registered in your Deriv app |
| `NEXT_PUBLIC_DERIV_APP_NAME` | App name shown in the header |
| `NEXT_PUBLIC_DERIV_REFERRAL_LINK` | Affiliate referral link shown to unauthenticated users (optional) |
| `NEXT_PUBLIC_DERIV_OAUTH_SCOPES` | Comma-separated OAuth scopes (e.g. `trade,account_manage`) |
| `NEXT_PUBLIC_DERIV_ENV` | `production` to connect to the live Deriv endpoint; `preview` for staging |

For local development, copy `.env.production` to `.env.local` — Next.js will load `.env.local` automatically and it takes precedence over `.env.production`.

## Step 3: Local Development

```bash
npm install
npm run dev
```

The app is available at `http://localhost:3000`.

## Step 4: Build for Production

```bash
npm run build
```

This produces a fully static export in the `/out` directory. Serve the contents of `/out` from any web server or static file host.

## Precision Trade indicator

The chart includes a built-in indicator (the small **Precision Signals** chip in the bottom-left corner of the chart):

- **BUY / SELL signals** — small ▲ / ▼ labels at confirmed swing pivots (a swing low → BUY, a swing high → SELL), computed in-browser from live candle data using Depth / Deviation / Backstep parameters (same names as the classic ZigZag-style swing detector).
- **Premium / discount zones** — once two alternating pivots are confirmed, the range between them is shaded: the upper half ("premium") and lower half ("discount") around the 50% equilibrium line.

Click the chip to:
- Turn signals on/off, turn zones on/off independently.
- Tune Depth / Deviation / Backstep under "Advanced settings" — useful since synthetic indices differ a lot in volatility (e.g. Volatility 10 vs Volatility 75 will usually want different Deviation values).

The indicator needs OHLC bars, so it's unavailable on a tick chart — switch the chart's timeframe to 1 minute or higher (the **Views**/**Chart mode** buttons in the chart toolbar) to use it. The calculation logic lives in `lib/precision-indicator.ts` (pure, unit-testable) and `hooks/use-precision-indicator.ts` (data fetching).

