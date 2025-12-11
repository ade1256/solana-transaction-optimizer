import {
  AddressLookupTableAccount,
  Connection,
  Keypair,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";

// ============================================================================
// TRANSACTION CHUNKING BUILDERS
// ============================================================================

/**
 * buildTxChunkManySigners
 * -------------------------------------------------------
 * SCOPE:
 * - Digunakan saat transaksi memiliki banyak signer (Keypair).
 * - Tujuan: membagi signer + instruksi menjadi batch agar tidak melebihi
 *   batas ukuran VersionedTransaction (~1232 raw bytes).
 * - Setiap batch akan menghasilkan 1 VersionedTransaction.
 * - Setiap transaksi ditandatangani oleh payer + batch signer.
 * - Cocok untuk "bundle wallet sweeping" atau multi-wallet draining.
 */
export const buildTxChunkManySigners = async (
  chunkSize: number,
  priorityFeeIx: TransactionInstruction[],
  transferInstructions: TransactionInstruction[],
  bundlerSigners: Keypair[],
  payerKeypair: Keypair,
  lookupTableAccount: AddressLookupTableAccount,
  connection: Connection
): Promise<VersionedTransaction[]> => {
  const totalChunks = Math.ceil(bundlerSigners.length / chunkSize);
  const txList: VersionedTransaction[] = new Array(totalChunks);
  const priorityFeeLength = priorityFeeIx.length;

  // Pre-allocate arrays to avoid repeated allocations
  for (let i = 0; i < bundlerSigners.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, bundlerSigners.length);
    const instructionChunk = transferInstructions.slice(i, end);
    const signerChunk = bundlerSigners.slice(i, end);
    const chunkIndex = Math.floor(i / chunkSize);

    const { blockhash } = await connection.getLatestBlockhash();

    // Pre-allocate batch instructions array
    const batchInstructions = new Array(priorityFeeLength + instructionChunk.length);
    let idx = 0;
    for (let j = 0; j < priorityFeeLength; j++) {
      batchInstructions[idx++] = priorityFeeIx[j];
    }
    for (let j = 0; j < instructionChunk.length; j++) {
      batchInstructions[idx++] = instructionChunk[j];
    }

    const msg = new TransactionMessage({
      payerKey: payerKeypair.publicKey,
      recentBlockhash: blockhash,
      instructions: batchInstructions,
    }).compileToV0Message([lookupTableAccount]);

    const vtx = new VersionedTransaction(msg);
    vtx.sign([payerKeypair, ...signerChunk]);

    txList[chunkIndex] = vtx;
  }

  return txList;
};

/**
 * buildTxChunkSingleSigner
 * -------------------------------------------------------
 * SCOPE:
 * - Digunakan jika transaksi memiliki banyak instruksi,
 *   tetapi hanya 1 signer (payer).
 * - Tujuan: membagi instruksi menjadi beberapa transaksi kecil
 *   agar tidak melebihi limit transaction size.
 * - Cocok untuk sweeping banyak transfer dari satu wallet,
 *   atau transaksi besar dengan ALT.
 */
export const buildTxChunkSingleSigner = async (
  chunkSize: number,
  priorityFeeIx: TransactionInstruction[],
  transferInstructions: TransactionInstruction[],
  payerKeypair: Keypair,
  lookupTableAccount: AddressLookupTableAccount,
  connection: Connection
): Promise<VersionedTransaction[]> => {
  const totalChunks = Math.ceil(transferInstructions.length / chunkSize);
  const txList: VersionedTransaction[] = new Array(totalChunks);
  const priorityFeeLength = priorityFeeIx.length;

  for (let i = 0; i < transferInstructions.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, transferInstructions.length);
    const instructionChunk = transferInstructions.slice(i, end);
    const chunkIndex = Math.floor(i / chunkSize);

    const { blockhash } = await connection.getLatestBlockhash();

    // Pre-allocate batch instructions array
    const batchInstructions = new Array(priorityFeeLength + instructionChunk.length);
    let idx = 0;
    for (let j = 0; j < priorityFeeLength; j++) {
      batchInstructions[idx++] = priorityFeeIx[j];
    }
    for (let j = 0; j < instructionChunk.length; j++) {
      batchInstructions[idx++] = instructionChunk[j];
    }

    const msg = new TransactionMessage({
      payerKey: payerKeypair.publicKey,
      recentBlockhash: blockhash,
      instructions: batchInstructions,
    }).compileToV0Message([lookupTableAccount]);

    const vtx = new VersionedTransaction(msg);
    vtx.sign([payerKeypair]);

    txList[chunkIndex] = vtx;
  }

  return txList;
};

/**
 * buildTxChunkByInstruction
 * -------------------------------------------------------
 * SCOPE:
 * - Digunakan saat instruksi sangat besar (misalnya banyak transfer SPL,
 *   banyak CPI, atau banyak metadata calls).
 * - Signer bisa 1 atau lebih, tetapi chunking hanya berdasarkan jumlah instruksi.
 * - Cocok untuk batch token payments / multi-token transfers.
 */
export const buildTxChunkByInstruction = async (
  chunkSize: number,
  priorityFeeIx: TransactionInstruction[],
  transferInstructions: TransactionInstruction[],
  signers: Keypair[],
  payerKeypair: Keypair,
  lookupTableAccount: AddressLookupTableAccount,
  connection: Connection
): Promise<VersionedTransaction[]> => {
  const totalChunks = Math.ceil(transferInstructions.length / chunkSize);
  const txList: VersionedTransaction[] = new Array(totalChunks);
  const priorityFeeLength = priorityFeeIx.length;

  for (let i = 0; i < transferInstructions.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, transferInstructions.length);
    const instructionChunk = transferInstructions.slice(i, end);
    const chunkIndex = Math.floor(i / chunkSize);

    const { blockhash } = await connection.getLatestBlockhash();

    // Pre-allocate batch instructions array
    const batchInstructions = new Array(priorityFeeLength + instructionChunk.length);
    let idx = 0;
    for (let j = 0; j < priorityFeeLength; j++) {
      batchInstructions[idx++] = priorityFeeIx[j];
    }
    for (let j = 0; j < instructionChunk.length; j++) {
      batchInstructions[idx++] = instructionChunk[j];
    }

    const msg = new TransactionMessage({
      payerKey: payerKeypair.publicKey,
      recentBlockhash: blockhash,
      instructions: batchInstructions,
    }).compileToV0Message([lookupTableAccount]);

    const vtx = new VersionedTransaction(msg);
    vtx.sign([payerKeypair, ...signers]);

    txList[chunkIndex] = vtx;
  }

  return txList;
};

/**
 * buildTxChunkSmart
 * -------------------------------------------------------
 * SCOPE:
 * - Builder general-purpose untuk kasus dinamis:
 *   otomatis memutuskan chunk berdasarkan:
 *   - jika signer > 1 → chunk by signer
 *   - jika signer = 1 → chunk by instruction
 * - Memudahkan penggunaan tanpa mikir strategi chunking.
 */
export const buildTxChunkSmart = async (
  chunkSize: number,
  priorityFeeIx: TransactionInstruction[],
  transferInstructions: TransactionInstruction[],
  signers: Keypair[],
  payerKeypair: Keypair,
  lookupTableAccount: AddressLookupTableAccount,
  connection: Connection
): Promise<VersionedTransaction[]> => {
  if (signers.length > 1) {
    return buildTxChunkManySigners(
      chunkSize,
      priorityFeeIx,
      transferInstructions,
      signers,
      payerKeypair,
      lookupTableAccount,
      connection
    );
  }

  return buildTxChunkSingleSigner(
    chunkSize,
    priorityFeeIx,
    transferInstructions,
    payerKeypair,
    lookupTableAccount,
    connection
  );
};

/**
 * buildTxChunkDynamic
 * -------------------------------------------------------
 * SCOPE:
 * - Membuat transaction chunk otomatis dengan adaptive sizing
 * - Jika ukuran > maxBytes, chunk akan diperkecil otomatis
 * - Menghasilkan banyak transaction yang sudah signed
 * - Lebih efisien untuk kasus dengan ukuran instruksi yang bervariasi
 */
export const buildTxChunkDynamic = async ({
  instructions,
  signers,
  payer,
  alts = [],
  priorityFeeIx = [],
  connection,
  maxBytes = 1232,
  initialChunkSize = 10,
}: {
  instructions: TransactionInstruction[];
  signers: Keypair[];
  payer: Keypair;
  alts?: AddressLookupTableAccount[];
  priorityFeeIx?: TransactionInstruction[];
  connection: Connection;
  maxBytes?: number;
  initialChunkSize?: number;
}): Promise<VersionedTransaction[]> => {
  const txList: VersionedTransaction[] = [];
  const priorityFeeLength = priorityFeeIx.length;

  let cursor = 0;
  let chunkSize = initialChunkSize;

  while (cursor < instructions.length) {
    const end = Math.min(cursor + chunkSize, instructions.length);
    const slice = instructions.slice(cursor, end);
    const signerSlice = signers.slice(cursor, end);

    const { blockhash } = await connection.getLatestBlockhash();

    // Pre-allocate batch instructions array
    const batchInstructions = new Array(priorityFeeLength + slice.length);
    let idx = 0;
    for (let j = 0; j < priorityFeeLength; j++) {
      batchInstructions[idx++] = priorityFeeIx[j];
    }
    for (let j = 0; j < slice.length; j++) {
      batchInstructions[idx++] = slice[j];
    }

    const msg = new TransactionMessage({
      payerKey: payer.publicKey,
      recentBlockhash: blockhash,
      instructions: batchInstructions,
    }).compileToV0Message(alts);

    const tx = new VersionedTransaction(msg);
    tx.sign([payer, ...signerSlice]);

    // Optimize: use serialize() directly instead of Buffer.from()
    const serialized = tx.serialize();
    const txSize = serialized.length;

    // Jika terlalu besar, kecilkan chunk
    if (txSize > maxBytes) {
      if (chunkSize === 1) {
        throw new Error(`Instruction single size exceeded ${maxBytes} bytes`);
      }
      chunkSize = Math.max(1, Math.floor(chunkSize / 2));
      continue;
    }

    txList.push(tx);
    cursor += chunkSize;
    chunkSize = initialChunkSize;
  }

  return txList;
};

/**
 * streamTxChunksGenerator
 * -------------------------------------------------------
 * SCOPE:
 * - Async generator untuk membuat transaksi dalam bentuk streaming
 * - Tidak memakan memori banyak (lazy evaluation)
 * - Mendukung ribuan signer & instruction
 * - Cocok untuk processing transaksi dalam jumlah sangat besar
 */
export async function* streamTxChunksGenerator({
  chunkSize,
  instructions,
  signers,
  payer,
  alts = [],
  priorityFeeIx = [],
  connection,
}: {
  chunkSize: number;
  instructions: TransactionInstruction[];
  signers: Keypair[];
  payer: Keypair;
  alts?: AddressLookupTableAccount[];
  priorityFeeIx?: TransactionInstruction[];
  connection: Connection;
}): AsyncGenerator<VersionedTransaction, void, unknown> {
  const priorityFeeLength = priorityFeeIx.length;

  for (let i = 0; i < instructions.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, instructions.length);
    const ixChunk = instructions.slice(i, end);
    const signerChunk = signers.slice(i, end);

    const { blockhash } = await connection.getLatestBlockhash();

    // Pre-allocate batch instructions array
    const batchInstructions = new Array(priorityFeeLength + ixChunk.length);
    let idx = 0;
    for (let j = 0; j < priorityFeeLength; j++) {
      batchInstructions[idx++] = priorityFeeIx[j];
    }
    for (let j = 0; j < ixChunk.length; j++) {
      batchInstructions[idx++] = ixChunk[j];
    }

    const msg = new TransactionMessage({
      payerKey: payer.publicKey,
      recentBlockhash: blockhash,
      instructions: batchInstructions,
    }).compileToV0Message(alts);

    const tx = new VersionedTransaction(msg);
    tx.sign([payer, ...signerChunk]);

    yield tx; // STREAM keluar satu per satu
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * sendTxParallel
 * -------------------------------------------------------
 * Mengirim banyak transaksi dalam mode paralel
 * Tidak menunggu transaksi lain selesai (fire and forget)
 */
export const sendTxParallel = async ({
  txList,
  connection,
}: {
  txList: VersionedTransaction[];
  connection: Connection;
}): Promise<string[]> => {
  return Promise.all(
    txList.map((tx) =>
      connection.sendTransaction(tx, {
        skipPreflight: true,
        maxRetries: 0,
      })
    )
  );
};

/**
 * estimateGasCost
 * -------------------------------------------------------
 * Menghitung fee berdasarkan compute units dan price
 */
export const estimateGasCost = ({
  computeUnitLimit,
  computeUnitPriceMicroLamports,
}: {
  computeUnitLimit: number;
  computeUnitPriceMicroLamports: number;
}): number => {
  return computeUnitLimit * computeUnitPriceMicroLamports;
};

/**
 * calculateTxSize
 * -------------------------------------------------------
 * Menghitung ukuran bytes transaksi VersionedTransaction
 * Optimized: langsung return length tanpa intermediate buffer
 */
export const calculateTxSize = (tx: VersionedTransaction): number => {
  return tx.serialize().length;
};

