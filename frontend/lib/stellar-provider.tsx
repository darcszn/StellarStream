"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { signTransaction } from "@stellar/freighter-api";
import { useWallet } from "./wallet-context";
import { useToast } from "./toast";

export type TransactionType = "create_stream" | "withdraw" | "cancel_stream";

export interface WithdrawMeta {
  amount: string;
  token: string;
}

export interface StellarContextType {
  submitTransaction(
    xdr: string,
    type: TransactionType,
    meta?: WithdrawMeta
  ): Promise<{ txHash: string }>;
  isSubmitting: boolean;
  lastResult: { txHash: string } | null;
}

const StellarContext = createContext<StellarContextType | undefined>(undefined);

const HORIZON_URL = "https://horizon.stellar.org/transactions";

class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

class StellarOpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StellarOpError";
  }
}

export function xdrErrorToMessage(code: string): string {
  const map: Record<string, string> = {
    tx_failed: "Transaction failed — one or more operations did not succeed",
    tx_too_early: "Transaction submitted too early — please try again",
    tx_too_late: "Transaction expired — please try again",
    tx_missing_operation: "Transaction is missing required operations",
    tx_bad_seq: "Transaction sequence number is incorrect",
    tx_bad_auth: "Insufficient authorization for this transaction",
    tx_insufficient_balance: "Insufficient balance to complete this transaction",
    tx_no_source_account: "Source account not found on the network",
    tx_insufficient_fee: "Transaction fee is too low",
    tx_bad_auth_extra: "Transaction has unused authorization signatures",
    tx_internal_error: "An internal Stellar network error occurred",
    op_underfunded: "Insufficient funds for this operation",
    op_low_reserve: "Account balance would fall below minimum reserve",
    op_no_trust: "Trustline does not exist for this asset",
    op_not_authorized: "Account is not authorized to hold this asset",
    op_line_full: "Destination trustline is at capacity",
    op_no_issuer: "Asset issuer account not found",
  };
  return map[code] ?? "Transaction failed — please try again";
}

async function signWithFreighter(xdr: string, network: string): Promise<string> {
  const result = await signTransaction(xdr, { networkPassphrase: network });
  if ("error" in result && result.error) {
    throw new Error(result.error);
  }
  return (result as { signedTxXdr: string }).signedTxXdr;
}

async function signWithXBull(xdr: string): Promise<string> {
  if (!window.xBull) {
    throw new Error("xBull wallet is not installed");
  }
  const xbull = window.xBull as unknown as {
    sign: (params: { xdr: string }) => Promise<{ signedXDR: string }>;
  };
  if (typeof xbull.sign !== "function") {
    throw new Error("xBull wallet does not support signing");
  }
  const result = await xbull.sign({ xdr });
  return result.signedXDR;
}

async function submitToHorizon(signedXdr: string): Promise<string> {
  const body = new URLSearchParams({ tx: signedXdr });
  let response: Response;
  try {
    response = await fetch(HORIZON_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
  } catch {
    throw new NetworkError("Network error — please check your connection");
  }

  const data = await response.json();

  if (!response.ok) {
    const resultCode: string =
      data?.extras?.result_codes?.transaction ??
      data?.extras?.result_codes?.operations?.[0] ??
      "tx_failed";
    throw new StellarOpError(xdrErrorToMessage(resultCode));
  }

  return data.hash as string;
}

export function StellarProvider({ children }: { children: React.ReactNode }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<{ txHash: string } | null>(null);
  const { walletType, network } = useWallet();
  const toast = useToast();

  const submitTransaction = useCallback(
    async (
      xdr: string,
      type: TransactionType,
      meta?: WithdrawMeta
    ): Promise<{ txHash: string }> => {
      if (isSubmitting) {
        return { txHash: "" };
      }

      setIsSubmitting(true);
      try {
        let signedXdr: string;
        try {
          if (walletType === "freighter") {
            signedXdr = await signWithFreighter(
              xdr,
              network ?? "Public Global Stellar Network ; September 2015"
            );
          } else if (walletType === "xbull") {
            signedXdr = await signWithXBull(xdr);
          } else {
            throw new Error("No wallet connected");
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const isRejection =
            message.toLowerCase().includes("reject") ||
            message.toLowerCase().includes("cancel") ||
            message.toLowerCase().includes("denied") ||
            message.toLowerCase().includes("user declined");
          toast.transactionFailed(
            isRejection ? "Transaction rejected by user" : message
          );
          return { txHash: "" };
        }

        const txHash = await submitToHorizon(signedXdr);

        if (type === "create_stream") {
          toast.streamCreated(txHash);
        } else if (type === "withdraw" && meta) {
          toast.withdrawalSuccess(meta.amount, meta.token, txHash);
        }

        const result = { txHash };
        setLastResult(result);
        return result;
      } catch (err) {
        if (err instanceof NetworkError) {
          toast.transactionFailed(err.message);
        } else if (err instanceof StellarOpError) {
          toast.transactionFailed(err.message);
        } else {
          const message =
            err instanceof Error
              ? err.message
              : "Transaction failed — please try again";
          toast.transactionFailed(message);
        }
        return { txHash: "" };
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, walletType, network, toast]
  );

  return (
    <StellarContext.Provider value={{ submitTransaction, isSubmitting, lastResult }}>
      {children}
    </StellarContext.Provider>
  );
}

export function useStellar(): StellarContextType {
  const context = useContext(StellarContext);
  if (context === undefined) {
    throw new Error("useStellar must be used within a StellarProvider");
  }
  return context;
}
