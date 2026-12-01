# HydQuant

Quantitative ML, predictive risk guidance, and multi-market paper-trading web platform covering Indian (**NSE & BSE**) and foreign (**US NASDAQ / NYSE**) equities.

## Features

- **Indian (NSE & BSE) + Foreign (US) Market Coverage:** Live quotes, interactive candlestick charts with EMA20/EMA50 overlays, real-time WebSocket quote ticks, and universal company search across listed NSE (`.NS`), BSE (`.BO`), and US stocks.
- **Walk-Forward ML Signals:** Zero-leakage Triple-Barrier labeling, Platt probability calibration, and TreeSHAP feature attribution for calibrated directional forecasts.
- **High-Risk vs. Low-Risk Investment Advisor:** Evaluates your planned investment amount across ML signal strength, volatility/trend regime, and 72-hour news catalysts to recommend a High-Risk Growth or Low-Risk Defensive allocation split.
- **Deterministic ATR Risk Sizing & Paper-Trading Desk:** Automatically computes ATR stop-loss and take-profit boundaries, enforces a 1.5% per-trade risk cap, tracks exposure/drawdown guardrails, and executes simulated paper trades with portfolio & P&L tracking.
- **72-Hour Multi-Source News Impact & AI Financial Copilot:** Aggregates ticker-specific and macro news across Yahoo Finance, Google News, and CNBC with actionable pre-trade tips and grounded Gemini synthesis.
- **Secured Account System:** Combination-password enforcement with scrypt hashing, profile management, and server-verified Cloudflare Turnstile bot protection.

## How to Download & Run

### Prerequisites
- [Node.js](https://nodejs.org/) **v22.14+** (required for built-in `node:sqlite`)
- [Git](https://git-scm.com/)

### 1. Clone the repository
```bash
git clone https://github.com/MaheshSharma26/HydQuant.git
cd HydQuant
```

### 2. Install dependencies
```bash
npm install
```

### 3. Configure environment variables
Use any api keys 
Copy `.env.example` to `.env` in the project root and add your keys (no `<` or `>` brackets):
```env
GEMINI_API_KEY="your-gemini-api-key" 
TURNSTILE_SITE_KEY="your-cloudflare-turnstile-site-key"
TURNSTILE_SECRET_KEY="your-cloudflare-turnstile-secret-key"
ALPACA_API_KEY="your-alpaca-key-id"
ALPACA_SECRET_KEY="your-alpaca-secret-key"
ALPACA_BASE_URL="https://paper-api.alpaca.markets"
SQLITE_DB_PATH="./data/quantdesk.sqlite"
```

### 4. Start the app
```bash
npm install
npm run dev
```
Open **`http://localhost:3000`** in your browser.

### Production build
```bash
npm run build
NODE_ENV=production npm start
```
