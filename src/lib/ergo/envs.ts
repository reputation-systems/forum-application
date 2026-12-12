import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export const network_id: "mainnet" | "testnet" = "mainnet";

const default_explorer_uri = (network_id == "mainnet") ? "https://api.ergoplatform.com" : "https://api-testnet.ergoplatform.com";
const default_web_tx = (network_id == "mainnet") ? "https://sigmaspace.io/en/transaction/" : "https://testnet.ergoplatform.com/transactions/";
const default_web_addr = (network_id == "mainnet") ? "https://sigmaspace.io/en/address/" : "https://testnet.ergoplatform.com/addresses/";
const default_web_tkn = (network_id == "mainnet") ? "https://sigmaspace.io/en/token/" : "https://testnet.ergoplatform.com/tokens/";

function createPersistedStore(key: string, startValue: string) {
    const { subscribe, set, update } = writable(startValue);

    if (browser) {
        const stored = localStorage.getItem(key);
        if (stored) {
            set(stored);
        }
        subscribe(current => {
            localStorage.setItem(key, current);
        });
    }

    return {
        subscribe,
        set,
        update
    };
}

export const explorer_uri = createPersistedStore('explorer_uri', default_explorer_uri);
export const web_explorer_uri_tx = createPersistedStore('web_explorer_uri_tx', default_web_tx);
export const web_explorer_uri_addr = createPersistedStore('web_explorer_uri_addr', default_web_addr);
export const web_explorer_uri_tkn = createPersistedStore('web_explorer_uri_tkn', default_web_tkn);

// The ids of the types are the digests of their formals (see ./types.ts and ../descriptors).
export { PROOF_DESCRIPTION_TYPE_ID, DISCUSSION_TYPE_ID, COMMENT_TYPE_ID, SPAM_FLAG_TYPE_ID } from './types';
export const PROOF_TOTAL_SUPPLY = 99999999;
export const SPAM_LIMIT = createPersistedStore('spam_limit', "0");