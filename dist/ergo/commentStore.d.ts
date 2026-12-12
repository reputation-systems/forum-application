import { type Comment } from './commentObject';
export declare function fetchThreadsAPI(projectId: string): Promise<Comment[]>;
export declare function fetchCommentsByProfileAPI(profileId: string): Promise<Comment[]>;
export declare function createProfileBox(): Promise<string>;
/**
 * Posts a comment on a topic. `topicId` is the id of the topic in base 16: Hash.type then
 * Hash.value (see `topicIdFromBytes`). The content is the object, then the text.
 */
export declare function postCommentAPI(topicId: string, text: string, sentiment: boolean): Promise<Comment>;
/** Replies to a comment. `parentCommentId` is the id of the comment in base 16 (32 bytes). */
export declare function replyToCommentAPI(parentCommentId: string, topicId: string, text: string, sentiment: boolean): Promise<Comment>;
/** Reports a comment as spam. `targetCommentId` is the id of the comment in base 16 (32 bytes). */
export declare function flagSpamAPI(targetCommentId: string): Promise<{
    targetCommentId: string;
}>;
export declare const threads: import("svelte/store").Writable<Comment[]>;
export declare const isLoading: import("svelte/store").Writable<boolean>;
export declare const error: import("svelte/store").Writable<string | null>;
export declare const currentProjectId: import("svelte/store").Writable<string>;
export declare function loadThreads(): Promise<void>;
export declare function postComment(text: string, sentiment: boolean): Promise<void>;
export declare function replyToComment(parentCommentId: string, text: string, sentiment: boolean): Promise<void>;
export declare function flagSpam(targetCommentId: string): Promise<void>;
