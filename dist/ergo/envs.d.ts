export declare const network_id: "mainnet" | "testnet";
export declare const explorer_uri: {
    subscribe: (this: void, run: import("svelte/store").Subscriber<string>, invalidate?: import("svelte/store").Invalidator<string> | undefined) => import("svelte/store").Unsubscriber;
    set: (this: void, value: string) => void;
    update: (this: void, updater: import("svelte/store").Updater<string>) => void;
};
export declare const web_explorer_uri_tx: {
    subscribe: (this: void, run: import("svelte/store").Subscriber<string>, invalidate?: import("svelte/store").Invalidator<string> | undefined) => import("svelte/store").Unsubscriber;
    set: (this: void, value: string) => void;
    update: (this: void, updater: import("svelte/store").Updater<string>) => void;
};
export declare const web_explorer_uri_addr: {
    subscribe: (this: void, run: import("svelte/store").Subscriber<string>, invalidate?: import("svelte/store").Invalidator<string> | undefined) => import("svelte/store").Unsubscriber;
    set: (this: void, value: string) => void;
    update: (this: void, updater: import("svelte/store").Updater<string>) => void;
};
export declare const web_explorer_uri_tkn: {
    subscribe: (this: void, run: import("svelte/store").Subscriber<string>, invalidate?: import("svelte/store").Invalidator<string> | undefined) => import("svelte/store").Unsubscriber;
    set: (this: void, value: string) => void;
    update: (this: void, updater: import("svelte/store").Updater<string>) => void;
};
export { PROOF_DESCRIPTION_TYPE_ID, DISCUSSION_TYPE_ID, COMMENT_TYPE_ID, SPAM_FLAG_TYPE_ID } from './types';
export declare const PROOF_TOTAL_SUPPLY = 99999999;
export declare const SPAM_LIMIT: {
    subscribe: (this: void, run: import("svelte/store").Subscriber<string>, invalidate?: import("svelte/store").Invalidator<string> | undefined) => import("svelte/store").Unsubscriber;
    set: (this: void, value: string) => void;
    update: (this: void, updater: import("svelte/store").Updater<string>) => void;
};
