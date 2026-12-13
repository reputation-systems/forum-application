/**
 * The opinion types of the forum application.
 *
 * A type is a descriptor: tags, prose and formal. Only the formal gives its identity: the id of a type is the
 * digest of its formal, and it is the R4 of the boxes of the type. The descriptors are in
 * `src/lib/descriptors/`. A type needs no token and no deployment.
 */
import { PROOF_DESCRIPTION_TYPE_ID, type OpinionType } from 'sigma-reputation-system';
export { PROOF_DESCRIPTION_TYPE_ID };
/** A comment on a topic (object: Hash.type then Hash.value of the bytes of the topic). */
export declare const DISCUSSION_TYPE_ID: string;
/** A reply to a comment (object: the opinion id of the comment). */
export declare const COMMENT_TYPE_ID: string;
/** A report of spam on a comment (object: the opinion id of the comment). */
export declare const SPAM_FLAG_TYPE_ID: string;
/** The types of the forum, to give to the library. */
export declare const FORUM_TYPES: OpinionType[];
/** The types that the forum knows: the ones of the library and its own. */
export declare function forumTypes(): Map<string, OpinionType>;
