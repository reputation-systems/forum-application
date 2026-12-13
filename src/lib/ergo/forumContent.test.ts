import { describe, expect, it } from 'vitest';
import { blake2b } from '@noble/hashes/blake2b';
import {
    checkContentSize,
    commentIdOf,
    decodeCommentContent,
    encodeCommentContent,
    idToBytes,
    topicIdFromBytes,
    topicIdFromPair,
    topicObject
} from './forumContent';
import { BLAKE2B_256_HASH_TYPE_ID, opinionId } from 'sigma-reputation-system';
import { uint8ArrayToHex } from './utils';

const hex = (bytes: Uint8Array) => uint8ArrayToHex(bytes);
const blake = (bytes: Uint8Array) => hex(blake2b(bytes, { dkLen: 32 }));
const utf8 = (text: string) => new TextEncoder().encode(text);

describe('topic id', () => {
    it('is Hash.type then Hash.value of the bytes', () => {
        const bytes = utf8('cafe');
        const id = topicIdFromBytes(bytes);
        expect(id).toHaveLength(128);
        expect(id.slice(0, 64)).toBe(BLAKE2B_256_HASH_TYPE_ID);
        expect(id.slice(64)).toBe(blake(bytes));
    });

    it('is an object of an even number of bytes, with the two halves of the same length', () => {
        const object = topicObject(topicIdFromBytes(utf8('x')));
        expect(object).toHaveLength(64);
    });

    it('rejects an id that is not base 16', () => {
        expect(() => topicObject('xyz')).toThrow();
        expect(() => topicObject('')).toThrow();
        expect(() => topicObject('abc')).toThrow();
        expect(() => topicObject('abcdef')).toThrow(/even number of bytes/);
    });

    it('does not guess that a text is base 16', () => {
        expect(topicIdFromBytes(utf8('cafe'))).not.toBe(topicIdFromBytes(idToBytes('cafe')));
    });
});

describe('topic id of a pair', () => {
    const a = 'ff00aa';
    const b = '0102';

    it('does not depend on the order of the ids', () => {
        expect(topicIdFromPair(a, b)).toBe(topicIdFromPair(b, a));
    });

    it('is the id of the two ids in the order of their bytes', () => {
        expect(topicIdFromPair(a, b)).toBe(topicIdFromBytes(idToBytes(b + a)));
    });

    it('accepts bytes and base 16', () => {
        expect(topicIdFromPair(idToBytes(a), b)).toBe(topicIdFromPair(a, idToBytes(b)));
    });

    it('puts the shorter id first when one is the start of the other', () => {
        expect(topicIdFromPair('0102', '010203')).toBe(topicIdFromBytes(idToBytes('0102010203')));
        expect(topicIdFromPair('010203', '0102')).toBe(topicIdFromBytes(idToBytes('0102010203')));
    });
});

describe('content of a comment', () => {
    const object = idToBytes(topicIdFromBytes(utf8('topic')));

    it('is the object, then the text', () => {
        const content = encodeCommentContent(object, 'Hello **world**');
        expect(content.subarray(0, object.length)).toEqual(object);
        expect(new TextDecoder().decode(content.subarray(object.length))).toBe('Hello **world**');
        expect(decodeCommentContent(content, object)).toBe('Hello **world**');
    });

    it('keeps a text that looks like base 16', () => {
        const content = encodeCommentContent(object, 'cafe');
        expect(decodeCommentContent(content, object)).toBe('cafe');
    });

    it('keeps text with non-ASCII characters', () => {
        const content = encodeCommentContent(object, 'Año 日本 😀');
        expect(decodeCommentContent(content, object)).toBe('Año 日本 😀');
    });

    it('rejects a content that does not start with the object', () => {
        const other = idToBytes(topicIdFromBytes(utf8('other topic')));
        const content = encodeCommentContent(other, 'text');
        expect(decodeCommentContent(content, object)).toBeNull();
        expect(decodeCommentContent(utf8('text only'), object)).toBeNull();
        expect(decodeCommentContent(new Uint8Array(), object)).toBeNull();
        expect(decodeCommentContent(object.subarray(0, 10), object)).toBeNull();
    });

    it('accepts an empty text', () => {
        expect(decodeCommentContent(encodeCommentContent(object, ''), object)).toBe('');
    });

    it('rejects a text that is not UTF-8', () => {
        const content = new Uint8Array([...object, 0xff, 0xfe]);
        expect(decodeCommentContent(content, object)).toBeNull();
    });

    it('has an id: the blake2b-256 digest of the content, so the object is a part of it', () => {
        const content = encodeCommentContent(object, 'same text');
        expect(commentIdOf(content)).toBe(blake(content));
        expect(commentIdOf(content)).toBe(hex(opinionId(content)));
        const other = encodeCommentContent(idToBytes(topicIdFromBytes(utf8('b'))), 'same text');
        expect(commentIdOf(other)).not.toBe(commentIdOf(content));
        expect(commentIdOf(encodeCommentContent(object, 'same text'))).toBe(commentIdOf(content));
    });

    it('gives a reply the object of 32 bytes: the id of the comment', () => {
        const comment = encodeCommentContent(object, 'first');
        const reply = encodeCommentContent(idToBytes(commentIdOf(comment)), 'answer');
        expect(reply.length).toBe(32 + 'answer'.length);
    });

    it('rejects a content that does not fit in a box', () => {
        expect(() => checkContentSize(new Uint8Array(2048))).not.toThrow();
        expect(() => checkContentSize(new Uint8Array(2049))).toThrow(/at most 2048/);
    });
});
