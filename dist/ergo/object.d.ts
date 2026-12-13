import { type ReputationProof, type RPBox, type OpinionType } from "sigma-reputation-system";
export { type ReputationProof, type RPBox, type OpinionType };
export declare function token_rendered(proof: ReputationProof): string;
export declare enum Network {
    ErgoTestnet = "ergo-testnet",
    ErgoMainnet = "ergo",
    BitcoinTestnet = "btc-testnet",
    BitcoinMainnet = "btc"
}
export declare function compute(proof: ReputationProof, target_object_pointer: string): number;
