import { get } from 'svelte/store';
import { type RPBox } from '$lib/ergo/object';
import { explorer_uri } from './envs';
import { checkBytesContent } from './forumContent';
import {
    create_proof,
    create_opinion,
    type ObjectInput
} from "sigma-reputation-system";

/**
 * Generates or modifies a reputation proof by building and submitting a transaction.
 * This is now a wrapper around the sigma-reputation-system library.
 * The content can be bytes (a Uint8Array): the library writes them in R9 as they are.
 */
export async function generate_reputation_proof(
    token_amount: number,
    total_supply: number,
    type_id: string,
    object_pointer: ObjectInput | undefined,
    polarization: boolean,
    content: object | string | Uint8Array | null,
    is_locked: boolean = false,
    input_proof?: RPBox,
): Promise<string | null> {

    console.log("Generating reputation proof (via library) with parameters:", {
        token_amount,
        total_supply,
        type_id,
        object_pointer,
        polarization,
        content,
        is_locked,
        input_proof
    });

    const explorerUri = get(explorer_uri);

    if (!input_proof) {
        // Minting a new proof
        return await create_proof(
            explorerUri,
            total_supply,
            type_id,
            content as object | string | null
        );
    } else {
        // Creating an opinion from an existing box
        if (content instanceof Uint8Array) await checkBytesContent();
        return await create_opinion(
            explorerUri,
            token_amount,
            type_id,
            object_pointer,
            polarization,
            content,
            is_locked,
            input_proof
        );
    }
}
