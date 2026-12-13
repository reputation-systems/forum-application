import { describe, expect, it } from 'vitest';
import { hasOpinionId, formalValue, OPINION_ID_CONCEPT_ID, OPINION_TYPE_CLASS_ID } from 'sigma-reputation-system';
import { COMMENT_TYPE_ID, DISCUSSION_TYPE_ID, FORUM_TYPES, SPAM_FLAG_TYPE_ID } from './types';

const BLAKE2B_256 = '0e5751c026e543b2e8ab2eb06099daa1d1e5df47778f7787faab45cdf12fe3a8';

describe('types of the forum', () => {
    it('have the ids of the descriptors of the plan', () => {
        expect(DISCUSSION_TYPE_ID).toMatch(/^c74b3c3a/);
        expect(COMMENT_TYPE_ID).toMatch(/^1c5f232d/);
        expect(SPAM_FLAG_TYPE_ID).toMatch(/^67a5920d/);
    });

    it('are opinion types', () => {
        for (const type of FORUM_TYPES) {
            expect(formalValue(type.formal, 'class')).toBe(OPINION_TYPE_CLASS_ID);
        }
    });

    it('give an opinion id to comments and replies, and to nothing else', () => {
        const byId = new Map(FORUM_TYPES.map((t) => [t.id, t]));
        expect(hasOpinionId(byId.get(DISCUSSION_TYPE_ID)!.formal)).toBe(true);
        expect(hasOpinionId(byId.get(COMMENT_TYPE_ID)!.formal)).toBe(true);
        expect(hasOpinionId(byId.get(SPAM_FLAG_TYPE_ID)!.formal)).toBe(false);
        expect(formalValue(byId.get(DISCUSSION_TYPE_ID)!.formal, 'id')).toBe(OPINION_ID_CONCEPT_ID);
    });

    it('name the types of their parents by id', () => {
        const byId = new Map(FORUM_TYPES.map((t) => [t.id, t]));
        const reply = formalValue(byId.get(COMMENT_TYPE_ID)!.formal, 'object')!;
        expect(reply).toContain(`${BLAKE2B_256}:${DISCUSSION_TYPE_ID}`);
        const flag = formalValue(byId.get(SPAM_FLAG_TYPE_ID)!.formal, 'object')!;
        expect(flag).toContain(`${BLAKE2B_256}:${DISCUSSION_TYPE_ID}`);
        expect(flag).toContain(`${BLAKE2B_256}:${COMMENT_TYPE_ID}`);
    });
});
