/**
 * SparkForge MCP Tool Definitions
 *
 * 25 utility APIs across 5 categories:
 *   🎨 Creative    — Image, video, meme, TTS, tweet writing
 *   📊 Trading     — BTC signal, crypto prices, token research, wallet analysis, news
 *   📄 Documents   — PDF→Markdown, HTML→Markdown, text summarizer
 *   🌐 Web         — Screenshot, scraper, URL metadata, domain check, web search
 *   🛠️ Developer   — QR code, JSON validator, text diff, language detection, code review, email verify
 */

import { z } from "zod";

export interface ToolDef {
  /** Unique tool name (snake_case) */
  name: string;
  /** Short title */
  title: string;
  /** Description shown to the LLM */
  description: string;
  /** SparkForge API endpoint slug (without /api/ prefix) */
  endpoint: string;
  /** Approximate price per call */
  price: string;
  /** Zod schema for input validation */
  inputSchema: z.ZodObject<z.ZodRawShape>;
  /** Transform input before sending to API (optional) */
  transformInput?: (input: Record<string, unknown>) => Record<string, unknown>;
  /** Format API response into MCP text content */
  formatOutput: (response: unknown) => string;
}

// ─── Helper ──────────────────────────────────────────────────────────────────

function json(v: unknown): string {
  return JSON.stringify(v, null, 2);
}

// ─── 🎨 Creative ─────────────────────────────────────────────────────────────

const generateImage: ToolDef = {
  name: "generate_image",
  title: "Generate Image",
  description:
    "Generate an AI image from a text prompt using Flux models. " +
    "Returns a CDN URL of the generated image. " +
    "Models: flux-schnell (fast, $0.02), flux-dev (quality, $0.03), flux-pro (best, $0.05).",
  endpoint: "generate",
  price: "$0.02–$0.05",
  inputSchema: z.object({
    prompt: z
      .string()
      .min(1)
      .max(2000)
      .describe("Text description of the image to generate"),
    model: z
      .enum(["flux-schnell", "flux-dev", "flux-pro"])
      .default("flux-schnell")
      .describe("AI model to use"),
    width: z
      .number()
      .int()
      .min(256)
      .max(4096)
      .default(1024)
      .describe("Image width in pixels"),
    height: z
      .number()
      .int()
      .min(256)
      .max(4096)
      .default(1024)
      .describe("Image height in pixels"),
  }),
  formatOutput: (r) => {
    const res = r as { image_url?: string; model?: string; seed?: number };
    if (!res.image_url) return `Error: No image URL returned\n${json(r)}`;
    return (
      `✅ Image generated!\n\n` +
      `URL: ${res.image_url}\n` +
      `Model: ${res.model}\n` +
      `Seed: ${res.seed ?? "N/A"}`
    );
  },
};

const resizeImage: ToolDef = {
  name: "resize_image",
  title: "Resize & Convert Image",
  description:
    "Resize, crop, and convert images. Supports JPEG, PNG, WebP, AVIF output. " +
    "Provide a source image URL and target dimensions/format.",
  endpoint: "image-resize",
  price: "$0.002",
  inputSchema: z.object({
    url: z.string().url().describe("URL of the source image"),
    width: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("Target width in pixels"),
    height: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("Target height in pixels"),
    format: z
      .enum(["jpeg", "png", "webp", "avif"])
      .default("jpeg")
      .describe("Output image format"),
  }),
  formatOutput: (r) => {
    const res = r as {
      url?: string;
      width?: number;
      height?: number;
      format?: string;
      size_bytes?: number;
    };
    if (!res.url) return `Error: No URL returned\n${json(r)}`;
    return (
      `✅ Image resized!\n\n` +
      `URL: ${res.url}\n` +
      `Dimensions: ${res.width}×${res.height}px\n` +
      `Format: ${res.format}\n` +
      `Size: ${res.size_bytes ? (res.size_bytes / 1024).toFixed(1) + " KB" : "N/A"}`
    );
  },
};

const generateMeme: ToolDef = {
  name: "generate_meme",
  title: "Generate Meme",
  description:
    "Generate a meme with top/bottom text overlaid on a template or custom image. " +
    "Popular templates: drake, distracted-boyfriend, doge, two-buttons, change-my-mind.",
  endpoint: "meme",
  price: "$0.03",
  inputSchema: z.object({
    topText: z
      .string()
      .optional()
      .describe("Text at the top of the meme"),
    bottomText: z
      .string()
      .optional()
      .describe("Text at the bottom of the meme"),
    template: z
      .string()
      .optional()
      .describe(
        "Built-in template name (e.g. drake, distracted-boyfriend, doge)"
      ),
    imageUrl: z
      .string()
      .url()
      .optional()
      .describe("Custom image URL to use as the meme base"),
  }),
  formatOutput: (r) => {
    const res = r as { url?: string; template?: string };
    if (!res.url) return `Error: No URL returned\n${json(r)}`;
    return `✅ Meme generated!\n\nURL: ${res.url}\nTemplate: ${res.template ?? "custom"}`;
  },
};

const generateVideo: ToolDef = {
  name: "generate_video",
  title: "Generate AI Video",
  description:
    "Generate a short AI video from a text prompt via fal.ai video models. " +
    "Returns a CDN URL for the generated MP4. Duration: 2–10 seconds.",
  endpoint: "video",
  price: "$0.10",
  inputSchema: z.object({
    prompt: z
      .string()
      .min(1)
      .describe("Text description of the video to generate"),
    duration: z
      .number()
      .int()
      .min(2)
      .max(10)
      .default(4)
      .describe("Duration in seconds (2–10)"),
  }),
  formatOutput: (r) => {
    const res = r as { video_url?: string; duration?: number };
    if (!res.video_url) return `Error: No video URL returned\n${json(r)}`;
    return (
      `✅ Video generated!\n\n` +
      `URL: ${res.video_url}\n` +
      `Duration: ${res.duration}s`
    );
  },
};

const textToSpeech: ToolDef = {
  name: "text_to_speech",
  title: "Text to Speech",
  description:
    "Convert text to natural-sounding speech using ElevenLabs. " +
    "Returns a CDN URL for the generated MP3 audio file. " +
    "Voices: Rachel, Josh, Bella, Antoni, Elli, Adam, Sam.",
  endpoint: "tts",
  price: "$0.05",
  inputSchema: z.object({
    text: z
      .string()
      .min(1)
      .max(5000)
      .describe("Text to convert to speech (max 5000 chars)"),
    voice: z
      .string()
      .default("Rachel")
      .describe("Voice name: Rachel, Josh, Bella, Antoni, Elli, Adam, Sam"),
  }),
  formatOutput: (r) => {
    const res = r as {
      audio_url?: string;
      voice?: string;
      duration_seconds?: number;
    };
    if (!res.audio_url) return `Error: No audio URL returned\n${json(r)}`;
    return (
      `✅ Audio generated!\n\n` +
      `URL: ${res.audio_url}\n` +
      `Voice: ${res.voice}\n` +
      `Duration: ${res.duration_seconds != null ? res.duration_seconds + "s" : "N/A"}`
    );
  },
};

const writeTweet: ToolDef = {
  name: "write_tweet",
  title: "Write Tweet (AI)",
  description:
    "Generate a tweet or multi-tweet thread from any topic using AI. " +
    "Styles: professional (thought leader), casual (relatable), technical (dev-focused), hype (crypto energy). " +
    "Single tweets are ≤280 chars; threads produce 4–6 tweets.",
  endpoint: "tweet-writer",
  price: "$0.01",
  inputSchema: z.object({
    topic: z
      .string()
      .min(1)
      .max(500)
      .describe("Subject or idea to tweet about"),
    style: z
      .enum(["professional", "casual", "technical", "hype"])
      .default("casual")
      .describe("Writing style"),
    thread: z
      .boolean()
      .default(false)
      .describe("Generate a 4–6 tweet thread instead of a single tweet"),
    context: z
      .string()
      .max(1000)
      .optional()
      .describe("Extra context or talking points to weave in"),
  }),
  formatOutput: (r) => {
    const res = r as {
      tweet?: string;
      thread?: string[];
      characterCount?: number;
      totalCharacters?: number;
      style?: string;
    };
    if (res.thread && Array.isArray(res.thread)) {
      const numbered = res.thread
        .map((t, i) => `[${i + 1}/${res.thread!.length}] ${t}`)
        .join("\n\n");
      return (
        `✅ Tweet thread generated! (${res.totalCharacters} total chars)\n\n${numbered}`
      );
    }
    if (res.tweet) {
      return (
        `✅ Tweet generated! (${res.characterCount} chars)\n\n${res.tweet}`
      );
    }
    return `Error: No tweet content returned\n${json(r)}`;
  },
};

// ─── 📊 Trading & Crypto ─────────────────────────────────────────────────────

const btcSignal: ToolDef = {
  name: "btc_signal",
  title: "BTC Trading Signal",
  description:
    "Get a BTC price direction signal based on 10-indicator technical analysis consensus " +
    "(taker flow, OI, funding rate, CVD, RSI, EMAs, long/short ratio). " +
    "Returns up/down/neutral with a confidence score. " +
    "Supports 1m, 3m, 5m, 15m, 30m, 1h timeframes. " +
    "Backtest accuracy: 57–64% on 5-candle lookahead.",
  endpoint: "btc-signal",
  price: "$0.01",
  inputSchema: z.object({
    timeframe: z
      .enum(["1m", "3m", "5m", "15m", "30m", "1h"])
      .default("5m")
      .describe("Candle timeframe"),
  }),
  formatOutput: (r) => {
    const res = r as {
      direction?: string;
      confidence?: number;
      price?: number;
      timeframe?: string;
      score?: number;
      signals_fired?: number;
      indicators?: Record<string, unknown>;
      meta?: { backtest_accuracy?: string; disclaimer?: string };
    };
    if (!res.direction) return `Error: Invalid signal response\n${json(r)}`;
    const dirEmoji =
      res.direction === "up" ? "📈" : res.direction === "down" ? "📉" : "➡️";
    const lines = [
      `${dirEmoji} BTC Signal (${res.timeframe}): ${res.direction?.toUpperCase()}`,
      `Confidence: ${((res.confidence ?? 0) * 100).toFixed(0)}%`,
      `Price: $${res.price?.toLocaleString() ?? "N/A"}`,
      `Score: ${res.score?.toFixed(2) ?? "N/A"} | Signals fired: ${res.signals_fired ?? "N/A"}/10`,
    ];
    if (res.indicators) {
      lines.push("\nIndicators:");
      for (const [key, val] of Object.entries(res.indicators)) {
        const v = val as { value?: unknown; signal?: string };
        lines.push(`  • ${key}: ${v.signal ?? String(v.value ?? val)}`);
      }
    }
    if (res.meta?.backtest_accuracy) {
      lines.push(`\nBacktest accuracy: ${res.meta.backtest_accuracy}`);
    }
    if (res.meta?.disclaimer) {
      lines.push(`⚠️  ${res.meta.disclaimer}`);
    }
    return lines.join("\n");
  },
};

const getCryptoPrice: ToolDef = {
  name: "get_crypto_price",
  title: "Crypto Price",
  description:
    "Get real-time cryptocurrency price, 24h change %, and market cap via CoinGecko. " +
    "Supports any coin symbol (BTC, ETH, SOL, PEPE…) or CoinGecko ID.",
  endpoint: "crypto-price",
  price: "$0.001",
  inputSchema: z.object({
    symbol: z
      .string()
      .describe(
        "Coin symbol (BTC, ETH, SOL) or CoinGecko ID (bitcoin, ethereum, solana)"
      ),
  }),
  formatOutput: (r) => {
    const res = r as {
      symbol?: string;
      name?: string;
      price_usd?: number;
      change_24h?: number;
      market_cap?: number;
      volume_24h?: number;
    };
    if (res.price_usd == null) return `Error: No price data\n${json(r)}`;
    const changeIcon =
      (res.change_24h ?? 0) >= 0 ? "🟢" : "🔴";
    return (
      `${changeIcon} ${res.name ?? res.symbol} (${res.symbol?.toUpperCase()})\n\n` +
      `Price:      $${res.price_usd.toLocaleString()}\n` +
      `24h change: ${(res.change_24h ?? 0) >= 0 ? "+" : ""}${res.change_24h?.toFixed(2)}%\n` +
      `Market cap: $${((res.market_cap ?? 0) / 1e9).toFixed(2)}B\n` +
      `Volume 24h: $${((res.volume_24h ?? 0) / 1e9).toFixed(2)}B`
    );
  },
};

const tokenResearch: ToolDef = {
  name: "token_research",
  title: "Token Research Report",
  description:
    "Generate an AI-powered research report for any crypto token. " +
    "Includes fundamentals, on-chain metrics, sentiment, risk level, and full Markdown report. " +
    "Supports Ethereum, Base, Solana, and Polygon tokens.",
  endpoint: "token-research",
  price: "$0.10",
  inputSchema: z.object({
    token: z
      .string()
      .describe(
        "Token symbol or contract address (e.g. PEPE, 0x123...)"
      ),
    chain: z
      .enum(["ethereum", "base", "solana", "polygon"])
      .default("ethereum")
      .describe("Blockchain network"),
  }),
  formatOutput: (r) => {
    const res = r as {
      token?: string;
      chain?: string;
      summary?: string;
      sentiment?: string;
      risk_level?: string;
      fundamentals?: Record<string, string>;
      report?: string;
    };
    const lines = [
      `📊 Token Research: ${res.token?.toUpperCase()} (${res.chain})`,
      `\nSentiment: ${res.sentiment ?? "N/A"} | Risk: ${res.risk_level ?? "N/A"}`,
      `\n${res.summary ?? ""}`,
    ];
    if (res.fundamentals) {
      lines.push("\nFundamentals:");
      for (const [k, v] of Object.entries(res.fundamentals)) {
        lines.push(`  • ${k}: ${v}`);
      }
    }
    if (res.report) {
      lines.push(`\n---\n${res.report}`);
    }
    return lines.join("\n");
  },
};

const analyzeWallet: ToolDef = {
  name: "analyze_wallet",
  title: "Wallet Analysis",
  description:
    "Analyze a crypto wallet address — holdings, portfolio value, 30-day PnL, and risk profile. " +
    "Supports Ethereum, Base, Solana, and Polygon wallets.",
  endpoint: "wallet-analysis",
  price: "$0.05",
  inputSchema: z.object({
    address: z
      .string()
      .describe(
        "Wallet address (0x… for EVM chains, base58 for Solana)"
      ),
    chain: z
      .enum(["ethereum", "base", "solana", "polygon"])
      .default("ethereum")
      .describe("Blockchain network"),
  }),
  formatOutput: (r) => {
    const res = r as {
      address?: string;
      chain?: string;
      balance_usd?: number;
      tokens?: Array<{ symbol: string; balance: string; value_usd: number }>;
      risk_profile?: string;
      pnl_30d?: number;
    };
    const lines = [
      `👛 Wallet: ${res.address}`,
      `Chain: ${res.chain}`,
      `Total value: $${res.balance_usd?.toLocaleString() ?? "N/A"}`,
      `Risk profile: ${res.risk_profile ?? "N/A"}`,
      `30d PnL: ${(res.pnl_30d ?? 0) >= 0 ? "+" : ""}$${res.pnl_30d?.toFixed(2) ?? "N/A"}`,
    ];
    if (res.tokens && res.tokens.length > 0) {
      lines.push("\nHoldings:");
      for (const t of res.tokens) {
        lines.push(
          `  • ${t.symbol}: ${t.balance} ($${t.value_usd?.toLocaleString()})`
        );
      }
    }
    return lines.join("\n");
  },
};

const cryptoNewsSummary: ToolDef = {
  name: "crypto_news_summary",
  title: "Crypto News Summarizer",
  description:
    "Fetch and AI-summarize recent crypto news for any token or theme (BTC, ETH, DeFi, NFT…). " +
    "Returns executive summary, key bullet points, sentiment score, and source articles.",
  endpoint: "crypto-summarize",
  price: "$0.01",
  inputSchema: z.object({
    topic: z
      .string()
      .describe("Token symbol or crypto theme (e.g. BTC, ETH, DeFi, NFT)"),
    hours: z
      .number()
      .int()
      .min(1)
      .max(168)
      .default(24)
      .describe("Hours of news history to analyze (1–168)"),
  }),
  formatOutput: (r) => {
    const res = r as {
      topic?: string;
      summary?: string;
      bulletPoints?: string[];
      sentiment?: string;
      sentimentScore?: number;
      sources?: Array<{ title: string; url: string; publishedAt: string }>;
      articleCount?: number;
      hoursAnalyzed?: number;
    };
    const sentimentIcon =
      res.sentiment === "bullish"
        ? "🟢"
        : res.sentiment === "bearish"
        ? "🔴"
        : "⚪";
    const lines = [
      `📰 Crypto News: ${res.topic?.toUpperCase()} (last ${res.hoursAnalyzed}h, ${res.articleCount} articles)`,
      `\n${sentimentIcon} Sentiment: ${res.sentiment} (score: ${res.sentimentScore?.toFixed(2)})`,
      `\n${res.summary ?? ""}`,
    ];
    if (res.bulletPoints?.length) {
      lines.push("\nKey insights:");
      for (const b of res.bulletPoints) {
        lines.push(`  • ${b}`);
      }
    }
    if (res.sources?.length) {
      lines.push("\nSources:");
      for (const s of res.sources.slice(0, 5)) {
        lines.push(`  • ${s.title}\n    ${s.url}`);
      }
    }
    return lines.join("\n");
  },
};

// ─── 📄 Documents ─────────────────────────────────────────────────────────────

const pdfToMarkdown: ToolDef = {
  name: "pdf_to_markdown",
  title: "PDF to Markdown",
  description:
    "Extract text from a PDF URL and convert it to clean Markdown. " +
    "Returns the content with page count and word count.",
  endpoint: "pdf-to-markdown",
  price: "$0.005",
  inputSchema: z.object({
    url: z.string().url().describe("Publicly accessible URL of the PDF"),
  }),
  formatOutput: (r) => {
    const res = r as {
      markdown?: string;
      pages?: number;
      word_count?: number;
    };
    if (!res.markdown) return `Error: No content extracted\n${json(r)}`;
    return (
      `📄 PDF converted (${res.pages} pages, ${res.word_count} words)\n\n` +
      res.markdown
    );
  },
};

const urlToMarkdown: ToolDef = {
  name: "url_to_markdown",
  title: "URL to Markdown",
  description:
    "Fetch a webpage URL and convert its content to clean Markdown. " +
    "Strips navigation, ads, and boilerplate — extracts main content only.",
  endpoint: "markdown",
  price: "$0.001",
  inputSchema: z.object({
    url: z.string().url().describe("URL of the webpage to convert"),
  }),
  formatOutput: (r) => {
    const res = r as {
      markdown?: string;
      title?: string;
      word_count?: number;
    };
    if (!res.markdown) return `Error: No content extracted\n${json(r)}`;
    return (
      `📝 ${res.title ?? "Page"} (${res.word_count} words)\n\n` + res.markdown
    );
  },
};

const summarizeText: ToolDef = {
  name: "summarize_text",
  title: "Summarize Text",
  description:
    "Summarize long text using extractive summarization. " +
    "Returns the most important sentences that capture the core meaning. " +
    "Fast and algorithmic — no AI API call needed.",
  endpoint: "summarize",
  price: "$0.005",
  inputSchema: z.object({
    text: z
      .string()
      .min(50)
      .describe("Text content to summarize"),
    maxLength: z
      .number()
      .int()
      .min(10)
      .max(1000)
      .default(200)
      .describe("Maximum summary length in words"),
  }),
  formatOutput: (r) => {
    const res = r as {
      summary?: string;
      original_length?: number;
      summary_length?: number;
      compression_ratio?: number;
    };
    if (!res.summary) return `Error: No summary returned\n${json(r)}`;
    return (
      `📋 Summary (${res.original_length} → ${res.summary_length} words, ` +
      `${((res.compression_ratio ?? 0) * 100).toFixed(1)}% compression)\n\n` +
      res.summary
    );
  },
};

// ─── 🌐 Web ───────────────────────────────────────────────────────────────────

const takeScreenshot: ToolDef = {
  name: "take_screenshot",
  title: "Webpage Screenshot",
  description:
    "Capture a screenshot of any webpage as a PNG image. " +
    "Returns a CDN URL. Supports full-page captures.",
  endpoint: "screenshot",
  price: "$0.005",
  inputSchema: z.object({
    url: z.string().url().describe("URL of the webpage to screenshot"),
    fullPage: z
      .boolean()
      .default(false)
      .describe("Capture the full scrollable page"),
  }),
  formatOutput: (r) => {
    const res = r as {
      url?: string;
      width?: number;
      height?: number;
    };
    if (!res.url) return `Error: No screenshot URL\n${json(r)}`;
    return (
      `📸 Screenshot captured!\n\n` +
      `URL: ${res.url}\n` +
      `Dimensions: ${res.width}×${res.height}px`
    );
  },
};

const scrapeWebpage: ToolDef = {
  name: "scrape_webpage",
  title: "Web Scraper",
  description:
    "Scrape a webpage with JavaScript execution. " +
    "Extract raw HTML, plain text, or use a CSS selector to target specific elements. " +
    "Returns structured data from any modern web application.",
  endpoint: "scrape",
  price: "$0.01",
  inputSchema: z.object({
    url: z.string().url().describe("URL of the webpage to scrape"),
    selector: z
      .string()
      .optional()
      .describe("CSS selector to extract specific elements"),
    format: z
      .enum(["html", "text", "json"])
      .default("text")
      .describe("Output format"),
  }),
  formatOutput: (r) => {
    const res = r as {
      content?: string;
      url?: string;
      title?: string;
      elements_found?: number;
    };
    if (!res.content) return `Error: No content returned\n${json(r)}`;
    const header = [
      `🕸️ Scraped: ${res.title ?? res.url}`,
      res.elements_found != null
        ? `Elements found: ${res.elements_found}`
        : "",
    ]
      .filter(Boolean)
      .join(" | ");
    return `${header}\n\n${res.content}`;
  },
};

const getUrlMetadata: ToolDef = {
  name: "get_url_metadata",
  title: "URL Metadata",
  description:
    "Extract Open Graph tags, title, description, favicon, canonical URL, and Twitter card data from any webpage. " +
    "Ideal for generating link previews.",
  endpoint: "url-metadata",
  price: "$0.001",
  inputSchema: z.object({
    url: z.string().url().describe("URL to extract metadata from"),
  }),
  formatOutput: (r) => {
    const res = r as {
      title?: string;
      description?: string;
      image?: string;
      favicon?: string;
      canonical?: string;
      og?: Record<string, string>;
      twitter?: Record<string, string>;
    };
    const lines = ["🔍 URL Metadata\n"];
    if (res.title) lines.push(`Title:       ${res.title}`);
    if (res.description) lines.push(`Description: ${res.description}`);
    if (res.image) lines.push(`OG Image:    ${res.image}`);
    if (res.favicon) lines.push(`Favicon:     ${res.favicon}`);
    if (res.canonical) lines.push(`Canonical:   ${res.canonical}`);
    if (res.og && Object.keys(res.og).length > 0) {
      lines.push("\nOpen Graph:");
      for (const [k, v] of Object.entries(res.og)) {
        lines.push(`  og:${k}: ${v}`);
      }
    }
    if (res.twitter && Object.keys(res.twitter).length > 0) {
      lines.push("\nTwitter Card:");
      for (const [k, v] of Object.entries(res.twitter)) {
        lines.push(`  twitter:${k}: ${v}`);
      }
    }
    return lines.join("\n") || `No metadata found\n${json(r)}`;
  },
};

const checkDomain: ToolDef = {
  name: "check_domain",
  title: "Domain & SSL Checker",
  description:
    "Full domain health check: IP address, DNS records (A, AAAA, MX, NS, TXT, CNAME), " +
    "SSL certificate validity, issuer, and days until expiry.",
  endpoint: "domain-check",
  price: "$0.005",
  inputSchema: z.object({
    domain: z
      .string()
      .describe(
        "Domain to check (e.g. example.com). Protocol and path are stripped automatically."
      ),
  }),
  formatOutput: (r) => {
    const res = r as {
      domain?: string;
      ip?: string;
      reachable?: boolean;
      ssl?: {
        valid?: boolean;
        issuer?: string;
        expires?: string;
        daysRemaining?: number;
        protocol?: string;
        error?: string;
      };
      dns?: {
        a?: string[];
        aaaa?: string[];
        mx?: Array<{ exchange: string; priority: number }>;
        ns?: string[];
        txt?: string[][];
        cname?: string | null;
      };
      checkedAt?: string;
    };
    const reachableIcon = res.reachable ? "✅" : "❌";
    const sslIcon = res.ssl?.valid ? "🔒" : "⚠️";
    const lines = [
      `${reachableIcon} Domain: ${res.domain}`,
      `IP: ${res.ip ?? "N/A"} | Reachable: ${res.reachable ? "Yes" : "No"}`,
      `${sslIcon} SSL: ${res.ssl?.valid ? "Valid" : "Invalid/Error"} — issuer: ${res.ssl?.issuer ?? "N/A"} — expires in ${res.ssl?.daysRemaining ?? "N/A"}d`,
    ];
    const dns = res.dns;
    if (dns) {
      lines.push("\nDNS Records:");
      if (dns.a?.length) lines.push(`  A:     ${dns.a.join(", ")}`);
      if (dns.aaaa?.length) lines.push(`  AAAA:  ${dns.aaaa.join(", ")}`);
      if (dns.mx?.length)
        lines.push(
          `  MX:    ${dns.mx.map((m) => m.exchange).join(", ")}`
        );
      if (dns.ns?.length) lines.push(`  NS:    ${dns.ns.join(", ")}`);
      if (dns.cname) lines.push(`  CNAME: ${dns.cname}`);
    }
    return lines.join("\n");
  },
};

const webSearch: ToolDef = {
  name: "web_search",
  title: "Web Search",
  description:
    "Real-time web search via Brave Search API. " +
    "Returns titles, URLs, descriptions, and optional news results. " +
    "Supports freshness filters (past day/week/month/year) and country/language targeting.",
  endpoint: "search",
  price: "$0.005",
  inputSchema: z.object({
    query: z.string().describe("Search query string"),
    count: z
      .number()
      .int()
      .min(1)
      .max(20)
      .default(5)
      .describe("Number of results to return (1–20)"),
    freshness: z
      .enum(["pd", "pw", "pm", "py"])
      .optional()
      .describe(
        "Filter by recency: pd=past day, pw=past week, pm=past month, py=past year"
      ),
    country: z
      .string()
      .length(2)
      .optional()
      .describe("2-letter country code for regional results (e.g. US, DE, JP)"),
    language: z
      .string()
      .optional()
      .describe("ISO language code (e.g. en, de, fr, ja)"),
  }),
  formatOutput: (r) => {
    const res = r as {
      query?: string;
      totalResults?: number;
      results?: Array<{
        title: string;
        url: string;
        description?: string;
        published?: string;
        siteName?: string;
      }>;
      news?: Array<{
        title: string;
        url: string;
        description?: string;
        published?: string;
        source?: string;
      }>;
      infobox?: { title?: string; description?: string } | null;
    };
    const lines = [
      `🔎 Search: "${res.query}" — ${res.totalResults?.toLocaleString() ?? "?"} results`,
      "",
    ];
    if (res.infobox) {
      lines.push(`📦 ${res.infobox.title}: ${res.infobox.description}`);
      lines.push("");
    }
    if (res.results?.length) {
      for (const r of res.results) {
        lines.push(`• ${r.title}`);
        lines.push(`  ${r.url}`);
        if (r.description) lines.push(`  ${r.description.slice(0, 150)}…`);
        lines.push("");
      }
    }
    if (res.news?.length) {
      lines.push("📰 News:");
      for (const n of res.news) {
        lines.push(`  • ${n.title} (${n.source})`);
        lines.push(`    ${n.url}`);
      }
    }
    return lines.join("\n");
  },
};

// ─── 🛠️ Developer ─────────────────────────────────────────────────────────────

const generateQrCode: ToolDef = {
  name: "generate_qr_code",
  title: "QR Code Generator",
  description:
    "Generate a QR code from any text, URL, or data string. " +
    "Returns both a CDN URL and a base64 PNG data URL for direct embedding.",
  endpoint: "qrcode",
  price: "$0.001",
  inputSchema: z.object({
    data: z
      .string()
      .min(1)
      .max(4296)
      .describe("Content to encode in the QR code (URL, text, etc.)"),
  }),
  formatOutput: (r) => {
    const res = r as { url?: string; base64?: string; data?: string };
    if (!res.url && !res.base64)
      return `Error: No QR code returned\n${json(r)}`;
    return (
      `✅ QR code generated for: ${res.data}\n\n` +
      (res.url ? `CDN URL: ${res.url}\n` : "") +
      (res.base64 ? `Base64: ${res.base64.slice(0, 60)}…` : "")
    );
  },
};

const validateJson: ToolDef = {
  name: "validate_json",
  title: "JSON Validator",
  description:
    "Validate JSON syntax and optionally validate against a JSON Schema (Draft 7). " +
    "Returns parsed JSON if valid, or detailed error messages if invalid.",
  endpoint: "json-validate",
  price: "$0.001",
  inputSchema: z.object({
    json: z.string().describe("JSON string to validate"),
    schema: z
      .record(z.unknown())
      .optional()
      .describe("Optional JSON Schema (Draft 7) to validate against"),
  }),
  formatOutput: (r) => {
    const res = r as {
      valid?: boolean;
      errors?: unknown[];
      parsed?: unknown;
    };
    if (res.valid) {
      return `✅ Valid JSON\n\n${JSON.stringify(res.parsed, null, 2)}`;
    }
    return `❌ Invalid JSON\n\nErrors:\n${JSON.stringify(res.errors, null, 2)}`;
  },
};

const textDiff: ToolDef = {
  name: "text_diff",
  title: "Text Diff",
  description:
    "Compare two text strings and generate a unified diff showing additions and deletions. " +
    "Returns standard diff format with line-level changes.",
  endpoint: "diff",
  price: "$0.001",
  inputSchema: z.object({
    text1: z.string().describe("Original text (before)"),
    text2: z.string().describe("Modified text (after)"),
  }),
  formatOutput: (r) => {
    const res = r as {
      diff?: string;
      additions?: number;
      deletions?: number;
      changed?: boolean;
    };
    if (!res.diff && !res.changed) return `Error: No diff returned\n${json(r)}`;
    return (
      `📊 Diff: +${res.additions} added, -${res.deletions} removed\n\n` +
      "```diff\n" +
      (res.diff ?? "") +
      "\n```"
    );
  },
};

const detectLanguage: ToolDef = {
  name: "detect_language",
  title: "Language Detection",
  description:
    "Detect the natural language of any text. " +
    "Returns ISO 639-1 code, language name, and confidence score. " +
    "Supports 50+ languages.",
  endpoint: "detect-language",
  price: "$0.001",
  inputSchema: z.object({
    text: z
      .string()
      .min(5)
      .describe("Text to detect the language of"),
  }),
  formatOutput: (r) => {
    const res = r as {
      language?: string;
      language_name?: string;
      confidence?: number;
      alternatives?: Array<{ language: string; language_name: string; confidence: number }>;
    };
    if (!res.language) return `Error: Detection failed\n${json(r)}`;
    const lines = [
      `🌐 Language: ${res.language_name ?? res.language} (${res.language})`,
      `Confidence: ${((res.confidence ?? 0) * 100).toFixed(0)}%`,
    ];
    if (res.alternatives?.length) {
      lines.push("\nAlternatives:");
      for (const a of res.alternatives) {
        lines.push(
          `  • ${a.language_name} (${a.language}): ${((a.confidence ?? 0) * 100).toFixed(0)}%`
        );
      }
    }
    return lines.join("\n");
  },
};

const codeReview: ToolDef = {
  name: "code_review",
  title: "AI Code Review",
  description:
    "AI-powered code review that detects bugs, security vulnerabilities, performance issues, " +
    "and best practice violations. Supports 20+ programming languages. " +
    "Focus areas: security, performance, readability, bugs, or all.",
  endpoint: "code-review",
  price: "$0.01",
  inputSchema: z.object({
    code: z
      .string()
      .min(10)
      .describe("Source code to review"),
    language: z
      .string()
      .optional()
      .describe("Programming language (auto-detected if omitted)"),
    focus: z
      .enum(["security", "performance", "readability", "bugs", "all"])
      .default("all")
      .describe("Review focus area"),
  }),
  formatOutput: (r) => {
    const res = r as {
      summary?: string;
      score?: number;
      language?: string;
      issues?: Array<{
        severity: string;
        type: string;
        line?: number;
        message: string;
        suggestion?: string;
      }>;
      review?: string;
    };
    const scoreEmoji =
      (res.score ?? 0) >= 80
        ? "🟢"
        : (res.score ?? 0) >= 50
        ? "🟡"
        : "🔴";
    const lines = [
      `${scoreEmoji} Code Review — Score: ${res.score ?? "N/A"}/100 (${res.language ?? "unknown"})`,
      `\n${res.summary ?? ""}`,
    ];
    if (res.issues?.length) {
      lines.push("\nIssues:");
      for (const issue of res.issues) {
        const line = issue.line ? ` (line ${issue.line})` : "";
        lines.push(
          `  [${issue.severity?.toUpperCase()}] ${issue.type}${line}: ${issue.message}`
        );
        if (issue.suggestion) {
          lines.push(`    → Fix: ${issue.suggestion}`);
        }
      }
    }
    if (res.review) {
      lines.push(`\n${res.review}`);
    }
    return lines.join("\n");
  },
};

const verifyEmail: ToolDef = {
  name: "verify_email",
  title: "Email Verifier",
  description:
    "Verify email addresses with multi-layer validation: " +
    "RFC 5322 format check, live MX record DNS lookup, " +
    "disposable domain detection (150+ providers), and typo suggestions. " +
    "Returns a risk level: low, medium, or high.",
  endpoint: "email-verify",
  price: "$0.005",
  inputSchema: z.object({
    email: z.string().describe("Email address to verify"),
  }),
  formatOutput: (r) => {
    const res = r as {
      valid?: boolean;
      email?: string;
      format?: { valid: boolean; reason?: string };
      mx?: { hasMx: boolean; records?: string[] };
      disposable?: boolean;
      suggestion?: string | null;
      domain?: string;
      riskLevel?: string;
    };
    const icon = res.valid ? "✅" : "❌";
    const riskColor =
      res.riskLevel === "low"
        ? "🟢"
        : res.riskLevel === "medium"
        ? "🟡"
        : "🔴";
    const lines = [
      `${icon} ${res.email} — Risk: ${riskColor} ${res.riskLevel?.toUpperCase()}`,
      `Format valid: ${res.format?.valid ? "Yes" : `No — ${res.format?.reason}`}`,
      `MX records: ${res.mx?.hasMx ? `Yes (${res.mx.records?.join(", ")})` : "None found"}`,
      `Disposable: ${res.disposable ? "⚠️ Yes — throwaway domain" : "No"}`,
    ];
    if (res.suggestion) {
      lines.push(`💡 Did you mean: ${res.suggestion}?`);
    }
    return lines.join("\n");
  },
};

// ─── Export all tools ─────────────────────────────────────────────────────────

export const ALL_TOOLS: ToolDef[] = [
  // 🎨 Creative
  generateImage,
  resizeImage,
  generateMeme,
  generateVideo,
  textToSpeech,
  writeTweet,
  // 📊 Trading & Crypto
  btcSignal,
  getCryptoPrice,
  tokenResearch,
  analyzeWallet,
  cryptoNewsSummary,
  // 📄 Documents
  pdfToMarkdown,
  urlToMarkdown,
  summarizeText,
  // 🌐 Web
  takeScreenshot,
  scrapeWebpage,
  getUrlMetadata,
  checkDomain,
  webSearch,
  // 🛠️ Developer
  generateQrCode,
  validateJson,
  textDiff,
  detectLanguage,
  codeReview,
  verifyEmail,
];

export const TOOL_MAP = new Map(ALL_TOOLS.map((t) => [t.name, t]));
