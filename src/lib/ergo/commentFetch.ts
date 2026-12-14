import { get } from 'svelte/store';
import { type Comment } from './commentObject';
import { hexToBytes } from './utils';
import { COMMENT_TYPE_ID, DISCUSSION_TYPE_ID, explorer_uri, SPAM_FLAG_TYPE_ID, SPAM_LIMIT } from './envs';
import { forumTypes } from './types';
import { type ReputationProof } from './object';
import { reputation_proof, user_proofs } from './store';
import { renderCommonMark } from './markdown';
import { commentIdOf, decodeCommentContent, idToBytes } from './forumContent';
import {
  getTimestampFromBlockId,
  searchBoxes,
  fetchAllUserProofs,
  parseR6
} from "sigma-reputation-system";

// Minimal definition of the Explorer API response for a box
interface ApiBox {
  boxId: string;
  value: string | number;
  ergoTree: string;
  assets: { tokenId: string; amount: string | number; }[];
  creationHeight: number;
  blockId: string;
  additionalRegisters: {
    [key: string]: {
      serializedValue: string;
      renderedValue?: string;
    };
  };
  index: number;
  transactionId: string;
}

// In mode id, R9 holds the digest of the content, and the forum has no store of contents to get it from.
// The comments of the forum are published in mode inline (see commentStore.ts), so this is for the
// boxes of other applications. The other registers of the box still count.
const TEXT_BY_DIGEST = "[The text of this comment is stored by its digest and is not available here]";

function isContentById(box: ApiBox): boolean {
  return parseR6(box.additionalRegisters.R6?.serializedValue)?.content_digest === true;
}

/**
 * The id and the text of a comment (a box of the type discussion or comment).
 * In mode inline, R9 is the content: the object, then the text. The id is the digest of the content.
 * In mode id, R9 is the id, and the text is not available.
 * Null if the box is not a comment: its content does not start with its object.
 */
function readCommentBox(box: ApiBox): { id: string; text: string } | null {
  const r9 = box.additionalRegisters.R9?.renderedValue ?? "";
  if (isContentById(box)) {
    return /^[0-9a-fA-F]{64}$/.test(r9) ? { id: r9.toLowerCase(), text: TEXT_BY_DIGEST } : null;
  }
  const object = hexToBytes(box.additionalRegisters.R5?.renderedValue ?? "");
  const content = hexToBytes(r9);
  if (!object || !content) return null;
  const text = decodeCommentContent(content, object);
  return text === null ? null : { id: commentIdOf(content), text };
}

/** The weight of a box for its comment: the amount of the proof token, with the sign of its polarity. */
function signedWeight(box: ApiBox): number {
  const amount = Number(box.assets?.[0]?.amount ?? 0);
  return box.additionalRegisters.R8?.renderedValue === 'true' ? amount : -amount;
}

/**
 * Searches the blockchain for all spam flags of a comment.
 * `comment_id` is the opinion id of the comment, in base 16.
 */
export async function fetchSpan(comment_id: string): Promise<number> {
  let amount: number = 0;

  try {
    const boxesGenerator = searchBoxes(
      get(explorer_uri),
      undefined,
      SPAM_FLAG_TYPE_ID,
      idToBytes(comment_id),
      true // is_locked: the first Boolean of R6 (the library filters it on the client)
    );

    for await (const boxes of boxesGenerator) {
      // The content of a spam flag is empty: we just count the boxes.
      amount += boxes.length;
    }

    return amount;

  } catch (error) {
    console.error('Error while searching spam flags:', error);
    return 0;
  }
}

/**
 * Searches the blockchain for the comments of an object: the comments on a topic
 * (`reply` false: the object is the id of the topic) or the replies to a comment
 * (`reply` true: the object is the opinion id of the comment). The search goes down:
 * from the object to the comments that name it.
 * Two boxes with the same content are one comment. Their weights add, and the sign
 * of the sum gives the sentiment.
 */
export async function fetchComments(discussion: string, reply: boolean = false): Promise<Comment[]> {
  console.log("fetchComments", { discussion }, reply)

  try {
    const found = new Map<string, { comment: Comment; weight: number }>();

    const boxesGenerator = searchBoxes(
      get(explorer_uri),
      undefined,
      reply ? COMMENT_TYPE_ID : DISCUSSION_TYPE_ID,
      idToBytes(discussion)
    );

    for await (const boxes of boxesGenerator) {
      for (const box of boxes as ApiBox[]) {
        if (!box.assets?.length) continue;

        const read = readCommentBox(box);
        if (!read) continue;

        const weight = signedWeight(box);
        const same = found.get(read.id);
        if (same) {
          same.weight += weight;
          continue;
        }

        const number_of_spans = await fetchSpan(read.id);
        const isSpam = number_of_spans > Number(get(SPAM_LIMIT));

        const comment: Comment = {
          id: read.id,
          discussion: discussion,
          authorProfileTokenId: box.assets[0].tokenId,
          text: await renderCommonMark(read.text),
          timestamp: await getTimestampFromBlockId(get(explorer_uri), box.blockId),
          isSpam: isSpam,
          replies: await fetchComments(read.id, true),
          tx: box.transactionId,
          posting: false,
          sentiment: weight > 0
        };
        found.set(read.id, { comment, weight });
      }
    }

    const comments = [...found.values()].map(({ comment, weight }) => ({
      ...comment,
      sentiment: weight === 0 ? comment.sentiment : weight > 0
    }));
    comments.sort((a, b) => b.timestamp - a.timestamp);

    return comments;

  } catch (error) {
    console.error('Error while fetching comments:', error);
    return [];
  }
}

/**
 * Searches the blockchain for all comments made by a specific reputation proof (a profile
 * in the user interface).
 */
export async function fetchCommentsByProfile(profileTokenId: string): Promise<Comment[]> {
  console.log("fetchCommentsByProfile", { profileTokenId });
  let comments: Comment[] = [];

  try {
    const boxesGenerator = searchBoxes(
      get(explorer_uri),
      profileTokenId,
      COMMENT_TYPE_ID
    );

    for await (const boxes of boxesGenerator) {
      for (const box of boxes as ApiBox[]) {
        console.log("box", box)
        if (!box.assets?.length) {
          console.log("No assets", box)
          continue;
        }

        if (box.assets[0].tokenId !== profileTokenId) {
          console.log("Not the profile token", box.assets[0].tokenId, profileTokenId)
          continue;
        }

        const read = readCommentBox(box);
        if (!read || !read.text) {
          console.log("Not a comment, or no text", box)
          continue;
        }

        let discussionId = "Unknown";
        if (box.additionalRegisters.R5?.renderedValue) {
          discussionId = box.additionalRegisters.R5.renderedValue;
        }

        const number_of_spans = await fetchSpan(read.id);
        const isSpam = number_of_spans > Number(get(SPAM_LIMIT));

        const comment: Comment = {
          id: read.id,
          discussion: discussionId,
          authorProfileTokenId: profileTokenId,
          text: await renderCommonMark(read.text),
          timestamp: await getTimestampFromBlockId(get(explorer_uri), box.blockId),
          isSpam: isSpam,
          replies: [],
          tx: box.transactionId,
          posting: false,
          sentiment: box.additionalRegisters.R8?.renderedValue === 'true'
        };

        comments.push(comment);
      }
    }

    comments.sort((a, b) => b.timestamp - a.timestamp);
    return comments;

  } catch (error) {
    console.error('Error while fetching profile comments:', error);
    return [];
  }
}

/**
 * Fetches the full ReputationProof object for the connected user (the profile in the user interface).
 * @param ergo The connected wallet object (e.g., dApp Connector)
 */
export async function fetchProfile(ergo: any): Promise<ReputationProof | null> {
  try {
    const changeAddress = await ergo.get_change_address();
    if (!changeAddress) {
      reputation_proof.set(null);
      user_proofs.set([]);
      return null;
    }

    // fetchAllUserProofs(explorerUri, is_self_defined, types, availableTypes)
    // Pass an empty array for `types` to accept a reserve box of ANY type id (R4).
    // Proof *creation* is still pinned to PROOF_DESCRIPTION_TYPE_ID — see
    // commentStore.ts:createProfileBox. This mirrors the source-application pattern.
    const proofs = await fetchAllUserProofs(
      get(explorer_uri),
      true, // is_self_defined
      [],
      forumTypes()
    );

    user_proofs.set(proofs);

    if (proofs.length === 0) {
      console.log('No proof boxes found for this user.');
      reputation_proof.set(null);
      return null;
    }

    // Default to the first proof; the user can switch via the profile
    // selector in the header.
    const proof = proofs[0];
    console.log(`Proof found: ${proof.token_id} (1 of ${proofs.length})`, proof);
    reputation_proof.set(proof);

    return proof;

  } catch (error) {
    console.error('Error fetching proof:', error);
    reputation_proof.set(null);
    user_proofs.set([]);
    return null;
  }
}
