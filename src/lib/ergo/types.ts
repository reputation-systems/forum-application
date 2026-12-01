/**
 * The opinion types of the forum application.
 *
 * A type is a descriptor: tags, prose and formal. Only the formal gives its identity: the id of a type is the
 * digest of its formal, and it is the R4 of the boxes of the type. The descriptors are in
 * `src/lib/descriptors/`. A type needs no token and no deployment.
 */
import {
    parseDescriptor,
    opinionTypeFromDescriptor,
    typeRegistry,
    REPUTATION_PROFILE_TYPE_ID,
    type OpinionType
} from 'reputation-system';

import DISCUSSION_DESCRIPTOR from '../descriptors/forum-discussion.descriptor';
import COMMENT_DESCRIPTOR from '../descriptors/forum-comment.descriptor';
import SPAM_FLAG_DESCRIPTOR from '../descriptors/forum-spam-flag.descriptor';

const discussion = parseDescriptor(DISCUSSION_DESCRIPTOR);
const comment = parseDescriptor(COMMENT_DESCRIPTOR);
const spamFlag = parseDescriptor(SPAM_FLAG_DESCRIPTOR);

/** The reserve box (profile) of a proof: the type `reputation-profile` of the library. */
export const PROFILE_TYPE_ID = REPUTATION_PROFILE_TYPE_ID;
/** A comment on a discussion (object: the id of the discussion). */
export const DISCUSSION_TYPE_ID = discussion.digest;
/** A reply to a comment (object: the id of the box of the comment). */
export const COMMENT_TYPE_ID = comment.digest;
/** A report of spam on a comment (object: the id of the box of the comment). */
export const SPAM_FLAG_TYPE_ID = spamFlag.digest;

/** The types of the forum, to give to the library. */
export const FORUM_TYPES: OpinionType[] = [discussion, comment, spamFlag].map((d) => opinionTypeFromDescriptor(d));

/** The types that the forum knows: the ones of the library and its own. */
export function forumTypes(): Map<string, OpinionType> {
    return typeRegistry(FORUM_TYPES);
}
