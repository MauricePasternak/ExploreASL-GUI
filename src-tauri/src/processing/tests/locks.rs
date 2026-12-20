use super::common::*;
use crate::processing::locks::*;
use std::fs;
use tauri::async_runtime::block_on;

// -------------------------------------------------------------------------
// determine_status
// -------------------------------------------------------------------------

#[test]
fn determine_status_returns_pending_when_no_status_files() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();

    let (status, steps, locked) = determine_status(dir);
    assert_eq!(status, "pending");
    assert!(steps.is_empty());
    assert!(!locked);
}

#[test]
fn determine_status_returns_incomplete_when_status_files_without_ready() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    fs::write(dir.join("060_Segment_T1w.status"), "").unwrap();
    fs::write(dir.join("070_SkullStrip_T1w.status"), "").unwrap();

    let (status, steps, locked) = determine_status(dir);
    assert_eq!(status, "incomplete");
    assert_eq!(steps.len(), 2);
    assert!(!locked);
    fs::create_dir_all(dir.join("locked")).unwrap();
    let (status, steps, locked) = determine_status(dir);
    assert_eq!(status, "incomplete");
    assert!(locked);
    assert!(steps.contains(&"060_Segment_T1w".to_string()));
}

#[test]
fn determine_status_complete_overrides_locked() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    fs::create_dir_all(dir.join("locked")).unwrap();
    fs::write(dir.join("100_VisualQC_Structural.status"), "").unwrap();
    fs::write(dir.join("010_LinearReg_T1w2MNI.status"), "").unwrap();
    fs::write(dir.join("060_Segment_T1w.status"), "").unwrap();
    fs::write(dir.join("030_FLAIR_BiasfieldCorrection.status"), "").unwrap();
    fs::write(dir.join("999_ready.status"), "").unwrap();

    let (status, steps, locked) = determine_status(dir);
    assert_eq!(status, "complete");
    assert!(!locked);
    assert_eq!(
        steps,
        vec![
            "010_LinearReg_T1w2MNI",
            "030_FLAIR_BiasfieldCorrection",
            "060_Segment_T1w",
            "100_VisualQC_Structural",
        ]
    );
    fs::remove_dir(dir.join("locked")).unwrap();
    assert_eq!(determine_status(dir), (status, steps, false));
}

// -------------------------------------------------------------------------
// read_lock_status
// -------------------------------------------------------------------------

#[test]
fn read_lock_status_returns_empty_when_lock_dir_missing() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();

    let statuses =
        block_on(read_lock_status(root.to_string_lossy().to_string())).expect("should succeed");

    assert!(statuses.is_empty());
}

#[test]
fn read_lock_status_parses_all_modules() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    create_lock_tree(root);

    let statuses =
        block_on(read_lock_status(root.to_string_lossy().to_string())).expect("should succeed");

    let structural = statuses
        .iter()
        .find(|s| s.module_name == "xASL_module_Structural")
        .expect("structural status should exist");
    assert_eq!(structural.subject_session, "sub-001_01");
    assert_eq!(structural.status, "complete");
    assert!(!structural.locked);

    let asl = statuses
        .iter()
        .find(|s| s.module_name == "xASL_module_ASL")
        .expect("asl status should exist");
    assert_eq!(asl.subject_session, "sub-001_01");
    assert_eq!(asl.status, "incomplete");
    assert!(asl.locked);
    assert_eq!(asl.run, Some("1".to_string()));

    let pop = statuses
        .iter()
        .find(|s| s.module_name == "xASL_module_Population")
        .expect("population status should exist");
    assert_eq!(pop.status, "complete");
    assert!(pop.subject_session.is_empty());
}

#[test]
fn read_lock_status_detects_outdated_status() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let lock = root.join("derivatives").join("ExploreASL").join("lock");

    let struct_sub = lock
        .join("xASL_module_Structural")
        .join("sub-001_01")
        .join("xASL_module_Structural");
    fs::create_dir_all(&struct_sub).unwrap();
    let struct_ready = struct_sub.join("999_ready.status");

    let asl_run = lock
        .join("xASL_module_ASL")
        .join("sub-001_01")
        .join("xASL_module_ASL_ASL_1");
    fs::create_dir_all(&asl_run).unwrap();
    let asl_ready = asl_run.join("999_ready.status");

    fs::write(&asl_ready, "").unwrap();
    let log = root.join("derivatives/ExploreASL/log");
    fs::create_dir_all(&log).unwrap();
    fs::write(log.join("xASL_module_ASL_sub-001_01_ASL_2.log"), "success").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(15));
    fs::write(&struct_ready, "").unwrap();

    let statuses =
        block_on(read_lock_status(root.to_string_lossy().to_string())).expect("should succeed");

    let asl: Vec<_> = statuses
        .iter()
        .filter(|s| s.module_name == "xASL_module_ASL" && s.subject_session == "sub-001_01")
        .collect();
    assert_eq!(asl.len(), 2);
    assert_eq!(asl[0].run.as_deref(), Some("1"));
    assert_eq!(asl[1].run.as_deref(), Some("2"));
    assert!(asl.iter().all(|s| s.status == "outdated"));
    assert!(asl[1].completed_steps.is_empty());
    assert!(!asl[1].locked);
}

#[test]
fn read_lock_status_preserves_overlapping_session_prefixes_and_run_order() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let lock = root.join("derivatives/ExploreASL/lock");
    let log = root.join("derivatives/ExploreASL/log");
    fs::create_dir_all(&log).unwrap();
    for ss in ["sub-001_01", "sub-001_01_ASL"] {
        fs::write(
            log.join(format!("xASL_module_ASL_{ss}_ASL_1.log")),
            "success",
        )
        .unwrap();
        fs::write(
            log.join(format!("xASL_module_ASL_{ss}_ASL_01.log")),
            "success",
        )
        .unwrap();
        fs::create_dir_all(
            lock.join("xASL_module_ASL")
                .join(ss)
                .join("xASL_module_ASL_ASL_02"),
        )
        .unwrap();
    }
    // Only the overlapping filename prefixes discover the shorter session's run.
    fs::remove_file(log.join("xASL_module_ASL_sub-001_01_ASL_1.log")).unwrap();
    fs::remove_file(log.join("xASL_module_ASL_sub-001_01_ASL_01.log")).unwrap();
    let ready = root.join(".easl_staging/derivatives/ExploreASL/lock/xASL_module_ASL/sub-001_01/xASL_module_ASL_ASL_1");
    fs::create_dir_all(&ready).unwrap();
    fs::write(ready.join("999_ready.status"), "").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(15));
    for ss in ["sub-001_01", "sub-001_01_ASL"] {
        let structural = lock
            .join("xASL_module_Structural")
            .join(ss)
            .join("xASL_module_Structural");
        fs::create_dir_all(&structural).unwrap();
        fs::write(structural.join("999_ready.status"), "").unwrap();
    }
    let statuses = block_on(read_lock_status(root.to_string_lossy().into())).unwrap();
    for ss in ["sub-001_01", "sub-001_01_ASL"] {
        let rows: Vec<_> = statuses
            .iter()
            .filter(|s| s.subject_session == ss && s.module_name == "xASL_module_ASL")
            .collect();
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].run.as_deref(), Some("2"));
        assert_eq!(rows[0].status, "pending");
        assert_eq!(rows[1].run.as_deref(), Some("1"));
        assert_eq!(rows[1].status, "outdated");
    }
}

#[test]
fn read_lock_status_keeps_exact_completion_probes_and_log_precedence() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let structural = root.join(
        "derivatives/ExploreASL/lock/xASL_module_Structural/sub-001_01/xASL_module_Structural",
    );
    let canonical = root.join("derivatives/ExploreASL/log");
    let staging = root.join(".easl_staging/derivatives/ExploreASL/log");
    fs::create_dir_all(&structural).unwrap();
    fs::create_dir_all(&canonical).unwrap();
    fs::create_dir_all(&staging).unwrap();
    fs::write(
        canonical.join("xASL_module_ASL_sub-001_01_ASL_1.log"),
        "success",
    )
    .unwrap();
    fs::write(
        staging.join("xASL_module_ASL_sub-001_01_ASL_02.log"),
        "success",
    )
    .unwrap();
    std::thread::sleep(std::time::Duration::from_millis(15));
    fs::write(structural.join("999_ready.status"), "").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(15));
    fs::write(
        staging.join("xASL_module_ASL_sub-001_01_ASL_1.log"),
        "success",
    )
    .unwrap();
    let statuses = block_on(read_lock_status(root.to_string_lossy().into())).unwrap();
    let rows: Vec<_> = statuses
        .iter()
        .filter(|s| s.module_name == "xASL_module_ASL")
        .collect();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].run.as_deref(), Some("1"));
    assert_eq!(rows[0].status, "outdated");
}

#[test]
fn read_lock_status_population_uses_non_directory_run_candidates() {
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    let canonical = root.join("derivatives/ExploreASL/lock/xASL_module_ASL/sub-001_01");
    let staging = root.join(".easl_staging/derivatives/ExploreASL/lock/xASL_module_ASL/sub-001_01/xASL_module_ASL_ASL_1");
    let population =
        root.join("derivatives/ExploreASL/lock/xASL_module_Population/xASL_module_Population");
    fs::create_dir_all(&canonical).unwrap();
    fs::create_dir_all(&staging).unwrap();
    fs::create_dir_all(&population).unwrap();
    fs::write(canonical.join("xASL_module_ASL_ASL_01"), "").unwrap();
    fs::write(population.join("999_ready.status"), "").unwrap();
    std::thread::sleep(std::time::Duration::from_millis(15));
    fs::write(staging.join("999_ready.status"), "").unwrap();
    let statuses = block_on(read_lock_status(root.to_string_lossy().into())).unwrap();
    assert_eq!(statuses.len(), 1);
    assert_eq!(statuses[0].module_name, "xASL_module_Population");
    assert_eq!(statuses[0].status, "outdated");
}
