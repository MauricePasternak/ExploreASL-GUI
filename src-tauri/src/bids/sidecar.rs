//! Image-owned BIDS metadata inheritance, parsing, and fingerprinting.

use anyhow::{Context, Result as AnyResult};
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use crate::bids::vendor::{
    normalize_manufacturer_for_fingerprint, normalize_pulse_sequence_for_fingerprint,
};

/// Acquisition fields represented by group metadata, plus scanner model.
/// ASLContext remains excluded by the scanning contract.
pub const FINGERPRINT_FIELDS: &[&str] = &[
    "ArterialSpinLabelingType",
    "PostLabelingDelay",
    "MRAcquisitionType",
    "MagneticFieldStrength",
    "Manufacturer",
    "ManufacturersModelName",
    "M0Type",
    "BackgroundSuppression",
    "BolusCutOffDelayTime",
    "BolusCutOffTechnique",
    "LabelingDuration",
    "BackgroundSuppressionNumberPulses",
    "RepetitionTimePreparation",
    "PulseSequenceType",
    "EchoTime",
    "PCASLType",
    "CASLType",
    "LabelingPulseAverageGradient",
    "LabelingPulseMaximumGradient",
    "LabelingPulseAverageB1",
    "LabelingPulseDuration",
    "LabelingPulseInterval",
    "BolusCutOffFlag",
    "BackgroundSuppressionPulseTime",
    "VascularCrushing",
    "FlipAngle",
    "SliceTiming",
    "M0_GMScaleFactor",
    "DatasetType",
    "LabelingType",
    "DummyScanPositionInASL4D",
    "RepetitionTimePreparationM0",
];

/// Parse complete extensions before suffix and exact, nonduplicated entity pairs.
fn filename_identity<'a>(
    name: &'a str,
    extension: &str,
) -> Option<(&'a str, HashMap<&'a str, &'a str>)> {
    let stem = name.strip_suffix(extension)?;
    let mut tokens = stem.rsplit('_');
    let suffix = tokens.next()?;
    if suffix.is_empty() || suffix.contains('-') {
        return None;
    }
    let mut entities = HashMap::new();
    for token in tokens {
        let (key, value) = token.split_once('-')?;
        if key.is_empty()
            || value.is_empty()
            || value.contains('-')
            || entities.insert(key, value).is_some()
        {
            return None;
        }
    }
    Some((suffix, entities))
}

pub struct ApplicableMetadata {
    /// Ordered from selected root to image directory.
    pub json_paths: Vec<PathBuf>,
    pub context_path: Option<PathBuf>,
}

pub(super) struct MetadataCandidate {
    path: PathBuf,
    json: bool,
    entities: HashMap<String, String>,
}

pub(super) fn metadata_candidates(entries: &[super::inventory::Entry]) -> Vec<MetadataCandidate> {
    let mut candidates = Vec::new();
    for entry in entries {
        let name = &entry.name;
        let Some(name) = name.to_str() else { continue };
        for (extension, expected_suffix, json) in
            [(".json", "asl", true), (".tsv", "aslcontext", false)]
        {
            if let Some((suffix, entities)) = filename_identity(name, extension)
                && suffix == expected_suffix
            {
                candidates.push(MetadataCandidate {
                    path: entry.path.clone(),
                    json,
                    entities: entities
                        .into_iter()
                        .map(|(key, value)| (key.to_string(), value.to_string()))
                        .collect(),
                });
            }
        }
    }
    candidates
}

/// Discover associations without reading JSON or TSV contents.
pub(super) fn discover_metadata(
    root: &Path,
    image: &Path,
    inventory: &mut super::inventory::Inventory,
) -> AnyResult<ApplicableMetadata> {
    let directory = image
        .parent()
        .context("ASL image has no parent directory")?;
    anyhow::ensure!(
        directory.starts_with(root),
        "ASL image {} is outside selected root {}",
        image.display(),
        root.display()
    );
    let name = image
        .file_name()
        .and_then(|n| n.to_str())
        .context("Invalid ASL image filename")?;
    let (suffix, entities) = filename_identity(name, ".nii.gz")
        .or_else(|| filename_identity(name, ".nii"))
        .with_context(|| format!("Invalid ASL image identity {}", image.display()))?;
    anyhow::ensure!(suffix == "asl", "Not an ASL image: {}", image.display());
    let mut result = ApplicableMetadata {
        json_paths: Vec::new(),
        context_path: None,
    };
    for ancestor in directory.ancestors() {
        let mut json = Vec::new();
        let mut context = Vec::new();
        let directory = inventory.directory(ancestor);
        if let Some(error) = &directory.error {
            return Err(std::io::Error::new(error.kind(), error.to_string())).with_context(|| {
                format!(
                    "Cannot inspect {} for image {}",
                    ancestor.display(),
                    image.display()
                )
            });
        }
        for candidate in &directory.candidates {
            if candidate
                .entities
                .iter()
                .all(|(key, value)| entities.get(key.as_str()).copied() == Some(value.as_str()))
            {
                if candidate.json {
                    json.push(candidate.path.clone());
                } else {
                    context.push(candidate.path.clone());
                }
            }
        }
        for candidates in [&json, &context] {
            anyhow::ensure!(
                candidates.len() <= 1,
                "Ambiguous metadata for image {}: {}",
                image.display(),
                candidates
                    .iter()
                    .map(|path| path.display().to_string())
                    .collect::<Vec<_>>()
                    .join(", ")
            );
        }
        result.json_paths.extend(json);
        if result.context_path.is_none() {
            result.context_path = context.pop();
        }
        if ancestor == root {
            break;
        }
    }
    result.json_paths.reverse();
    Ok(result)
}

/// Merge whole top-level values, retaining all keys independently of projection.
pub(super) fn load_effective_json(
    sources: &ApplicableMetadata,
    cache: &mut ParseCache,
) -> AnyResult<Value> {
    anyhow::ensure!(
        !sources.json_paths.is_empty(),
        "Missing applicable ASL JSON metadata"
    );
    let mut effective = serde_json::Map::new();
    for path in &sources.json_paths {
        let parsed = cache.json(path)?;
        let object = parsed
            .as_object()
            .with_context(|| format!("ASL JSON must be an object: {}", path.display()))?;
        effective.extend(object.clone());
    }
    Ok(Value::Object(effective))
}

/// Read image-owned evidence without fingerprint normalization or group projection.
/// Callers retain their project lease and supply the canonical selected BIDS root.
pub(crate) fn read_image_metadata(root: &Path, image: &Path) -> AnyResult<(Value, Vec<PathBuf>)> {
    anyhow::ensure!(
        image.canonicalize()?.starts_with(root),
        "ASL image escapes BIDS root"
    );
    let sources = discover_metadata(root, image, &mut super::inventory::Inventory::default())?;
    for path in &sources.json_paths {
        anyhow::ensure!(
            path.canonicalize()?.starts_with(root),
            "ASL metadata escapes BIDS root"
        );
    }
    let value = load_effective_json(&sources, &mut ParseCache::default())?;
    Ok((value, sources.json_paths))
}

/// Source outcomes are reused, never merged acquisitions or validation results.
#[derive(Default)]
pub(super) struct ParseCache {
    json: HashMap<PathBuf, Result<Value, String>>,
    context: HashMap<PathBuf, Result<String, String>>,
    #[cfg(test)]
    pub json_reads: HashMap<PathBuf, usize>,
    #[cfg(test)]
    pub context_reads: HashMap<PathBuf, usize>,
}

impl ParseCache {
    pub fn json(&mut self, path: &Path) -> AnyResult<&Value> {
        self.json
            .entry(path.to_path_buf())
            .or_insert_with(|| {
                #[cfg(test)]
                {
                    *self.json_reads.entry(path.to_path_buf()).or_default() += 1;
                }
                parse_sidecar(path).map_err(|error| format!("{error:#}"))
            })
            .as_ref()
            .map_err(|error| anyhow::anyhow!("{error}"))
    }

    pub fn context(&mut self, path: &Path) -> AnyResult<&str> {
        self.context
            .entry(path.to_path_buf())
            .or_insert_with(|| {
                #[cfg(test)]
                {
                    *self.context_reads.entry(path.to_path_buf()).or_default() += 1;
                }
                parse_asl_context(path).map_err(|error| format!("{error:#}"))
            })
            .as_ref()
            .map(String::as_str)
            .map_err(|error| anyhow::anyhow!("{error}"))
    }
}

/// Parse a JSON sidecar file.
pub fn parse_sidecar(path: &Path) -> AnyResult<Value> {
    let file = std::fs::File::open(path)
        .with_context(|| format!("Failed to open sidecar {}", path.display()))?;
    let parsed: Value = serde_json::from_reader(file)
        .inspect_err(|error| {
            log::warn!("Failed to parse sidecar JSON {}: {}", path.display(), error);
        })
        .with_context(|| format!("Failed to parse sidecar JSON {}", path.display()))?;
    Ok(parsed)
}

/// Parse an ASL context TSV file.
///
/// Reads the TSV, skips the header row, and comma-joins the `volume_type` values (2nd column).
pub fn parse_asl_context(path: &Path) -> AnyResult<String> {
    let content = std::fs::read_to_string(path)
        .with_context(|| format!("Failed to read ASL context {}", path.display()))?;

    let mut volume_types = Vec::new();
    for (i, line) in content.lines().enumerate() {
        if i == 0 {
            // Skip header row
            continue;
        }
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        // The volume_type is the first (and typically only) column
        // Format: "volume_type" or tab-separated "volume_type\t..."
        let vol_type = line.split('\t').next().unwrap_or(line).trim();
        if !vol_type.is_empty() {
            volume_types.push(vol_type.to_string());
        }
    }

    Ok(volume_types.join(","))
}

/// Extract fingerprint fields from a sidecar JSON.
///
/// Per D4: top-level keys only. Keys absent at top-level → null in fingerprint.
pub fn extract_fingerprint(sidecar: &Value) -> HashMap<String, Value> {
    let mut fp = HashMap::new();

    for &field in FINGERPRINT_FIELDS {
        let value = sidecar.get(field).cloned().unwrap_or(Value::Null);
        let canonical = if field == "Manufacturer" {
            match value.as_str() {
                Some(s) => normalize_manufacturer_for_fingerprint(s)
                    .map(Value::String)
                    .unwrap_or(Value::Null),
                None => Value::Null,
            }
        } else if field == "PulseSequenceType" {
            match value.as_str() {
                Some(s) => normalize_pulse_sequence_for_fingerprint(s)
                    .map(Value::String)
                    .unwrap_or(Value::Null),
                None => Value::Null,
            }
        } else {
            canonicalize_fingerprint_value(field, &value)
        };
        fp.insert(field.to_string(), canonical);
    }

    fp
}

/// Canonicalize a single fingerprint value for hashing.
fn canonicalize_fingerprint_value(_field: &str, value: &Value) -> Value {
    match value {
        Value::Null => Value::Null,
        Value::Number(n) => {
            if let Some(f) = n.as_f64() {
                Value::String(canonicalize_number(f))
            } else {
                Value::Null
            }
        }
        Value::Array(arr) => {
            let canon = canonicalize_array(arr);
            Value::Array(canon)
        }
        Value::String(s) => Value::String(s.clone()),
        Value::Bool(b) => Value::String(b.to_string()),
        _ => Value::Null,
    }
}

/// Canonicalize a numeric value for fingerprint hashing (D5).
///
/// Rounds to 3 decimal places: `(value * 1000.0).round() / 1000.0`, then `format!("{:.3}", value)`.
pub fn canonicalize_number(value: f64) -> String {
    let rounded = (value * 1000.0).round() / 1000.0;
    format!("{:.3}", rounded)
}

/// Canonicalize an array for fingerprint hashing (D6).
///
/// Preserve order and multiplicity: timing arrays can describe volume/slice order.
/// Numeric arrays retain the scalar three-decimal canonicalization rule.
/// Other arrays remain unchanged.
pub fn canonicalize_array(arr: &[Value]) -> Vec<Value> {
    if arr.iter().all(Value::is_number) {
        arr.iter()
            .filter_map(Value::as_f64)
            .map(|n| Value::String(canonicalize_number(n)))
            .collect()
    } else {
        arr.to_vec()
    }
}

#[cfg(test)]
#[path = "tests/sidecar.rs"]
mod tests;
