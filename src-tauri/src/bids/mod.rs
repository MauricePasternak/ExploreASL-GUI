//! BIDS dataset inspection, sidecar grouping, and metadata interpretation.
//! Project creation and compatibility repair belong to project::setup.
pub mod commands;
pub mod group;
mod inventory;
pub mod path;
pub mod scan;
pub mod schema;
pub mod sidecar;
pub mod validation;
pub mod vendor;
