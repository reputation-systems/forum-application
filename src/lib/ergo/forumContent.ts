/**
 * The bytes of the forum types (see `src/lib/descriptors/`).
 *
 * - The object of a comment on a topic is the id of the topic: Hash.type then Hash.value of the
 *   bytes of the thing that people talk about. The component Forum gets this id in base 16.
 * - The object of a reply or of a report of spam is the opinion id of the comment: 32 bytes.
 * - The content of a comment or of a reply is the object, then the text in CommonMark.
 *   The id of a comment is the blake2b-256 digest of its content.
 */
import { BLAKE2B_256_HASH_TYPE_ID, MAX_INLINE_CONTENT_BYTES, digestOf, encodeContent, opinionId } from 'sigma-reputation-system';
import { hexToBytes, uint8ArrayToHex } from './utils';

/** Reads a string in base 16 as bytes. Throws if it is not base 16 or if it is empty. */
export function idToBytes(id: string): Uint8Array {
    const bytes = /^[0-9a-fA-F]+$/.test(id) ? hexToBytes(id) : null;
    if (!bytes || bytes.length === 0) {
        throw new Error(`An id must be a string in base 16 with an even number of characters. Got: ${id}`);
    }
    return bytes;
}

/**
 * The id of a topic from the bytes of the thing that people talk about: Hash.type then
 * Hash.value, with the hash blake2b-256. The result is in base 16 (128 characters).
 */
export function topicIdFromBytes(bytes: Uint8Array): string {
    return BLAKE2B_256_HASH_TYPE_ID + digestOf(bytes);
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return a.length - b.length;
}

/**
 * The id of the topic of a relation between two things: the two ids, in the order of their
 * bytes, as the bytes of one thing. The order of the arguments does not change the result.
 * An id is a Uint8Array or a string in base 16.
 */
export function topicIdFromPair(a: Uint8Array | string, b: Uint8Array | string): string {
    const first = typeof a === 'string' ? idToBytes(a) : a;
    const second = typeof b === 'string' ? idToBytes(b) : b;
    const [low, high] = compareBytes(first, second) <= 0 ? [first, second] : [second, first];
    const joined = new Uint8Array(low.length + high.length);
    joined.set(low, 0);
    joined.set(high, low.length);
    return topicIdFromBytes(joined);
}

/**
 * The object (R5) of a comment on a topic. The id of a topic is Hash.type then Hash.value,
 * and the two have the same length: so the id has an even number of bytes.
 */
export function topicObject(topicId: string): Uint8Array {
    const bytes = idToBytes(topicId);
    if (bytes.length % 2 !== 0) {
        throw new Error(`A topic id is Hash.type then Hash.value, so it has an even number of bytes. Got ${bytes.length}.`);
    }
    return bytes;
}

/** The content of a comment or of a reply: the bytes of the object, then the UTF-8 bytes of the text. */
export function encodeCommentContent(object: Uint8Array, text: string): Uint8Array {
    const body = new TextEncoder().encode(text);
    const content = new Uint8Array(object.length + body.length);
    content.set(object, 0);
    content.set(body, object.length);
    return content;
}

/** True if the content starts with the object. */
export function startsWithObject(content: Uint8Array, object: Uint8Array): boolean {
    if (object.length === 0 || content.length < object.length) return false;
    for (let i = 0; i < object.length; i++) {
        if (content[i] !== object[i]) return false;
    }
    return true;
}

/**
 * The text of a comment or of a reply. Null if the content does not start with the object
 * (a reader does not use such an opinion) or if the text is not UTF-8.
 */
export function decodeCommentContent(content: Uint8Array, object: Uint8Array): string | null {
    if (!startsWithObject(content, object)) return null;
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(content.subarray(object.length));
    } catch {
        return null;
    }
}

/** The id of a comment: the digest of its content, in base 16 (64 characters). */
export function commentIdOf(content: Uint8Array): string {
    return uint8ArrayToHex(opinionId(content));
}

/** Throws if the content does not fit in a box in mode inline (R9). */
export function checkContentSize(content: Uint8Array): void {
    if (content.length > MAX_INLINE_CONTENT_BYTES) {
        throw new Error(
            `The object and the text have ${content.length} bytes, and a comment can have at most ${MAX_INLINE_CONTENT_BYTES} bytes. Make the text shorter.`
        );
    }
}

/**
 * The forum writes the content of a comment as bytes: the object, then the text. The library must
 * write these bytes in R9 as they are. A library that does not accept bytes as content would
 * write a wrong content, and the id of the comment would be wrong. So the forum checks this
 * before it writes.
 */
export async function checkBytesContent(): Promise<void> {
    const probe = new Uint8Array([0xff, 0x00, 0x80]);
    const encoded = await encodeContent(probe);
    if (encoded.r9.length !== probe.length || encoded.r9.some((byte, i) => byte !== probe[i])) {
        throw new Error(
            "The installed sigma-reputation-system does not accept a Uint8Array as content, so it cannot write the content of a comment. Use a version that does."
        );
    }
}
