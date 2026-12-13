import { type RPBox } from './object';
import { type ObjectInput } from "sigma-reputation-system";
/**
 * Generates or modifies a reputation proof by building and submitting a transaction.
 * This is now a wrapper around the sigma-reputation-system library.
 * The content can be bytes (a Uint8Array): the library writes them in R9 as they are.
 */
export declare function generate_reputation_proof(token_amount: number, total_supply: number, type_id: string, object_pointer: ObjectInput | undefined, polarization: boolean, content: object | string | Uint8Array | null, is_locked?: boolean, input_proof?: RPBox): Promise<string | null>;
