# sparkforge-mcp-server

[![npm version](https://img.shields.io/npm/v/sparkforge-mcp-server?color=brightgreen&logo=npm)](https://www.npmjs.com/package/sparkforge-mcp-server)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![MCP](https://img.shields.io/badge/MCP-1.0-purple?logo=anthropic)](https://modelcontextprotocol.io)
[![Powered by x402](https://img.shields.io/badge/payments-x402%20%7C%20USDC%20on%20Base-blue?logo=coinbase)](https://sparkforge.sh/docs)
[![SparkForge](https://img.shields.io/badge/API-sparkforge.sh-orange)](https://sparkforge.sh)

**Connect your AI agent to 25 utility APIs in 3 lines.** SparkForge provides pay-per-request APIs powered by [x402 micropayments](https://x402.org) — USDC on Base. No subscriptions, no rate limits, no API keys. Pay only for what you use.

---

## ✨ What you get

| Category | Tools |
|---|---|
| 🎨 **Creative** | Image generation, video, meme, TTS, tweet writing, image resizing |
| 📊 **Trading** | BTC signal, crypto prices, token research, wallet analysis, news summarizer |
| 📄 **Documents** | PDF→Markdown, URL→Markdown, text summarizer |
| 🌐 **Web** | Screenshots, scraping, URL metadata, domain/SSL checker, web search |
| 🛠️ **Developer** | QR codes, JSON validator, text diff, language detection, code review, email verifier |

---

## ⚡ Quick Start

```bash
# Install globally
npm install -g sparkforge-mcp-server

# Set your Base mainnet wallet private key (for paid endpoints)
export SPARKFORGE_PRIVATE_KEY=0xYOUR_PRIVATE_KEY

# Start the MCP server (stdio)
sparkforge-mcp-server
```

Or use without installing:

```bash
SPARKFORGE_PRIVATE_KEY=0x... npx sparkforge-mcp-server
```

> **No wallet?** The server starts without `SPARKFORGE_PRIVATE_KEY`. Paid tool calls will return a clear error explaining how to fund your wallet. Some endpoints may have free-tier access.

---

## 📦 Installation

```bash
npm install -g sparkforge-mcp-server
# or
yarn global add sparkforge-mcp-server
# or
npx sparkforge-mcp-server  # no install needed
```

**Requirements:** Node.js ≥ 18

---

## 🔧 Configuration

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `SPARKFORGE_PRIVATE_KEY` | For paid tools | 0x-prefixed Ethereum private key. Used to sign x402 USDC payments on Base mainnet. |
| `SPARKFORGE_BASE_URL` | No | Override the API base URL. Default: `https://sparkforge.sh` |
| `SPARKFORGE_VERBOSE` | No | Set to `true` to log payment activity to stderr |
| `PORT` | No | SSE server port (default: `3000`) |

### Getting a wallet private key

You need a Base mainnet wallet with USDC. Options:

1. **Coinbase Wallet** — [coinbase.com/wallet](https://www.coinbase.com/wallet)
2. **MetaMask** — Export private key from Settings → Accounts
3. **Generate a dedicated agent wallet:**

```bash
node -e "
const { privateKeyToAccount, generatePrivateKey } = require('viem/accounts');
const pk = generatePrivateKey();
const acc = privateKeyToAccount(pk);
console.log('Private key:', pk);
console.log('Address:', acc.address);
"
```

Then bridge USDC to Base at [bridge.base.org](https://bridge.base.org) or buy directly at [app.uniswap.org](https://app.uniswap.org).

---

## 🖥️ Add to Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "sparkforge": {
      "command": "npx",
      "args": ["sparkforge-mcp-server"],
      "env": {
        "SPARKFORGE_PRIVATE_KEY": "0xYOUR_PRIVATE_KEY_HERE"
      }
    }
  }
}
```

Restart Claude Desktop. You'll see SparkForge tools available in the tool picker.

---

## ⚡ Add to OpenClaw

Add to your OpenClaw config:

```json
{
  "mcpServers": {
    "sparkforge": {
      "command": "npx",
      "args": ["sparkforge-mcp-server"],
      "env": {
        "SPARKFORGE_PRIVATE_KEY": "0xYOUR_PRIVATE_KEY_HERE"
      }
    }
  }
}
```

Or run the SSE server and point OpenClaw at it:

```bash
sparkforge-mcp-server --sse --port 3100
```

---

## 🌐 SSE Transport (for web integrations)

For HTTP-based integrations instead of stdio:

```bash
sparkforge-mcp-server --sse
# or with a custom port
sparkforge-mcp-server --sse --port 8080
```

This starts an HTTP server with:
- `GET /sse` — SSE stream for MCP messages
- `POST /message?sessionId=<id>` — Send messages to server
- `GET /` — Health check / info page

---

## 🔑 How x402 payments work

SparkForge uses the [x402 open payment protocol](https://x402.org). Here's what happens under the hood when you call a paid tool:

1. **MCP server** → `POST https://sparkforge.sh/api/<endpoint>`
2. **SparkForge** → `402 Payment Required` (includes USDC amount + Base wallet address)
3. **MCP server** → Signs an EIP-3009 USDC authorization using your private key
4. **MCP server** → Retries with `X-PAYMENT` header containing the signed authorization
5. **SparkForge** → Verifies via [PayAI facilitator](https://facilitator.payai.network), settles on-chain, returns result

**Your funds:** Only the exact amount per call is charged. Payments are atomic — if the API fails, no payment is settled. Typical calls cost $0.001–$0.10.

---

## 🛠️ Tool Reference

All 25 tools, organized by category.

### 🎨 Creative

| Tool | Endpoint | Price | Description |
|---|---|---|---|
| `generate_image` | `/api/generate` | $0.02–$0.05 | AI image from text prompt (Flux Schnell/Dev/Pro) |
| `resize_image` | `/api/image-resize` | $0.002 | Resize/convert images (JPEG, PNG, WebP, AVIF) |
| `generate_meme` | `/api/meme` | $0.03 | Meme generator with templates (drake, doge, etc.) |
| `generate_video` | `/api/video` | $0.10 | AI video from text prompt (2–10 seconds) |
| `text_to_speech` | `/api/tts` | $0.05 | Natural TTS via ElevenLabs (multiple voices) |
| `write_tweet` | `/api/tweet-writer` | $0.01 | AI tweet or thread writer (4 styles) |

#### `generate_image`
```
prompt        string   Text description (max 2000 chars)         REQUIRED
model         enum     flux-schnell | flux-dev | flux-pro        default: flux-schnell
width         int      256–4096 pixels                           default: 1024
height        int      256–4096 pixels                           default: 1024
```

#### `write_tweet`
```
topic         string   What to tweet about (max 500 chars)       REQUIRED
style         enum     professional | casual | technical | hype  default: casual
thread        bool     Generate a 4–6 tweet thread               default: false
context       string   Extra talking points (max 1000 chars)
```

---

### 📊 Trading & Crypto

| Tool | Endpoint | Price | Description |
|---|---|---|---|
| `btc_signal` | `/api/btc-signal` | $0.01 | 10-indicator BTC direction signal (57–64% accuracy) |
| `get_crypto_price` | `/api/crypto-price` | $0.001 | Real-time price, 24h change, market cap |
| `token_research` | `/api/token-research` | $0.10 | AI research report: fundamentals, sentiment, risk |
| `analyze_wallet` | `/api/wallet-analysis` | $0.05 | Wallet holdings, PnL, risk profile |
| `crypto_news_summary` | `/api/crypto-summarize` | $0.01 | AI news summarizer with sentiment score |

#### `btc_signal`
```
timeframe     enum     1m | 3m | 5m | 15m | 30m | 1h             default: 5m
```
Returns: direction (up/down/neutral), confidence, price, 10 indicator values.

#### `crypto_news_summary`
```
topic         string   Token symbol or theme (BTC, ETH, DeFi)   REQUIRED
hours         int      Hours of history to analyze (1–168)       default: 24
```

---

### 📄 Documents

| Tool | Endpoint | Price | Description |
|---|---|---|---|
| `pdf_to_markdown` | `/api/pdf-to-markdown` | $0.005 | Extract PDF → clean Markdown |
| `url_to_markdown` | `/api/markdown` | $0.001 | Webpage → clean Markdown (strips nav/ads) |
| `summarize_text` | `/api/summarize` | $0.005 | Extractive text summarization |

#### `summarize_text`
```
text          string   Text to summarize (min 50 chars)          REQUIRED
maxLength     int      Max summary words (10–1000)               default: 200
```

---

### 🌐 Web

| Tool | Endpoint | Price | Description |
|---|---|---|---|
| `take_screenshot` | `/api/screenshot` | $0.005 | Full-page or viewport PNG screenshot |
| `scrape_webpage` | `/api/scrape` | $0.01 | JS-rendered scraping with CSS selectors |
| `get_url_metadata` | `/api/url-metadata` | $0.001 | OG tags, title, favicon, Twitter card |
| `check_domain` | `/api/domain-check` | $0.005 | DNS records + SSL cert validity/expiry |
| `web_search` | `/api/search` | $0.005 | Real-time Brave web search |

#### `web_search`
```
query         string   Search query                              REQUIRED
count         int      Number of results (1–20)                  default: 5
freshness     enum     pd | pw | pm | py (day/week/month/year)
country       string   2-letter country code (US, DE, JP…)
language      string   ISO language code (en, de, fr, ja…)
```

#### `scrape_webpage`
```
url           string   Webpage URL                               REQUIRED
selector      string   CSS selector to target elements
format        enum     html | text | json                        default: text
```

---

### 🛠️ Developer

| Tool | Endpoint | Price | Description |
|---|---|---|---|
| `generate_qr_code` | `/api/qrcode` | $0.001 | QR code PNG (CDN URL + base64) |
| `validate_json` | `/api/json-validate` | $0.001 | JSON syntax + JSON Schema validation |
| `text_diff` | `/api/diff` | $0.001 | Unified diff between two texts |
| `detect_language` | `/api/detect-language` | $0.001 | Language detection (50+ languages) |
| `code_review` | `/api/code-review` | $0.01 | AI code review: bugs, security, perf |
| `verify_email` | `/api/email-verify` | $0.005 | Format + MX + disposable detection |

#### `code_review`
```
code          string   Source code to review                     REQUIRED
language      string   Programming language (auto-detected)
focus         enum     security | performance | readability | bugs | all
```

#### `verify_email`
```
email         string   Email address to verify                   REQUIRED
```
Returns: valid (bool), format check, MX records, disposable flag, typo suggestion, risk level.

---

## 💡 Example Prompts

Once installed, you can ask your AI agent things like:

```
"Generate a cyberpunk cityscape image"
"Get the BTC trading signal for the 15-minute timeframe"
"Summarize the news about ETH in the last 48 hours"
"Screenshot https://sparkforge.sh and describe what you see"
"Review this Python code for security issues: [paste code]"
"Check the SSL cert and DNS records for sparkforge.sh"
"Is user@example.com a real email address?"
"Search the web for 'x402 payment protocol' and summarize the results"
"Convert https://bitcoin.org/bitcoin.pdf to Markdown"
```

---

## 🔗 Links

- **SparkForge:** [sparkforge.sh](https://sparkforge.sh)
- **API Docs:** [sparkforge.sh/docs](https://sparkforge.sh/docs)
- **API Models:** [sparkforge.sh/api/models](https://sparkforge.sh/api/models)
- **x402 Protocol:** [x402.org](https://x402.org)
- **GitHub:** [github.com/sparkforge-sh/sparkforge-mcp-server](https://github.com/sparkforge-sh/sparkforge-mcp-server)

---

## 🛡️ Security Notes

- Your private key never leaves your machine — it's only used locally to sign payment authorizations
- Each payment is for a single specific API call — there are no blanket approvals
- Use a dedicated agent wallet (separate from your main wallet) with a small USDC balance
- Set spending limits by only keeping what you need in the agent wallet

---

## 🤝 Contributing

Issues and PRs welcome at [github.com/sparkforge-sh/sparkforge-mcp-server](https://github.com/sparkforge-sh/sparkforge-mcp-server).

---

## 📄 License

MIT © [SparkForge](https://sparkforge.sh)

---

> **Disclaimer:** BTC trading signals are algorithmic indicators, not financial advice. Always do your own research.
