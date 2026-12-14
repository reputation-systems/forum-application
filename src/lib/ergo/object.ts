import { objectKey, type ReputationProof, type RPBox, type OpinionType } from "sigma-reputation-system";
export { type ReputationProof, type RPBox, type OpinionType };
import { get } from 'svelte/store';
import { proofs, compute_deep_level } from "./store";
import { stringToRendered } from "./utils";

// --- CORE TYPES ---
// Types are now imported from sigma-reputation-system

// --- ENUMS & UTILITIES ---

export function token_rendered(proof: ReputationProof): string {
    return stringToRendered(proof.token_id);
};

export enum Network {
    ErgoTestnet = "ergo-testnet",
    ErgoMainnet = "ergo",
    BitcoinTestnet = "btc-testnet",
    BitcoinMainnet = "btc"
}

// --- REPUTATION COMPUTATION LOGIC ---

export function compute(proof: ReputationProof, target_object_pointer: string): number {
    const all_proofs = get(proofs);
    return internal_compute(
        all_proofs,
        proof,
        target_object_pointer,
        get(compute_deep_level)
    );
}

function internal_compute(
    all_proofs: Map<string, ReputationProof>,
    proof: ReputationProof,
    target_object_pointer: string,
    deep_level: number
): number {
    console.log(`Compute (deep_level: ${deep_level}) on proof: ${proof.types[0]?.name} (${proof.token_id})`);

    return proof.current_boxes.reduce((total, box) => {
        if (proof.total_amount === 0) return total; // Avoid division by zero
        const proportion = box.token_amount / proof.total_amount;
        const boxReputation = computeBoxReputation(all_proofs, proof, box, target_object_pointer, deep_level);
        const signedReputation = (box.polarization ? 1 : -1) * boxReputation;
        return total + (proportion * signedReputation);
    }, 0);
}

function computeBoxReputation(
    all_proofs: Map<string, ReputationProof>,
    parent_proof: ReputationProof,
    box: RPBox,
    target_object_pointer: string,
    deep_level: number
): number {
    if (parent_proof.types[0]?.name.includes("Proof-by-Token")) {
        // The object of a pointer to a proof is the id of the proof: R5 in mode raw.
        if (box.object_mode === "digest") return 0.00;
        const pointed_token_id = box.object_pointer;
        if (pointed_token_id === parent_proof.token_id) return 0.00;

        const pointed_proof = all_proofs.get(pointed_token_id);
        if (pointed_proof) {
            if (deep_level <= 0) return 0.00;
            return internal_compute(all_proofs, pointed_proof, target_object_pointer, deep_level - 1);
        } else {
            return 0.00;
        }
    } else {
        // One object has one key in the two modes of R5.
        return objectKey(box.object_pointer, box.object_mode === "digest") === objectKey(target_object_pointer, false) ? 1.00 : 0.00;
    }
}