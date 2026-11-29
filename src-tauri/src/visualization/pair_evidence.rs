//! Read-only scientific evidence for acquired runs, independent of chart data.
use super::{
    niivue_protocol::resolve_niivue_request,
    stats::{list_stats_files_impl, read_qcbf_data},
};
use crate::{
    app::state::AppState,
    error::{CommandError, IntoCommandResult, MutexExt},
    processing::SubjectInfo,
    project::{
        config::with_active_root,
        model::{DataSource, PairReviewFreshness, QcbfSource, RunCompletion},
        pair_reviews,
    },
};
use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashMap},
    path::{Path, PathBuf},
};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize, specta::Type)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RunEndpoint {
    pub subject_session: String,
    /// Canonical ExploreASL Session (GUI/BIDS Run), e.g. "2", not a visit.
    pub run: String,
}

#[derive(Debug, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct Evidence<T> {
    pub value: Option<T>,
    pub sources: Vec<String>,
    pub unavailable_reason: Option<String>,
}

impl<T> Evidence<T> {
    fn recorded(value: T, sources: Vec<String>) -> Self {
        Self {
            value: Some(value),
            sources,
            unavailable_reason: None,
        }
    }

    fn missing(reason: impl Into<String>) -> Self {
        Self {
            value: None,
            sources: vec![],
            unavailable_reason: Some(reason.into()),
        }
    }
}

#[derive(Debug, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct MeasurementSource {
    pub relative_path: String,
    pub column: String,
    pub units: String,
}

#[derive(Debug, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct RunEvidence {
    pub endpoint: RunEndpoint,
    pub acquired: bool,
    pub completion: RunCompletion,
    pub map: Evidence<String>,
    pub mask: Evidence<String>,
    pub mean_gm_cbf: Evidence<f64>,
    pub post_labeling_delay: Evidence<Value>,
    pub m0_type: Evidence<Value>,
    pub software_versions: Evidence<Value>,
    pub motion: Evidence<f64>,
    pub coverage: Evidence<f64>,
}

#[derive(Debug, Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct PairEvidence {
    pub reference: RunEvidence,
    pub compared: RunEvidence,
    pub measurement: Evidence<MeasurementSource>,
    pub review_freshness: BTreeMap<String, PairReviewFreshness>,
}

pub(crate) fn read_pair_evidence_impl(
    state: &AppState,
    generation: u64,
    reference: RunEndpoint,
    compared: RunEndpoint,
    measurement_source: Option<&str>,
) -> Result<PairEvidence> {
    with_active_root(state, generation, |root| {
        let (data_source, selected, reviews) = {
            let config = state.project_config.lock_or_bail("Project configuration")?;
            let document = &config
                .active
                .as_ref()
                .context("No active configuration")?
                .document;
            (
                document.project_meta.data_source,
                document
                    .ui_state
                    .data_vis
                    .as_ref()
                    .and_then(|vis| vis.qcbf_source.clone()),
                document.ui_state.manifest.pair_reviews.clone(),
            )
        };
        let bids_root = if data_source == DataSource::Bids {
            root.to_path_buf()
        } else {
            root.join("rawdata")
        };
        if bids_root != root && bids_root.exists() {
            confined(root, &bids_root)?;
        }
        let inventory = crate::processing::subjects::list_subjects_impl(
            root.display().to_string(),
            Some(
                if data_source == DataSource::Bids {
                    "bids"
                } else {
                    "dicom"
                }
                .into(),
            ),
        )
        .map_err(|error| anyhow::anyhow!(error.message))?;
        let (table, sources) = match eligible_measurements(root) {
            Ok(eligible) => {
                let sources = eligible
                    .iter()
                    .map(|(_, table)| table.source.clone())
                    .collect();
                (
                    select_measurement(eligible, selected.as_ref(), measurement_source),
                    sources,
                )
            }
            Err(reason) => (Err(reason), vec![]),
        };
        let measurement = Evidence {
            value: table.as_ref().ok().map(|table| MeasurementSource {
                relative_path: table.source.clone(),
                column: "Total_GM_B".into(),
                units: table.units.clone(),
            }),
            sources,
            unavailable_reason: table.as_ref().err().cloned(),
        };
        let reference = run_evidence(root, &bids_root, &inventory, reference, &table);
        let compared = run_evidence(root, &bids_root, &inventory, compared, &table);
        let review_freshness = reviews
            .into_iter()
            .filter_map(|(id, reviews)| {
                reviews
                    .iter()
                    .find(|review| review.matches(&reference.endpoint, &compared.endpoint))
                    .map(|review| {
                        (
                            id,
                            review.freshness(
                                &reference.endpoint,
                                &reference.completion,
                                &compared.completion,
                            ),
                        )
                    })
            })
            .collect();
        Ok(PairEvidence {
            reference,
            compared,
            measurement,
            review_freshness,
        })
    })
}

#[tauri::command]
#[specta::specta]
pub(crate) async fn read_pair_evidence(
    generation: u64,
    reference: RunEndpoint,
    compared: RunEndpoint,
    measurement_source: Option<String>,
    state: tauri::State<'_, AppState>,
) -> Result<PairEvidence, CommandError> {
    read_pair_evidence_impl(
        &state,
        generation,
        reference,
        compared,
        measurement_source.as_deref(),
    )
    .into_command_result()
}

/// Unlike processing's legacy normalizer, unknown tokens do not become run 1.
fn raw_run(raw: &str) -> Option<String> {
    let digits = raw
        .strip_prefix("ASL_")
        .or_else(|| raw.strip_prefix("asl_"))
        .unwrap_or(raw);
    if digits.is_empty() || !digits.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    digits
        .parse::<u32>()
        .ok()
        .filter(|n| *n > 0)
        .map(|n| n.to_string())
}

fn confined(root: &Path, path: &Path) -> Result<PathBuf> {
    let canonical = path.canonicalize()?;
    ensure!(
        canonical.starts_with(root) && canonical != root,
        "Source escapes its root"
    );
    Ok(canonical)
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root)
        .expect("Source was confined")
        .to_string_lossy()
        .replace('\\', "/")
}

struct MeanTable {
    source: String,
    units: String,
    hash: String,
    rows: Vec<HashMap<String, String>>,
}

fn eligible_measurements(root: &Path) -> Result<Vec<(String, MeanTable)>, String> {
    let stats = root.join("derivatives/ExploreASL/Population/Stats");
    confined(root, &stats).map_err(|_| "Population/Stats unavailable".to_string())?;
    let files = list_stats_files_impl(root.to_path_buf())
        .map_err(|_| "Stats discovery failed".to_string())?;
    let mut eligible = Vec::new();
    for file in files {
        if !file.file_name.starts_with("mean_qCBF_GM_")
            || !file.file_name.contains("_StandardSpace_Total_")
        {
            continue;
        }
        let Ok((inspection, rows)) = read_qcbf_data(root, &file.relative_path) else {
            continue;
        };
        let columns: Vec<_> = inspection
            .columns
            .iter()
            .filter(|column| column.original_name == "Total_GM_B")
            .collect();
        if columns.len() != 1 || columns[0].units.replace(' ', "").to_lowercase() != "ml/100g/min" {
            continue;
        }
        eligible.push((
            file.relative_path.clone(),
            MeanTable {
                source: format!(
                    "derivatives/ExploreASL/Population/Stats/{}",
                    file.relative_path
                ),
                units: columns[0].units.clone(),
                hash: inspection.qcbf_hash,
                rows,
            },
        ));
    }
    Ok(eligible)
}

fn select_measurement(
    mut eligible: Vec<(String, MeanTable)>,
    selected: Option<&QcbfSource>,
    requested: Option<&str>,
) -> Result<MeanTable, String> {
    if let Some(requested) = requested {
        return eligible
            .into_iter()
            .find_map(|(_, table)| (table.source == requested).then_some(table))
            .ok_or_else(|| "The selected mean-GM measurement table is no longer eligible".into());
    }
    let selected_index = selected.and_then(|selected| {
        eligible.iter().position(|(path, table)| {
            Path::new(path) == Path::new(&selected.relative_path)
                && table.hash == selected.file_hash
        })
    });
    if let Some(index) = selected_index {
        return Ok(eligible.swap_remove(index).1);
    }
    if eligible.len() == 1 {
        return Ok(eligible.remove(0).1);
    }
    if eligible.is_empty() {
        Err(
            "No eligible mean-qCBF GM standard-space Total table with Total_GM_B and CBF units"
                .into(),
        )
    } else {
        Err("Ambiguous mean-GM measurement source. Choose a table.".into())
    }
}

fn mean_value(table: &Result<MeanTable, String>, endpoint: &RunEndpoint) -> Evidence<f64> {
    let table = match table {
        Ok(table) => table,
        Err(reason) => return Evidence::missing(reason.clone()),
    };
    let rows: Vec<_> = table
        .rows
        .iter()
        .filter(|row| {
            row.get("participant_id") == Some(&endpoint.subject_session)
                && row.get("run").and_then(|run| raw_run(run)).as_ref() == Some(&endpoint.run)
        })
        .collect();
    let mut evidence = if rows.len() != 1 {
        Evidence::missing(if rows.is_empty() {
            "Exact run row not recorded"
        } else {
            "Ambiguous exact run rows"
        })
    } else {
        match rows[0]
            .get("Total_GM_B")
            .and_then(|value| value.parse::<f64>().ok())
            .filter(|value| value.is_finite())
        {
            Some(value) => Evidence::recorded(value, vec![]),
            None => Evidence::missing("Finite Total_GM_B not recorded"),
        }
    };
    evidence.sources.push(table.source.clone());
    evidence
}

fn volume(root: &Path, endpoint: &RunEndpoint, kind: &str) -> Evidence<String> {
    let request = format!("/{kind}/{}/ASL_{}", endpoint.subject_session, endpoint.run);
    match resolve_niivue_request(root.to_path_buf(), &request) {
        Ok((path, _)) => {
            let pop = root.join("derivatives/ExploreASL/Population");
            if confined(root, &pop).is_ok_and(|pop| path.starts_with(pop)) {
                let source = relative(root, &path);
                Evidence::recorded(source.clone(), vec![source])
            } else {
                Evidence::missing("Population source escapes its directory")
            }
        }
        Err(_) => Evidence::missing(format!("Exact run {kind} unavailable")),
    }
}

fn acquisition_field(
    root: &Path,
    metadata: &[Result<(Value, Vec<PathBuf>)>],
    key: &str,
) -> Evidence<Value> {
    let mut sources = Vec::new();
    let mut values = Vec::new();
    let mut failed = false;
    for result in metadata {
        match result {
            Ok((json, paths)) => {
                for path in paths {
                    let source = relative(root, path);
                    if !sources.contains(&source) {
                        sources.push(source);
                    }
                }
                values.push(json.get(key).filter(|value| match key {
                    "PostLabelingDelay" => {
                        value.as_f64().is_some_and(|n| n.is_finite())
                            || value.as_array().is_some_and(|a| {
                                !a.is_empty()
                                    && a.iter().all(|v| v.as_f64().is_some_and(|n| n.is_finite()))
                            })
                    }
                    _ => {
                        value.as_str().is_some_and(|s| !s.trim().is_empty())
                            || value.as_array().is_some_and(|a| {
                                !a.is_empty()
                                    && a.iter()
                                        .all(|v| v.as_str().is_some_and(|s| !s.trim().is_empty()))
                            })
                    }
                }));
            }
            Err(_) => failed = true,
        }
    }
    let recorded: Vec<_> = values.iter().filter_map(|value| *value).collect();
    let mut evidence = if recorded.windows(2).any(|pair| pair[0] != pair[1]) {
        Evidence::missing("Conflicting source image metadata")
    } else if failed {
        Evidence::missing("Source image metadata could not be read")
    } else if values.is_empty() || values.iter().any(Option::is_none) {
        Evidence::missing("Not recorded for every source image")
    } else {
        Evidence::recorded(recorded[0].clone(), vec![])
    };
    evidence.sources = sources;
    evidence
}

fn run_evidence(
    root: &Path,
    bids_root: &Path,
    inventory: &[SubjectInfo],
    endpoint: RunEndpoint,
    table: &Result<MeanTable, String>,
) -> RunEvidence {
    let canonical_run = raw_run(&endpoint.run).as_ref() == Some(&endpoint.run);
    let images: Vec<_> = if let Some(visit) =
        pair_reviews::acquired(inventory, &endpoint).filter(|_| canonical_run)
    {
        visit
            .source_files
            .iter()
            .filter(|image| image.asl_run.as_ref() == Some(&endpoint.run))
            .collect()
    } else {
        vec![]
    };
    let acquired = !images.is_empty();
    let metadata: Vec<_> = images
        .iter()
        .map(|image| {
            let path = bids_root.join(&image.relative_filename);
            crate::bids::sidecar::read_image_metadata(bids_root, &path)
        })
        .collect();
    let (motion, coverage) = if acquired {
        let path = root.join(format!(
            "derivatives/ExploreASL/{0}/QC_collection_{0}.json",
            endpoint.subject_session
        ));
        match confined(root, &path)
            .and_then(|path| crate::qc::extract_run_qc_outputs(&path, &endpoint.run))
        {
            Ok((coverage, motion)) => {
                let sources = vec![relative(root, &path)];
                let field = |value| Evidence {
                    value,
                    sources: sources.clone(),
                    unavailable_reason: value.is_none().then(|| "Not recorded".into()),
                };
                (field(motion), field(coverage))
            }
            Err(_) => (
                Evidence::missing("Exact run QC unavailable"),
                Evidence::missing("Exact run QC unavailable"),
            ),
        }
    } else {
        (
            Evidence::missing("Run association unavailable"),
            Evidence::missing("Run association unavailable"),
        )
    };
    RunEvidence {
        completion: if acquired {
            pair_reviews::completion(root, &endpoint)
        } else {
            RunCompletion {
                structural: None,
                asl: None,
            }
        },
        map: if acquired {
            volume(root, &endpoint, "qCBF")
        } else {
            Evidence::missing("Run association unavailable")
        },
        mask: if acquired {
            volume(root, &endpoint, "BrainMaskProcessing")
        } else {
            Evidence::missing("Run association unavailable")
        },
        mean_gm_cbf: if acquired {
            mean_value(table, &endpoint)
        } else {
            Evidence::missing("Run association unavailable")
        },
        post_labeling_delay: acquisition_field(root, &metadata, "PostLabelingDelay"),
        m0_type: acquisition_field(root, &metadata, "M0Type"),
        software_versions: acquisition_field(root, &metadata, "SoftwareVersions"),
        endpoint,
        acquired,
        motion,
        coverage,
    }
}
