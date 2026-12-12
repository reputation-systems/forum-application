/** Reads a string in base 16 as bytes. Throws if it is not base 16 or if it is empty. */
export declare function idToBytes(id: string): Uint8Array;
/**
 * The id of a topic from the bytes of the thing that people talk about: Hash.type then
 * Hash.value, with the hash blake2b-256. The result is in base 16 (128 characters).
 */
export declare function topicIdFromBytes(bytes: Uint8Array): string;
/**
 * The id of the topic of a relation between two things: the two ids, in the order of their
 * bytes, as the bytes of one thing. The order of the arguments does not change the result.
 * An id is a Uint8Array or a string in base 16.
 */
export declare function topicIdFromPair(a: Uint8Array | string, b: Uint8Array | string): string;
/**
 * The object (R5) of a comment on a topic. The id of a topic is Hash.type then Hash.value,
 * and the two have the same length: so the id has an even number of bytes.
 */
export declare function topicObject(topicId: string): Uint8Array;
/** The content of a comment or of a reply: the bytes of the object, then the UTF-8 bytes of the text. */
export declare function encodeCommentContent(object: Uint8Array, text: string): Uint8Array;
/** True if the content starts with the object. */
export declare function startsWithObject(content: Uint8Array, object: Uint8Array): boolean;
/**
 * The text of a comment or of a reply. Null if the content does not start with the object
 * (a reader does not use such an opinion) or if the text is not UTF-8.
 */
export declare function decodeCommentContent(content: Uint8Array, object: Uint8Array): string | null;
/** The id of a comment: the digest of its content, in base 16 (64 characters). */
export declare function commentIdOf(content: Uint8Array): string;
/** Throws if the content does not fit in a box in mode inline (R9). */
export declare function checkContentSize(content: Uint8Array): void;
/**
 * The forum writes the content of a comment as bytes: the object, then the text. The library must
 * write these bytes in R9 as they are. A library that does not accept bytes as content would
 * write a wrong content, and the id of the comment would be wrong. So the forum checks this
 * before it writes.
 */
export declare function checkBytesContent(): Promise<void>;
