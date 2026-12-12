use crate::processing::identifiers::{normalize_asl_run_id, normalize_asl_run_id_opt};
use crate::processing::subjects::*;
use std::fs;
use tauri::async_runtime::block_on;

// -------------------------------------------------------------------------
// list_subjects
// -------------------------------------------------------------------------

#[test]
fn list_subjects_bids_direct_scans_project_root() {
    let temp = tempfile::tempdir().unwrap();
    let root = &temp.path().join("rawdata");
    let perf = root.join("sub-01").join("perf");
    fs::create_dir_all(&perf).unwrap();
    fs::write(perf.join("sub-01_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_asl.json"), b"{}").unwrap();
    fs::create_dir(perf.join("sub-01_run-9_asl.nii.gz")).unwrap();
    for name in [
        "sub-01_echo-2_asl.nii",
        "sub-01_run-02_asl.nii.gz",
        "sub-01_m0scan.nii.gz",
        "sub-01_run-3_m0scan.json",
    ] {
        fs::write(perf.join(name), b"fake").unwrap();
    }
    let anat = root.join("sub-01/anat");
    fs::create_dir_all(&anat).unwrap();
    fs::write(anat.join("sub-01_T1w.nii.gz"), b"fake").unwrap();
    fs::create_dir_all(root.join("sub-02/perf")).unwrap();
    fs::write(root.join("sub-02/perf/sub-02_m0scan.json"), b"{}").unwrap();

    let mut direct = block_on(list_subjects(
        root.to_string_lossy().to_string(),
        Some("bids".to_string()),
    ))
    .expect("list_subjects should succeed for BIDS-direct");

    let mut subjects = block_on(list_subjects(temp.path().display().to_string(), None)).unwrap();
    direct.sort_by(|a, b| a.subject.cmp(&b.subject));
    subjects.sort_by(|a, b| a.subject.cmp(&b.subject));
    assert_eq!(
        serde_json::to_value(&subjects).unwrap(),
        serde_json::to_value(&direct).unwrap()
    );
    assert_eq!(subjects.len(), 2);
    assert_eq!(subjects[0].subject_session, "sub-01_1");
    assert_eq!(subjects[0].session, "1");
    assert_eq!(subjects[0].asl_runs, ["1", "2"]);
    let files = serde_json::to_value(&subjects[0]).unwrap();
    assert_eq!(
        files["sourceFiles"],
        serde_json::json!([
            {"relativeFilename":"sub-01/anat/sub-01_T1w.nii.gz","aslRun":null},
            {"relativeFilename":"sub-01/perf/sub-01_asl.nii.gz","aslRun":"1"},
            {"relativeFilename":"sub-01/perf/sub-01_echo-2_asl.nii","aslRun":"1"},
            {"relativeFilename":"sub-01/perf/sub-01_m0scan.nii.gz","aslRun":null},
            {"relativeFilename":"sub-01/perf/sub-01_run-02_asl.nii.gz","aslRun":"2"}
        ])
    );
    assert!(!subjects[1].has_asl);
    assert!(subjects[1].source_files.is_empty());
}

#[test]
fn list_subjects_keeps_colliding_acquisitions_and_checks_each_ipc_sidecar() {
    let temp = tempfile::tempdir().unwrap();
    let perf = temp.path().join("sub-01/perf");
    fs::create_dir_all(&perf).unwrap();
    for (acq, ext, json) in [
        (
            "multiPLD",
            "nii.gz",
            r#"{"PostLabelingDelay":[0.25,0.25,0.5]}"#,
        ),
        ("singlePLD", "nii.gz", r#"{"PostLabelingDelay":1.8}"#),
        ("other_run-2", "nii", r#"{"PostLabelingDelay":[1,2]}"#),
        (
            "repeat_run-3",
            "nii",
            r#"{"PostLabelingDelay":[0,1.8,1.8]}"#,
        ),
        ("broken_run-4", "nii", "{"),
    ] {
        let stem = format!("sub-01_acq-{acq}_asl");
        fs::write(perf.join(format!("{stem}.{ext}")), b"fake").unwrap();
        fs::write(perf.join(format!("{stem}.json")), json).unwrap();
    }
    let root = temp.path().display().to_string();
    let subjects = block_on(list_subjects(root.clone(), Some("bids".into()))).unwrap();
    let subject = &subjects[0];
    assert_eq!(subject.asl_runs, ["1", "2", "3", "4"]);
    assert_eq!(
        subject
            .source_files
            .iter()
            .filter(|f| f.asl_run.as_deref() == Some("1"))
            .count(),
        2
    );
    let files = serde_json::to_value(&subject.source_files).unwrap();
    let flagged: Vec<_> = files
        .as_array()
        .unwrap()
        .iter()
        .filter(|f| f["multiPld"] == true)
        .map(|f| f["relativeFilename"].as_str().unwrap())
        .collect();
    assert_eq!(
        flagged,
        [
            "sub-01/perf/sub-01_acq-multiPLD_asl.nii.gz",
            "sub-01/perf/sub-01_acq-other_run-2_asl.nii",
        ]
    );
    let inventory = list_subjects_impl(root, Some("bids".into())).unwrap();
    assert!(inventory[0].source_files.iter().all(|file| !file.multi_pld));
}

#[test]
fn list_subjects_returns_empty_when_rawdata_missing() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert!(subjects.is_empty());
}

#[test]
fn list_subjects_returns_subjects_with_sessions() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    fs::create_dir_all(rawdata.join("sub-001").join("ses-01").join("anat")).unwrap();
    fs::write(
        rawdata
            .join("sub-001")
            .join("ses-01")
            .join("anat")
            .join("sub-001_ses-01_T1w.nii.gz"),
        b"fake",
    )
    .unwrap();
    fs::create_dir_all(rawdata.join("sub-001").join("ses-01").join("perf")).unwrap();
    fs::write(
        rawdata
            .join("sub-001")
            .join("ses-01")
            .join("perf")
            .join("sub-001_ses-01_asl.nii.gz"),
        b"fake",
    )
    .unwrap();
    fs::create_dir_all(rawdata.join("sub-002").join("ses-02")).unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects.len(), 2);

    let sub001 = subjects.iter().find(|s| s.subject == "001").unwrap();
    assert_eq!(sub001.session, "01");
    assert_eq!(sub001.subject_session, "sub-001_01");
    assert!(sub001.has_structural);
    assert!(sub001.has_asl);

    let sub002 = subjects.iter().find(|s| s.subject == "002").unwrap();
    assert_eq!(sub002.session, "02");
    assert!(!sub002.has_structural);
    assert!(!sub002.has_asl);
}

#[test]
fn list_subjects_skips_non_sub_directories() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    fs::create_dir_all(rawdata.join("sub-001").join("ses-01")).unwrap();
    fs::create_dir_all(rawdata.join("README")).unwrap();
    fs::create_dir_all(rawdata.join("dataset")).unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects.len(), 1);
    assert_eq!(subjects[0].subject, "001");
}

#[test]
fn list_subjects_cross_sectional_defaults_session_to_1() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    let perf = rawdata.join("sub-01").join("perf");
    fs::create_dir_all(&perf).unwrap();
    fs::write(perf.join("sub-01_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_asl.json"), b"{}").unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects.len(), 1);
    let sub01 = &subjects[0];
    assert_eq!(sub01.subject, "01");
    assert_eq!(sub01.session, "1");
    assert_eq!(sub01.subject_session, "sub-01_1");
    assert!(sub01.has_asl);
    assert_eq!(sub01.asl_runs, vec!["1"]);
}

#[test]
fn list_subjects_parses_run_entities_from_filenames() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    let perf = rawdata.join("sub-01").join("ses-01").join("perf");
    fs::create_dir_all(&perf).unwrap();
    fs::write(perf.join("sub-01_ses-01_run-2_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_ses-01_run-2_asl.json"), b"{}").unwrap();
    fs::write(perf.join("sub-01_ses-01_run-5_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_ses-01_run-5_asl.json"), b"{}").unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects.len(), 1);
    assert_eq!(subjects[0].asl_runs, vec!["2", "5"]);
}

#[test]
fn list_subjects_normalizes_zero_padded_bids_run_to_exploreasl_legacy() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    let perf = rawdata.join("sub-01").join("ses-01").join("perf");
    fs::create_dir_all(&perf).unwrap();
    fs::write(perf.join("sub-01_ses-01_run-01_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_ses-01_run-01_asl.json"), b"{}").unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects.len(), 1);
    assert_eq!(subjects[0].asl_runs, vec!["1"]);
}

#[test]
fn list_subjects_normalizes_non_numeric_run_to_default() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let rawdata = root.join("rawdata");
    let perf = rawdata.join("sub-01").join("ses-01").join("perf");
    fs::create_dir_all(&perf).unwrap();
    fs::write(perf.join("sub-01_ses-01_run-pre_asl.nii.gz"), b"fake").unwrap();
    fs::write(perf.join("sub-01_ses-01_run-pre_asl.json"), b"{}").unwrap();

    let subjects = block_on(list_subjects(root.to_string_lossy().to_string(), None))
        .expect("list_subjects should succeed");

    assert_eq!(subjects[0].asl_runs, vec!["1"]);
}

#[test]
fn normalize_asl_run_id_matches_exploreasl_str2num() {
    assert_eq!(normalize_asl_run_id("01"), "1");
    assert_eq!(normalize_asl_run_id("ASL_01"), "1");
    assert_eq!(normalize_asl_run_id("2"), "2");
    assert_eq!(normalize_asl_run_id(""), "1");
    assert_eq!(normalize_asl_run_id("pre"), "1");
    assert_eq!(normalize_asl_run_id_opt(None), "1");
}
