/**
 * Forum Application registry — THIN Node adapter over the library's own logic.
 *
 * There is NO re-implementation here (the old hand-ported core.mjs/envs.mjs are
 * gone). The forum read layer (recursive `fetchComments`, `fetchCommentsByProfile`,
 * the spam-flag count `fetchSpan`, the reply-tree `getScore`, the type ids)
 * lives ONCE in `src/lib/ergo/*` and is compiled to a single Node-loadable ESM
 * module — `_generated/lib.bundle.mjs` — by `mcp/build.mjs` (`npm run build:mcp`).
 * This file only:
 *
 *   1. re-exports the constants + forum reads verbatim from that bundle,
 *   2. points the bundle's `explorer_uri` / `SPAM_LIMIT` persisted stores at the
 *      configured endpoint (the src reads call `get(explorer_uri)` internally,
 *      so there is no explorerUri argument to thread through), and
 *   3. exposes a few GENERIC reputation-library passthroughs (type list,
 *      proof list, raw box search, block timestamp) directly over
 *      `sigma-reputation-system/node` — the SAME package the bundle + writes use. These
 *      are not forum logic, just a thin surface over the shared dependency.
 *
 * Reuse instead of duplication is the whole point: change a read in `src/` and a
 * rebuild flows it through here, the stdio server and the HTTP `.service` alike.
 */
import * as lib from './_generated/lib.bundle.mjs';
import {
  searchBoxes,
  getTimestampFromBlockId,
  fetchAllProofs
} from 'sigma-reputation-system/node';

export const EXPLORER_API =
  (typeof process !== 'undefined' && process.env && process.env.FORUM_EXPLORER_API) ||
  'https://api.ergoplatform.com';

// Point the library's persisted stores (bundled from src/lib/ergo/envs.ts) at the
// configured environment. The bundled forum reads read these via `get(...)`, so
// setting them here is how the explorer endpoint / spam threshold are injected.
lib.explorer_uri.set(EXPLORER_API);
if (process.env.FORUM_SPAM_LIMIT !== undefined) {
  lib.SPAM_LIMIT.set(String(process.env.FORUM_SPAM_LIMIT));
}

// ── Type ids (digests of the formals) + supply (verbatim, src/lib/ergo/envs.ts via the bundle) ──
export const PROOF_DESCRIPTION_TYPE_ID = lib.PROOF_DESCRIPTION_TYPE_ID;
export const DISCUSSION_TYPE_ID = lib.DISCUSSION_TYPE_ID;
export const COMMENT_TYPE_ID = lib.COMMENT_TYPE_ID;
export const SPAM_FLAG_TYPE_ID = lib.SPAM_FLAG_TYPE_ID;
// The types that the forum knows: the ones of the library and its own (src/lib/ergo/types.ts).
export const forumTypes = lib.forumTypes;
export const PROOF_TOTAL_SUPPLY = lib.PROOF_TOTAL_SUPPLY;

// ── Pure scoring helper (verbatim, src/lib/ergo/commentObject.ts) ────────────
export const getScore = lib.getScore;

// ── Forum reads (verbatim src logic via the bundle) ──────────────────────────
// The `explorerUri` params are accepted for signature compatibility with the
// previous core, but the bundled reads use the `explorer_uri` store set above.
export const fetchComments = (topicId, reply = false) => lib.fetchComments(topicId, reply);
export const fetchCommentsByProfile = (proofTokenId) => lib.fetchCommentsByProfile(proofTokenId);

// ── Ids and contents (verbatim, src/lib/ergo/forumContent.ts via the bundle) ─
export const {
  topicIdFromBytes,
  topicIdFromPair,
  topicObject,
  idToBytes,
  encodeCommentContent,
  commentIdOf,
  checkContentSize,
  checkBytesContent
} = lib;
export const fetchSpamCount = (commentId) => lib.fetchSpan(commentId);

/**
 * Convenience aggregate: fetch a topic's threads and attach each thread's score
 * plus the topic total. The read-only counterpart of the per-comment `getScore`,
 * composed entirely from bundled src functions.
 */
export async function scoreTopic(topicId) {
  const threads = await lib.fetchComments(topicId, false);
  const scored = threads.map((c) => ({ id: c.id, sentiment: c.sentiment, isSpam: c.isSpam, score: lib.getScore(c) }));
  const total = scored.reduce((sum, t) => sum + t.score, 0);
  return { topicId, threadCount: threads.length, total, threads: scored };
}

// ── Generic reputation-library passthroughs (not forum logic) ────────────────
// Thin adapters over `sigma-reputation-system/node` — exposing the underlying library,
// not duplicating its logic. explorerUri defaults to the configured endpoint.

/** The opinion types that the forum knows. The id of a type is the digest of its formal (R4). */
export async function getTypes() {
  return Array.from(lib.forumTypes().values()).map(({ id, name, description, tags, isRepProof }) => ({
    id, name, description, tags, isRepProof
  }));
}

/**
 * Reputation proofs (global, keyless view). The web app's `fetchProfile` is
 * scoped to the connected wallet via the dApp connector; in a Node/HTTP context
 * there is no connector, so this exposes the global proof list (optionally
 * filtered by type ids) via the library's `fetchAllProofs`.
 */
export async function listProofs({ types = [], isSelfDefined = true, limit = 50, offset = 0 } = {}, explorerUri = EXPLORER_API) {
  return fetchAllProofs(explorerUri, isSelfDefined, types, lib.forumTypes(), limit, offset);
}

/**
 * Raw reputation-proof box search — the full power of `searchBoxes` over any
 * combination of filters. `ownerAddress` is a base58 P2PK address (matched on R7).
 */
export async function searchBoxesRaw(
  { tokenId, typeId, objectPointer, isLocked, polarization, content, ownerAddress, limit = 100, offset = 0 } = {},
  explorerUri = EXPLORER_API
) {
  const all = [];
  for await (const batch of searchBoxes(
    explorerUri, tokenId, typeId, objectPointer ? { hex: objectPointer } : undefined, isLocked, polarization, content, ownerAddress, limit, offset
  )) {
    all.push(...batch);
  }
  return all;
}

/** Timestamp (ms) for a block id. */
export async function getBlockTimestamp(blockId, explorerUri = EXPLORER_API) {
  return { blockId, timestamp: await getTimestampFromBlockId(explorerUri, blockId) };
}
