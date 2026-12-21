import {
  Account,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

/**
 * T-301 runtime spike: verifies whether `@stellar/stellar-sdk` 17.5.0
 * can generate an Ed25519 keypair, construct a Testnet Transaction, sign XDR,
 * and verify the Ed25519 signature inside Cloudflare Workers (`workerd`).
 */
export function runSigningSpike(): {
  ok: boolean;
  publicKey: string;
  signedXdrBytes: number;
  txHashHex: string;
  signatureValid: boolean;
  error?: string;
} {
  try {
    const kp = Keypair.random();
    const account = new Account(kp.publicKey(), "100");
    const tx = new TransactionBuilder(account, {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(Operation.setOptions({ homeDomain: "taronfi.test" }))
      .setTimeout(30)
      .build();

    tx.sign(kp);
    const signedXdr = tx.toXDR();
    const txHash = tx.hash();
    const envelope = xdr.TransactionEnvelope.fromXDR(signedXdr, "base64");
    const v1 = envelope.value;
    const sigBytes =
      "signatures" in v1 && v1.signatures[0]
        ? v1.signatures[0].signature
        : new Uint8Array();
    const signatureValid = kp.verify(txHash, sigBytes);

    return {
      ok: signatureValid,
      publicKey: kp.publicKey(),
      signedXdrBytes: signedXdr.length,
      txHashHex: Array.from(txHash)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join(""),
      signatureValid,
    };
  } catch (err) {
    return {
      ok: false,
      publicKey: "",
      signedXdrBytes: 0,
      txHashHex: "",
      signatureValid: false,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    };
  }
}
