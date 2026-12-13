/**
 * Shared forum tool registry — the single source of truth for BOTH transports.
 *
 *   - mcp/server.mjs        imports TOOLS + HANDLERS to serve MCP over stdio.
 *   - .service/server-http.mjs imports the same to serve MCP over Streamable
 *     HTTP, and maps REST_ROUTES onto the same HANDLERS for a plain JSON API.
 *
 * Every read is delegated to core.mjs; every write goes through a Signer
 * (lib.mjs makeSigner, FORUM_SIGNER_MODE=seed|unsigned) and the
 * `sigma-reputation-system/node` `*_with_signer` builders. Writes return a submitted
 * txId (seed mode) or an unsigned EIP-12 tx (unsigned mode) via describeResult.
 */
import {
  create_opinion_with_signer,
  create_proof_with_signer
} from 'sigma-reputation-system/node';

import {
  EXPLORER_API,
  PROOF_DESCRIPTION_TYPE_ID,
  DISCUSSION_TYPE_ID,
  COMMENT_TYPE_ID,
  SPAM_FLAG_TYPE_ID,
  PROOF_TOTAL_SUPPLY,
  fetchComments,
  fetchCommentsByProfile,
  fetchSpamCount,
  scoreTopic,
  getTypes,
  listProofs,
  topicIdFromBytes,
  topicIdFromPair,
  topicObject,
  idToBytes,
  encodeCommentContent,
  checkContentSize,
  checkBytesContent,
  searchBoxesRaw,
  getBlockTimestamp
} from './core.mjs';

import { makeSigner, resolveMainBox, describeResult } from './lib.mjs';

// ── Tool definitions (MCP inputSchema) ──────────────────────────────────────

export const TOOLS = [
  // ----- Reads (no wallet needed) -----
  {
    name: 'get_contract_info',
    description: 'Return the forum type ids (proof-description/discussion/comment/spam-flag): each id is the digest of the formal of the type (R4), the default proof supply, and the configured Ergo explorer.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'get_types',
    description: 'List the opinion types that the forum knows: the ones of the library and its own. The id of a type is the digest of its formal (R4). A type needs no deployment.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'fetch_comments',
    description: 'Fetch all comments for a topic. Top-level threads by default; set reply=true (with the id of a comment as topicId) to fetch that comment\'s replies. Each comment includes its id, its recursive reply tree, spam-flag count, sentiment, and timestamp. The search goes down: from the topic to its comments, and from a comment to its replies.',
    inputSchema: {
      type: 'object',
      properties: {
        topicId: { type: 'string', description: 'Id of the topic in base 16, Hash.type then Hash.value (top level), or the id of the parent comment in base 16 (when reply=true).' },
        reply: { type: 'boolean', description: 'Fetch replies (COMMENT type) instead of top-level threads. Default false.' }
      },
      required: ['topicId'],
      additionalProperties: false
    }
  },
  {
    name: 'fetch_comments_by_proof',
    description: 'Fetch every comment authored by a given reputation proof (token id).',
    inputSchema: {
      type: 'object',
      properties: { proofTokenId: { type: 'string', description: 'Reputation proof token id.' } },
      required: ['proofTokenId'],
      additionalProperties: false
    }
  },
  {
    name: 'fetch_spam_count',
    description: 'Count the spam flags targeting a given comment id.',
    inputSchema: {
      type: 'object',
      properties: { commentId: { type: 'string', description: 'Id of the comment in base 16 (32 bytes).' } },
      required: ['commentId'],
      additionalProperties: false
    }
  },
  {
    name: 'score_topic',
    description: 'Fetch a topic\'s threads and compute each thread\'s reputation score plus the topic total, using the forum scoring rules.',
    inputSchema: {
      type: 'object',
      properties: { topicId: { type: 'string', description: 'Id of the topic in base 16, Hash.type then Hash.value.' } },
      required: ['topicId'],
      additionalProperties: false
    }
  },
  {
    name: 'list_proofs',
    description: 'List reputation proofs (global view). Optionally filter by type ids and self-defined flag.',
    inputSchema: {
      type: 'object',
      properties: {
        types: { type: 'array', items: { type: 'string' }, description: 'Optional type ids (R4) to filter by.' },
        isSelfDefined: { type: 'boolean', description: 'Only self-defined (SELF) proofs. Default true.' },
        limit: { type: 'number', description: 'Max proofs (default 50).' },
        offset: { type: 'number', description: 'Pagination offset (default 0).' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'search_boxes',
    description: 'Raw reputation-proof box search over any combination of reputation token id, type id, object, lock/polarization flags, owner address, or content.',
    inputSchema: {
      type: 'object',
      properties: {
        tokenId: { type: 'string', description: 'Reputation token id (asset filter).' },
        typeId: { type: 'string', description: 'Type id: the digest of the formal of the type (R4).' },
        objectPointer: { type: 'string', description: 'Object (R5), a string in base 16.' },
        isLocked: { type: 'boolean', description: 'First Boolean of R6. The explorer cannot filter it, so the library filters the results.' },
        polarization: { type: 'boolean', description: 'Polarization flag (R8).' },
        content: { type: 'string', description: 'Content substring/JSON to match (R9).' },
        ownerAddress: { type: 'string', description: 'Owner P2PK address (base58, matched on R7).' },
        limit: { type: 'number', description: 'Max boxes (default 100).' },
        offset: { type: 'number', description: 'Pagination offset (default 0).' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_block_timestamp',
    description: 'Return the unix timestamp (ms) for a given block id.',
    inputSchema: {
      type: 'object',
      properties: { blockId: { type: 'string', description: 'Hex block id.' } },
      required: ['blockId'],
      additionalProperties: false
    }
  },

  {
    name: 'topic_id',
    description: 'Calculate the id of a topic: Hash.type then Hash.value of the bytes of a thing, in base 16. Give the bytes as bytesHex (a string in base 16), or give two ids, idA and idB, for a relation between two things: the helper puts them in the order of their bytes.',
    inputSchema: {
      type: 'object',
      properties: {
        bytesHex: { type: 'string', description: 'The bytes of the thing, in base 16.' },
        text: { type: 'string', description: 'A text that names the thing. Its UTF-8 bytes are the bytes of the thing.' },
        idA: { type: 'string', description: 'First id of a relation, in base 16.' },
        idB: { type: 'string', description: 'Second id of a relation, in base 16.' }
      },
      additionalProperties: false
    }
  },

  // ----- Writes (signer from env; seed submits, unsigned returns the tx) -----
  {
    name: 'create_proof',
    description: 'Mint a new reputation proof (a SELF box that mints the proof token). Required before posting. Signing per FORUM_SIGNER_MODE.',
    inputSchema: {
      type: 'object',
      properties: {
        content: { description: 'Description of the proof (string or JSON object). Default {"name":"Anon"}.' },
        totalSupply: { type: 'number', description: `Total reputation tokens to mint (default ${PROOF_TOTAL_SUPPLY}).` },
        typeId: { type: 'string', description: `Type id for the reserve box (default the type proof-description ${PROOF_DESCRIPTION_TYPE_ID}).` },
        sacrificedErg: { type: 'string', description: 'Optional extra ERG (nanoErg, as string) to lock into the proof box.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'post_comment',
    description: 'Post a top-level comment on a topic. Creates a locked opinion against the DISCUSSION type. The object is the topicId, and the content is the object then the text. Spends from the signer\'s proof box (auto-discovered, or pass mainBoxId). Signing per FORUM_SIGNER_MODE.',
    inputSchema: {
      type: 'object',
      properties: {
        topicId: { type: 'string', description: 'Id of the topic to comment on, in base 16 (see topic_id).' },
        text: { type: 'string', description: 'Comment text in CommonMark.' },
        sentiment: { type: 'boolean', description: 'Positive (true) or negative (false). Default true.' },
        mainBoxId: { type: 'string', description: 'Proof box id to spend from. Auto-discovered if omitted.' },
        isLocked: { type: 'boolean', description: 'Lock the comment box (default true).' },
        tokenAmount: { type: 'number', description: 'Reputation tokens to allocate (default 1).' }
      },
      required: ['topicId', 'text'],
      additionalProperties: false
    }
  },
  {
    name: 'reply_to_comment',
    description: 'Reply to a comment. Creates a locked opinion against the COMMENT type. The object is the id of the parent comment, and the content is the object then the text. Signing per FORUM_SIGNER_MODE.',
    inputSchema: {
      type: 'object',
      properties: {
        parentCommentId: { type: 'string', description: 'Id of the comment being replied to, in base 16 (32 bytes).' },
        text: { type: 'string', description: 'Reply text in CommonMark.' },
        sentiment: { type: 'boolean', description: 'Positive (true) or negative (false). Default true.' },
        mainBoxId: { type: 'string', description: 'Proof box id to spend from. Auto-discovered if omitted.' },
        isLocked: { type: 'boolean', description: 'Lock the reply box (default true).' },
        tokenAmount: { type: 'number', description: 'Reputation tokens to allocate (default 1).' }
      },
      required: ['parentCommentId', 'text'],
      additionalProperties: false
    }
  },
  {
    name: 'flag_spam',
    description: 'Flag a comment as spam. Creates a locked opinion against the SPAM_FLAG type pointing at the id of the target comment. Signing per FORUM_SIGNER_MODE.',
    inputSchema: {
      type: 'object',
      properties: {
        targetCommentId: { type: 'string', description: 'Id of the comment to flag as spam, in base 16 (32 bytes).' },
        mainBoxId: { type: 'string', description: 'Proof box id to spend from. Auto-discovered if omitted.' }
      },
      required: ['targetCommentId'],
      additionalProperties: false
    }
  },
  {
    name: 'create_opinion',
    description: 'Low-level: create a reputation opinion of any type (R4 = digest of its formal), spending from a proof box. The generic primitive behind post_comment/reply_to_comment/flag_spam. Signing per FORUM_SIGNER_MODE.',
    inputSchema: {
      type: 'object',
      properties: {
        typeId: { type: 'string', description: 'Type id of the opinion: the digest of its formal (see get_types).' },
        objectPointer: { type: 'string', description: 'The object of the opinion, in base 16. No object if you leave it out.' },
        polarization: { type: 'boolean', description: 'Positive (true) or negative (false).' },
        content: { description: 'Opinion content (string or JSON object).' },
        mainBoxId: { type: 'string', description: 'Proof box id to spend from. Auto-discovered if omitted.' },
        isLocked: { type: 'boolean', description: 'Lock the opinion box (default true).' },
        tokenAmount: { type: 'number', description: 'Reputation tokens to allocate (default 1).' }
      },
      required: ['typeId', 'polarization'],
      additionalProperties: false
    }
  }
];

// ── Handlers (transport-agnostic) ───────────────────────────────────────────

/** The object of an opinion: the bytes of a string in base 16. No object is an empty array. */
function objectBytes(objectPointer) {
  return objectPointer ? idToBytes(objectPointer) : new Uint8Array();
}

async function opinion({ typeId, object = new Uint8Array(), polarization, content = null, mainBoxId, isLocked = true, tokenAmount = 1 }) {
  if (content instanceof Uint8Array) await checkBytesContent();
  const signer = makeSigner();
  const main_box = await resolveMainBox(signer, mainBoxId, EXPLORER_API);
  const result = await create_opinion_with_signer(
    signer, EXPLORER_API, tokenAmount, typeId, object, polarization, content, isLocked, main_box
  );
  return describeResult(result);
}

/** The object and the content of a comment or a reply: the content is the object, then the text. */
function commentContent(object, text) {
  const content = encodeCommentContent(object, text);
  checkContentSize(content);
  return content;
}

function commentObject(commentId) {
  const object = idToBytes(commentId);
  if (object.length !== 32) throw new Error(`The id of a comment has 32 bytes. Got ${object.length}.`);
  return object;
}

export const HANDLERS = {
  // Reads
  get_contract_info: async () => ({
    explorerUri: EXPLORER_API,
    proofDescriptionTypeId: PROOF_DESCRIPTION_TYPE_ID,
    discussionTypeId: DISCUSSION_TYPE_ID,
    commentTypeId: COMMENT_TYPE_ID,
    spamFlagTypeId: SPAM_FLAG_TYPE_ID,
    proofTotalSupply: PROOF_TOTAL_SUPPLY
  }),
  get_types: async () => getTypes(),
  fetch_comments: async ({ topicId, reply = false }) => fetchComments(topicId, reply, EXPLORER_API),
  fetch_comments_by_proof: async ({ proofTokenId }) => fetchCommentsByProfile(proofTokenId, EXPLORER_API),
  fetch_spam_count: async ({ commentId }) => ({ commentId, spamFlags: await fetchSpamCount(commentId, EXPLORER_API) }),
  score_topic: async ({ topicId }) => scoreTopic(topicId, EXPLORER_API),
  list_proofs: async (args = {}) => listProofs(args, EXPLORER_API),
  search_boxes: async (args = {}) => searchBoxesRaw(args, EXPLORER_API),
  get_block_timestamp: async ({ blockId }) => getBlockTimestamp(blockId, EXPLORER_API),
  topic_id: async ({ bytesHex, text, idA, idB } = {}) => {
    if (idA !== undefined || idB !== undefined) {
      if (idA === undefined || idB === undefined) throw new Error('Give both idA and idB.');
      return { topicId: topicIdFromPair(idA, idB) };
    }
    if (bytesHex !== undefined) return { topicId: topicIdFromBytes(idToBytes(bytesHex)) };
    if (text !== undefined) return { topicId: topicIdFromBytes(new TextEncoder().encode(text)) };
    throw new Error('Give bytesHex, text, or idA and idB.');
  },

  // Writes
  create_proof: async ({ content = null, totalSupply, typeId, sacrificedErg } = {}) => {
    const signer = makeSigner();
    const result = await create_proof_with_signer(
      signer,
      EXPLORER_API,
      totalSupply ?? PROOF_TOTAL_SUPPLY,
      typeId ?? PROOF_DESCRIPTION_TYPE_ID,
      content ?? { name: 'Anon' },
      sacrificedErg ? BigInt(sacrificedErg) : 0n
    );
    return describeResult(result);
  },
  post_comment: async ({ topicId, text, sentiment = true, mainBoxId, isLocked = true, tokenAmount = 1 }) => {
    const object = topicObject(topicId);
    return opinion({ typeId: DISCUSSION_TYPE_ID, object, polarization: sentiment, content: commentContent(object, text), mainBoxId, isLocked, tokenAmount });
  },
  reply_to_comment: async ({ parentCommentId, text, sentiment = true, mainBoxId, isLocked = true, tokenAmount = 1 }) => {
    const object = commentObject(parentCommentId);
    return opinion({ typeId: COMMENT_TYPE_ID, object, polarization: sentiment, content: commentContent(object, text), mainBoxId, isLocked, tokenAmount });
  },
  flag_spam: async ({ targetCommentId, mainBoxId }) =>
    opinion({ typeId: SPAM_FLAG_TYPE_ID, object: commentObject(targetCommentId), polarization: true, content: null, mainBoxId, isLocked: true, tokenAmount: 1 }),
  create_opinion: async ({ objectPointer, ...args }) => opinion({ ...args, object: objectBytes(objectPointer) })
};

// ── REST route table (used by the HTTP service) ─────────────────────────────
// Maps clean JSON routes onto the same handlers. `arg` extracts handler args
// from path params (p), query (q), and JSON body (b).

export const REST_ROUTES = [
  { method: 'GET', path: '/api/contract-info', handler: 'get_contract_info', arg: () => ({}) },
  { method: 'GET', path: '/api/types', handler: 'get_types', arg: () => ({}) },
  { method: 'GET', path: '/api/comments', handler: 'fetch_comments', arg: ({ q }) => ({ topicId: q.topicId, reply: q.reply === 'true' }) },
  { method: 'GET', path: '/api/proofs', handler: 'list_proofs', arg: ({ q }) => ({
      types: q.types ? q.types.split(',').filter(Boolean) : [],
      isSelfDefined: q.isSelfDefined === undefined ? true : q.isSelfDefined === 'true',
      limit: q.limit ? Number(q.limit) : 50,
      offset: q.offset ? Number(q.offset) : 0
    }) },
  { method: 'GET', path: '/api/proofs/:proofTokenId/comments', handler: 'fetch_comments_by_proof', arg: ({ p }) => ({ proofTokenId: p.proofTokenId }) },
  { method: 'GET', path: '/api/comments/:commentId/spam', handler: 'fetch_spam_count', arg: ({ p }) => ({ commentId: p.commentId }) },
  { method: 'GET', path: '/api/topics/:topicId/score', handler: 'score_topic', arg: ({ p }) => ({ topicId: p.topicId }) },
  { method: 'GET', path: '/api/boxes', handler: 'search_boxes', arg: ({ q }) => ({
      tokenId: q.tokenId, typeId: q.typeId, objectPointer: q.objectPointer,
      isLocked: q.isLocked === undefined ? undefined : q.isLocked === 'true',
      polarization: q.polarization === undefined ? undefined : q.polarization === 'true',
      content: q.content, ownerAddress: q.ownerAddress,
      limit: q.limit ? Number(q.limit) : 100, offset: q.offset ? Number(q.offset) : 0
    }) },
  { method: 'GET', path: '/api/blocks/:blockId/timestamp', handler: 'get_block_timestamp', arg: ({ p }) => ({ blockId: p.blockId }) },

  { method: 'POST', path: '/api/proof', handler: 'create_proof', arg: ({ b }) => b },
  { method: 'POST', path: '/api/topic-id', handler: 'topic_id', arg: ({ b }) => b },
  { method: 'POST', path: '/api/comments', handler: 'post_comment', arg: ({ b }) => b },
  { method: 'POST', path: '/api/replies', handler: 'reply_to_comment', arg: ({ b }) => b },
  { method: 'POST', path: '/api/spam-flags', handler: 'flag_spam', arg: ({ b }) => b },
  { method: 'POST', path: '/api/opinions', handler: 'create_opinion', arg: ({ b }) => b }
];
