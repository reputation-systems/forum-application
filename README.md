# Forum application

## Overview

This repository describes a **decentralized Forum application** built on the Ergo blockchain, based on the **Ergo Reputation System**. The app allows users to create profiles (reputation proofs), post topics and discussions, reply to posts (forming threads), and flag boxes as spam. Every action is represented on-chain as a **box** with a fixed register layout, where replies and spam flags reference the **opinionId** of the targeted comment: the blake2b-256 digest of its content (32 bytes). A box id is never a reference. The content of a comment is its object (the topic or the parent comment), then the text in CommonMark.

> This document explains the functionality of the **Svelte Forum component** (Svelte 4). For a detailed list of all available properties and examples, please refer to the **[Library API Reference](LIBRARY.md)**.

# Core Concepts

## Boxes and Registers

Every forum object is an Ergo box that follows a common reputation-proof contract and register layout. The contract protects a reputation token and ensures consistent on-chain structure across:

* **Token(0)**: `(Coll[Byte], Long)` -> `(repTokenId, amount)` — the reputation token that this contract protects.
* **R4**: `Coll[Byte]` -> the **digest of the formal of the opinion type**

  * Purpose: identifies the object type (proof-description, DISCUSSION, COMMENT, SPAM_FLAG). A type has no token and no deployment: its id is the digest of its formal. See *Types* below.
* **R5**: `Coll[Byte]` -> `object`

  * Purpose: type-specific identifier (see *Types & semantics* below).
* **R6**: `(Boolean, (Boolean, Boolean))` -> `(locked, (object_digest, content_digest))`. `object_digest` is the mode of R5 (the forum always uses `false`: R5 is the object), and `content_digest` is the mode of R9.

  * `locked`: lock status. DISCUSSION, COMMENT and SPAM_FLAG boxes are **locked** (`true`). PROFILE is **unlocked** (`false`) so it can be updated. A locked box cannot be unlocked, and its content and polarity cannot change.
  * `id`: the mode of R9. The forum publishes its boxes in mode **inline** (`false`): R9 holds the text. In mode `id` (`true`), R9 holds the digest of the content, and the forum shows that the text is not available.
* **R7**: `Coll[Byte]` -> `propositionBytes` of the owner

  * Purpose: owner proposition; used to prove control of the profile (owner must spend a box with this script to confirm ownership).
* **R8**: `Boolean` -> `positive`

  * Purpose: opinion flag (positive/negative) for DISCUSSION/COMMENT; ignored for PROFILE; always `true` for SPAM_FLAG.
* **R9**: `Coll[Byte]` -> content

  * Purpose: profile data, discussion text, comment text. The object and the text of a comment are at most `MAX_INLINE_CONTENT_BYTES` (2048) bytes, because a box has a limit of 4096 bytes in all.

## Types

The types of the forum are descriptors in `src/lib/descriptors/`. Each descriptor has **tags**, **prose** and a **formal**. Only the formal gives the identity: the id of a type is the blake2b-256 digest of its formal, and it is the R4 of its boxes. A change to the formal gives another type. `src/lib/ergo/types.ts` reads the descriptors and gives the ids (`DISCUSSION_TYPE_ID`, `COMMENT_TYPE_ID`, `SPAM_FLAG_TYPE_ID`). The description of a proof (the reserve box) uses the type `proof-description` of the `sigma-reputation-system` library (`PROOF_DESCRIPTION_TYPE_ID`).

| Type | Descriptor | R5 (object) | R9 (content) |
| --- | --- | --- | --- |
| `proof-description` | library | the id of the proof token | the description of the proof |
| `forum-discussion` | `forum-discussion.descriptor` | the id of the topic: Hash.type then Hash.value of the bytes of the thing | the object, then the text in CommonMark |
| `forum-comment` | `forum-comment.descriptor` | the id of the comment that it answers (32 bytes) | the object, then the text in CommonMark |
| `forum-spam-flag` | `forum-spam-flag.descriptor` | the id of the comment that it reports (32 bytes) | empty |

**Ids.** The component `Forum` gets the id of the topic in base 16 (`topic_id`). `topicIdFromBytes(bytes)` calculates it from the bytes of the thing that people talk about, and `topicIdFromPair(a, b)` calculates it for a relation between two things (the two ids go in the order of their bytes). The id of a comment is the blake2b-256 digest of its content (the concept `opinion-id`). The content holds the object, so the id gives the object and the text together: two boxes with the same content are one comment, and their weights add. Replies and spam flags name the comment by this id, not by the id of a box. A reader finds them downward: from the topic to its comments, and from a comment to its replies and its spam flags.

**Text.** The text is CommonMark. A reader does not use a comment whose content does not start with its object. The HTML blocks and the raw HTML of the text show as text, never as HTML. A comment is published locked.

**Note.** The content is bytes, and the object is not always UTF-8. The library `sigma-reputation-system` must write a `Uint8Array` content in R9 as it is. The forum checks this before it writes (`checkBytesContent`).

## Object Types and How They Map to Registers

* **PROFILE** (`proof-description`)

  * `R5`: `profile_token_id` (the id of the proof token, the same as the token in Token(0)). A box with this object is a reserve box.
  * `R6`: `(false, (false, false))` (profiles are updatable).
  * `R8`: ignored.
  * `R9`: profile data (username, bio, reputation metadata).
  * `Token(0)`: includes reputation token id and available amount (and optionally extra tokens/erg locked by this profile contract box).

* **DISCUSSION** (`forum-discussion`: a comment on a discussion attached to an object in the ecosystem)

  * `R5`: the id of the topic: Hash.type then Hash.value of the bytes of the thing that people talk about (the app gives the thing, for example the formal of an objective).
  * `R6`: `(true, (false, false))` (locked — immutable box).
  * `R8`: `Boolean` (opinion flag — true/false; semantic meaning is app-defined, e.g. positive/negative).
  * `R9`: the content: the bytes of the object (`R5`), then the text of the comment in CommonMark.

* **COMMENT** (`forum-comment`: a reply)

  * `R5`: the id of the parent comment (the digest of its content, 32 bytes). Replies do not use the box id: a box id is a value of one ledger.
  * `R6`: `(true, (false, false))` (locked — immutable reply box).
  * `R8`: `Boolean` (opinion flag — optional app semantics).
  * `R9`: the content: the bytes of the object (`R5`), then the text of the reply in CommonMark.

* **SPAM_FLAG** (`forum-spam-flag`)

  * `R5`: the id of the comment that it reports (32 bytes), not a box id.
  * `R6`: `(true, (false, false))` (locked).
  * `R8`: always `true`.
  * `R9`: empty.

---

# Reputation proof (Profile) details

A **profile** is a reputation proof represented on-chain by a set of boxes that: (1) include the same reputation token id in Token(0), and (2) share the same ErgoTree (the reputation proof contract of the `sigma-reputation-system` library). This makes it easy to discover and group all boxes that represent the same profile.

Register roles important for profiles:

* **Token(0)**: `(repTokenId, amount)` — the reputation token and the amount held by that profile box. Applications can inspect amounts to compute or filter by reputation strength.
* **R7**: owner proposition bytes — proving ownership.
* **R9**: profile data (username, display name, avatar hash, metadata). This is application-defined but should be compact.

**Profiles can lock erg and tokens** in the reputation boxes. These locked funds are readable by the application and can be used as a reputation metric (e.g., the more erg or tokens locked by verified profiles, the higher their weight). The reputation contract should allow anyone to extract locked funds only under the contract conditions — the application must define how claims to locked funds work.

---

# Application behavior (Off-chain)

Although each user action produces an immutable on-chain box, **rendering, threading, filtering and ranking** are performed off-chain by the client.

## Thread reconstruction

* The client scans forum-related boxes with the forum reputation ErgoTree and groups them by type (R4: the digest of the formal).
* Discussions are displayed by `topic_identifier` (R5 for DISCUSSION boxes).
* A comment of a topic has the id of the topic in `R5`: Hash.type then Hash.value. A reply has the `opinionId` of its parent comment in `R5` (32 bytes, blake2b-256 of the content of the parent). Recursively linking replies creates threaded conversations.
* Spam flags are boxes whose `R5` is the `opinionId` of the targeted comment. The client tallies spam flags per `opinionId`.

## Spam filtering policy

* The application can hide any box (DISCUSSION or COMMENT) that receives **N** or more `SPAM_FLAG` boxes. `N` is a configurable application parameter. The UI should always allow users to disable the filter and view all content.
* Spam flags are immutable on-chain boxes — they cannot be revoked (they can be countered by additional flags or by contextual moderation off-chain).

## Reputation-based filtering and weighting

* The client reads profile boxes and associated locked funds/tokens (Token(0) amounts) to compute a reputation score.
* Filtering options can include: only show content posted by profiles with at least X locked erg/tokens, or boost messages from high-reputation profiles.
* Because profiles are updatable (R6 = (false, (false, false))), the UI must handle profile creation, edits, and new reputation boxes gracefully.

## Moderation & UX

* The client should offer controls for sorting (newest, most-reputed authors, most-replied), collapsing low-reputation authors, showing/hiding spam, and pagination/virtualization for large threads.
* The client must not rely on on-chain spam flags as the sole moderation signal — combine on-chain signals with off-chain heuristics and human moderators where appropriate.


# Typical UX flows

1. **Create a Profile (reputation proof)**

   * User calls `createProfileBox()` (it uses `create_proof` of the `sigma-reputation-system` library) and mints/acquires the reputation token.
   * The client publishes a PROFILE box with `R6=false` so future profile updates are allowed.

2. **Post a Topic**

   * Client ensures the author has a profile and acceptable reputation (optional).
   * Client publishes a COMMENT box where `R5` is the id of the topic (Hash.type then Hash.value) and `R9` is the object, then the text in CommonMark.

3. **Reply to a Topic/Comment**

   * Client publishes a REPLY box where `R5` is the `opinionId` of the parent comment. The content is the `opinionId`, then the text in CommonMark.
   * Thread reconstruction uses `R5` to link replies.

4. **Flag Spam**

   * Client publishes a SPAM_FLAG box whose `R5` equals the id of the targeted comment.
   * Client tallies spam boxes per target `opinionId` to decide whether to hide the comment.

---

# Filtering and Policy

* **Spam threshold (`N`)**: a client-side, configurable number. When a box accumulates `>= N` `SPAM_FLAG` boxes, hide it by default.
* **Reputation threshold**: clients may require a minimum stake/locked funds in profile boxes to allow posting or to give greater weight in sorting.
* **Locking constraints**: TOPIC/REPLY/SPAM_FLAG must be published with `R6=true` (locked) and cannot be changed later.

---

# Security & Privacy Considerations

* All content stored in `R9` should be considered public and immutable. Avoid placing private information directly in box registers.
* The reputation token mechanics should be designed to resist Sybil attacks — requiring real economic stake (ERG or other tokens) is one mitigation, but not a full solution.
* Clients must validate box structures (presence and types of R4..R9 and Token(0)) before trusting the data.

---

# Developer Notes & Best Practices

* Keep `R9` payloads compact (on-chain storage cost). If you need larger content, store the full content off-chain (IPFS) and place a content hash or CID in `R9`.  (Check first what is the cost on Ergo, in most cases can be submited directly).
* When designing `R7` (owner proposition bytes), align with the wallet/owner control scheme used by your app so ownership proofs are easy to verify.
* Maintain backwards compatibility if you ever change the reputation contract; consider versioning R4 values or embedding a `schema_version` into `R9`.

---

# Profile-level Blocking (Individual and Trust-based Filters)

It is also possible to implement **individual blocking mechanisms** between profiles:

* For example, **Alice** posts content that **Bob** dislikes.  
  Bob can **block Alice** by publishing an on-chain proof (a small box referencing Alice’s profile).  
  This can be implemented as a new action type — a block targeted at a proof — using the same reputation contract structure.

* This block box would:
  * Have an `R4` that is the id of the type of the block.
  * Have `R5` = the id of the proof token of Alice (32 bytes). A box id is never used.
  * Be **locked** (`R6=true`), immutable, and easily verifiable by other clients.
  * Optionally include reason or metadata in `R9`.

* Clients reconstruct blocks off-chain and simply **hide all content authored by blocked profiles**. Unlike spam flags, this is **personal** — only the blocking user’s view is affected.

* Furthermore, **trust-based propagation** is possible:  
  If **Charles** trusts **Bob**, he can adopt Bob’s blocklist automatically — meaning that if Bob blocks Alice, Charles also no longer sees Alice’s content.  

This allows the creation of **filter-profiles**, specialized accounts that curate or moderate content, which others can follow or subscribe to as decentralized, user-driven moderation layers — entirely **non-invasive**, transparent, and reversible at the user’s discretion.
