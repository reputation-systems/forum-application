import { type Comment } from './commentObject';
import { type ReputationProof } from './object';
/**
 * Searches the blockchain for all spam flags of a comment.
 * `comment_id` is the opinion id of the comment, in base 16.
 */
export declare function fetchSpan(comment_id: string): Promise<number>;
/**
 * Searches the blockchain for the comments of an object: the comments on a topic
 * (`reply` false: the object is the id of the topic) or the replies to a comment
 * (`reply` true: the object is the opinion id of the comment). The search goes down:
 * from the object to the comments that name it.
 * Two boxes with the same content are one comment. Their weights add, and the sign
 * of the sum gives the sentiment.
 */
export declare function fetchComments(discussion: string, reply?: boolean): Promise<Comment[]>;
/**
 * Searches the blockchain for all comments made by a specific reputation proof (a profile
 * in the user interface).
 */
export declare function fetchCommentsByProfile(profileTokenId: string): Promise<Comment[]>;
/**
 * Fetches the full ReputationProof object for the connected user (the profile in the user interface).
 * @param ergo The connected wallet object (e.g., dApp Connector)
 */
export declare function fetchProfile(ergo: any): Promise<ReputationProof | null>;
