//! # On-Chain Reputation Scoring (#779)
//!
//! This module documents the reputation model implemented in [`crate::RegistryContract`].
//! The scoring logic lives inline in `lib.rs` to avoid multi-file Soroban import complexity,
//! but this module provides the authoritative design reference.
//!
//! ## Scoring Model
//!
//! The reputation score is a value in basis points (0–10 000, where 10 000 = 100.00%).
//! It is computed from three weighted components:
//!
//! ```text
//! reputation = quality(60%) + volume(25%) + recency(15%)
//! ```
//!
//! ### Quality (60%)
//! Derived from the running average of all submitted ratings
//! (`rating_sum / rating_count`). A worker with a perfect 5-star average would
//! contribute `10 000 × 0.60 = 6 000` bps.
//!
//! ### Volume (25%)
//! Derived from the number of completed jobs/tips received, capped at
//! `MAX_TIP_VOLUME` (50). A worker with ≥50 completed jobs contributes
//! `10 000 × 0.25 = 2 500` bps.
//!
//! ### Recency (15%)
//! Applies a linear decay based on time since the last review, with a half-life
//! of `RECENCY_HALF_LIFE_SECS` (~90 days). A freshly reviewed worker contributes
//! up to `10 000 × 0.15 = 1 500` bps; an inactive one contributes 0.
//!
//! ## Authorised Callers
//!
//! Score updates are only triggered by:
//! - **[`RegistryContract::submit_review`]** — any authenticated address may submit
//!   a review, but score mutations require `require_auth()` on the reviewer.
//! - **[`RegistryContract::record_job_completion`]** — gated to `ROLE_REP_MGR`
//!   (typically held by the Market contract or admin).
//! - **[`RegistryContract::slash_reputation`]** — gated to `ROLE_REP_MGR`.
//! - **[`RegistryContract::update_reputation`]** — manual override, gated to
//!   `ROLE_REP_MGR`.
//!
//! ## Slashing
//!
//! Automatic slashing (halves the score) is triggered when a worker's average
//! rating falls below `SLASH_THRESHOLD_RATING` (3 000 bps) with at least
//! `SLASH_MIN_REVIEWS` (3) reviews. Manual slashing is available via
//! [`RegistryContract::slash_reputation`].
//!
//! ## Decay
//!
//! No background decay cron is needed. Recency decay is recalculated at every
//! score update using `env.ledger().timestamp()` as the reference clock.
//!
//! ## Events
//!
//! | Event symbol  | Trigger                          | Data                            |
//! |---------------|----------------------------------|---------------------------------|
//! | `RevSub`      | `submit_review`                  | `(reviewer, rating, new_score)` |
//! | `RepUpd`      | `update_reputation`              | `new_score`                     |
//! | `RepSlashed`  | auto-slash during `submit_review`| `(avg_rating, new_score)`       |
//! | `JobComp`     | `record_job_completion`          | `(admin, worker_id, new_score)` |
//! | `RepSlash`    | `slash_reputation`               | `(admin, worker_id, new_score)` |
//!
//! ## Storage Keys
//!
//! - `DataKey::ReputationInputs(worker_id)` — [`ReputationInputs`] aggregate.
//! - `DataKey::ReputationHistory(worker_id)` — `Vec<ReputationEvent>` (capped at 100).
//!
//! See [`crate::DataKey`], [`crate::ReputationInputs`], and [`crate::ReputationEvent`]
//! for type definitions.
