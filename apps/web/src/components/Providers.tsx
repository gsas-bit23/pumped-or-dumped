"use client";
import { useMemo } from "react";
import { WalletProvider } from "@solana/wallet-adapter-react";

/** Wallet Standard wallets (Phantom, Solflare, Backpack…) are auto-detected. */
export default function Providers({ children }: { children: React.ReactNode }) {
  const wallets = useMemo(() => [], []);
  return (
    <WalletProvider wallets={wallets} autoConnect={false}>
      {children}
    </WalletProvider>
  );
}
