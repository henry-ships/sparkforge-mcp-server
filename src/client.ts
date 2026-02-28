/**
 * SparkForge HTTP Client with x402 Micropayment Support
 *
 * x402 Flow:
 *   1. Send POST request to sparkforge.sh/api/<endpoint>
 *   2. If status 402, parse payment requirements from response body
 *   3. Create and sign an EIP-3009 USDC transfer authorization (Base mainnet)
 *   4. Encode as base64 JSON and resend with X-PAYMENT header
 *   5. Server verifies via PayAI facilitator and returns result
 *
 * Environment variables:
 *   SPARKFORGE_PRIVATE_KEY  — 0x-prefixed Ethereum private key (e.g. 0xabc123...)
 *                             Required for paid endpoints. Base mainnet USDC needed.
 *   SPARKFORGE_BASE_URL     — Override API base URL (default: https://sparkforge.sh)
 */

import {
  createWalletClient,
  http,
  parseUnits,
  type Address,
  type Hex,
  hexToBytes,
  bytesToHex,
  keccak256,
  encodePacked,
  encodeAbiParameters,
  parseAbiParameters,
  concat,
  toHex,
} from "viem";
import { base } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";

// ─── Constants ───────────────────────────────────────────────────────────────

const DEFAULT_BASE_URL = "https://sparkforge.sh";

/** USDC on Base mainnet */
const USDC_ADDRESS_BASE: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

/** USDC on Polygon mainnet */
const USDC_ADDRESS_POLYGON: Address =
  "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359";

/** SparkForge treasury — Base + Polygon (same EVM address) */
const SPARKFORGE_PAYTO: Address = "0x6dC88e65c36c256ed6937f83c4b22CBbBE1894FD";

/** EIP-712 domain name for USDC's transferWithAuthorization */
const USDC_EIP712_NAME = "USD Coin";
const USDC_EIP712_VERSION = "2";

/** transferWithAuthorization typehash */
const TRANSFER_WITH_AUTH_TYPEHASH = keccak256(
  encodePacked(
    ["string"],
    [
      "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)",
    ]
  )
);

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PaymentRequirement {
  scheme: string;
  network: string;
  maxAmountRequired: string;
  resource: string;
  asset: Address;
  payTo: Address;
  description?: string;
}

export interface X402Response {
  x402Version: number;
  error: string;
  accepts: PaymentRequirement[];
}

export interface SparkForgeClientOptions {
  /** 0x-prefixed Ethereum private key. Required for paid endpoints. */
  privateKey?: Hex;
  /** Override API base URL. Default: https://sparkforge.sh */
  baseUrl?: string;
  /** Log payment activity to stderr. Default: false */
  verbose?: boolean;
}

export class SparkForgeError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "SparkForgeError";
  }
}

// ─── Payment signing ─────────────────────────────────────────────────────────

/**
 * Sign a USDC EIP-3009 transferWithAuthorization for Base mainnet.
 * Returns a base64-encoded JSON payload suitable for the X-PAYMENT header.
 */
async function signPayment(
  privateKey: Hex,
  requirement: PaymentRequirement
): Promise<string> {
  const account = privateKeyToAccount(privateKey);

  const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
  const validAfter = BigInt(0);
  const validBefore = BigInt(Math.floor(Date.now() / 1000) + 300); // 5 min window

  const amount = BigInt(requirement.maxAmountRequired);

  // Determine chain ID from network string (e.g. "eip155:8453" → 8453)
  const chainId = parseInt(requirement.network.replace("eip155:", ""), 10);

  // EIP-712 domain for USDC
  const domain = {
    name: USDC_EIP712_NAME,
    version: USDC_EIP712_VERSION,
    chainId,
    verifyingContract: requirement.asset,
  } as const;

  const types = {
    TransferWithAuthorization: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
    ],
  } as const;

  const walletClient = createWalletClient({
    account,
    chain: base,
    transport: http(),
  });

  const signature = await walletClient.signTypedData({
    domain,
    types,
    primaryType: "TransferWithAuthorization",
    message: {
      from: account.address,
      to: requirement.payTo,
      value: amount,
      validAfter,
      validBefore,
      nonce: nonce as Hex,
    },
  });

  const payload = {
    network: requirement.network,
    payload: {
      signature,
      authorization: {
        from: account.address,
        to: requirement.payTo,
        value: requirement.maxAmountRequired,
        validAfter: "0",
        validBefore: validBefore.toString(),
        nonce,
      },
    },
    resource: requirement.resource,
  };

  return Buffer.from(JSON.stringify(payload)).toString("base64");
}

/**
 * Select the best payment requirement from a 402 response.
 * Prefers Base (eip155:8453), then Polygon (eip155:137).
 */
function selectRequirement(
  accepts: PaymentRequirement[]
): PaymentRequirement | null {
  const priority = ["eip155:8453", "eip155:137"];
  for (const network of priority) {
    const req = accepts.find((a) => a.network === network);
    if (req) return req;
  }
  // Fall back to first EVM requirement
  return accepts.find((a) => a.network.startsWith("eip155:")) || null;
}

// ─── SparkForgeClient ─────────────────────────────────────────────────────────

export class SparkForgeClient {
  private readonly baseUrl: string;
  private readonly privateKey: Hex | undefined;
  private readonly verbose: boolean;

  constructor(options: SparkForgeClientOptions = {}) {
    this.baseUrl =
      options.baseUrl ||
      process.env.SPARKFORGE_BASE_URL ||
      DEFAULT_BASE_URL;

    const rawKey = options.privateKey || process.env.SPARKFORGE_PRIVATE_KEY;
    if (rawKey) {
      const key = rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`;
      this.privateKey = key as Hex;
    }

    this.verbose = options.verbose ?? false;
  }

  get hasWallet(): boolean {
    return !!this.privateKey;
  }

  /**
   * Call a SparkForge API endpoint.
   * Automatically handles x402 payment if a private key is configured.
   */
  async call<T = unknown>(
    endpoint: string,
    params: Record<string, unknown> = {}
  ): Promise<T> {
    const url = `${this.baseUrl}/api/${endpoint.replace(/^\//, "")}`;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "sparkforge-mcp-server/1.0.0",
    };

    // First attempt
    let response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(params),
    });

    // Handle x402 payment
    if (response.status === 402) {
      if (!this.privateKey) {
        const body = (await response.json()) as X402Response;
        const req = body.accepts?.[0];
        const price = req
          ? `~${(Number(req.maxAmountRequired) / 1e6).toFixed(4)} USDC`
          : "a small USDC micropayment";
        throw new SparkForgeError(
          "PAYMENT_REQUIRED",
          `This endpoint requires ${price}. ` +
            `Set the SPARKFORGE_PRIVATE_KEY environment variable to a Base mainnet wallet ` +
            `with USDC to enable automatic payments. ` +
            `Get USDC on Base at https://app.uniswap.org or https://bridge.base.org`,
          { endpoint, priceInfo: req }
        );
      }

      // Parse payment requirements
      const body = (await response.json()) as X402Response;

      if (!body.accepts || body.accepts.length === 0) {
        throw new SparkForgeError(
          "INVALID_PAYMENT_RESPONSE",
          "Server returned 402 without payment requirements"
        );
      }

      const requirement = selectRequirement(body.accepts);
      if (!requirement) {
        throw new SparkForgeError(
          "NO_SUPPORTED_NETWORK",
          "No supported payment network found in 402 response. " +
            "SparkForge supports Base (eip155:8453) and Polygon (eip155:137)."
        );
      }

      if (this.verbose) {
        const amount = (Number(requirement.maxAmountRequired) / 1e6).toFixed(4);
        process.stderr.write(
          `[SparkForge] Paying ${amount} USDC on ${requirement.network} for ${endpoint}\n`
        );
      }

      // Sign and send payment
      let paymentHeader: string;
      try {
        paymentHeader = await signPayment(this.privateKey, requirement);
      } catch (err) {
        throw new SparkForgeError(
          "PAYMENT_SIGNING_FAILED",
          `Failed to sign payment: ${(err as Error).message}. ` +
            `Ensure SPARKFORGE_PRIVATE_KEY is a valid 0x-prefixed Ethereum private key.`,
          err
        );
      }

      // Retry with payment header
      response = await fetch(url, {
        method: "POST",
        headers: {
          ...headers,
          "X-PAYMENT": paymentHeader,
        },
        body: JSON.stringify(params),
      });

      if (response.status === 402) {
        const errBody = await response.json().catch(() => ({}));
        throw new SparkForgeError(
          "PAYMENT_REJECTED",
          `Payment was rejected by the server. ` +
            `Ensure your wallet has sufficient USDC on Base mainnet. ` +
            `Details: ${JSON.stringify(errBody)}`,
          errBody
        );
      }
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new SparkForgeError(
        "API_ERROR",
        `SparkForge API error ${response.status}: ${errText}`,
        { status: response.status, endpoint }
      );
    }

    return response.json() as Promise<T>;
  }
}
