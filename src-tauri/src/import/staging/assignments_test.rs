use super::*;
use serde_json::json;

fn entry(modality: &str, run: &str) -> StagingEntry {
    StagingEntry {
        subject: "SUB1".into(),
        session: "02".into(),
        run: format!("raw-run-{run}"),
        run_alias: format!("ASL_{run}"),
        modality: modality.into(),
        original_subject: "raw-subject".into(),
        original_session: "follow-up".into(),
        original_run: format!("raw-run-{run}"),
        source_path: "/unused".into(),
    }
}

fn config() -> ImportSnapshot {
    serde_json::from_value(json!({
        "sourceDataPath": "", "pathPatterns": [], "tokenizerConfigs": {},
        "bMatchDirectories": true, "modalityAliases": [], "runAliases": [], "subjectRenames": [],
        "sessionAliases": [{"captured": "follow-up", "alias": "02", "index": 1}],
        "metadataGroups": [{"id": "g", "label": "Group", "bidsParams": {"M0Type": "Separate"}}],
        "subjectRows": [{"id": "SUB1/follow-up", "subject": "SUB1", "session": "follow-up", "groupId": "g"}]
    })).unwrap()
}

#[test]
fn separate_m0_is_required_for_each_final_subject_visit_and_run() {
    let config = config();
    let mut entries = vec![entry("ASL4D", "1"), entry("M0", "1"), entry("ASL4D", "2")];
    let issues = assignment_issues(&entries, &config);
    assert_eq!(issues.len(), 1);
    assert_eq!(issues[0].code, StagingIssueCode::MissingSeparateM0);
    assert_eq!(issues[0].entry_index, Some(2));
    entries.push(entry("M0", "2"));
    assert!(assignment_issues(&entries, &config).is_empty());
    assert_eq!(config.subject_rows[0].session, "follow-up");

    for field in ["subject", "session", "run"] {
        let mut m0 = entry("M0", "1");
        match field {
            "subject" => m0.subject = "OTHER".into(),
            "session" => m0.session = "01".into(),
            _ => m0.run_alias = "ASL_2".into(),
        }
        assert_eq!(
            assignment_issues(&[entry("ASL4D", "1"), m0], &config)[0].code,
            StagingIssueCode::MissingSeparateM0
        );
    }
}

#[test]
fn missing_unknown_mismatched_or_ambiguous_assignments_do_not_bypass_admission() {
    for variant in [
        "missing",
        "unknown",
        "subject",
        "session",
        "duplicate",
        "duplicate-group",
    ] {
        let mut config = config();
        match variant {
            "missing" => config.subject_rows.clear(),
            "unknown" => config.subject_rows[0].group_id = "unknown".into(),
            "subject" => config.subject_rows[0].subject = "raw-subject".into(),
            "session" => config.subject_rows[0].session = "wrong".into(),
            "duplicate" => config.subject_rows.push(config.subject_rows[0].clone()),
            _ => config
                .metadata_groups
                .push(config.metadata_groups[0].clone()),
        }
        assert_eq!(
            assignment_issues(&[entry("ASL4D", "1"), entry("M0", "1")], &config)[0].code,
            StagingIssueCode::InvalidGroupAssignment,
            "{variant}"
        );
    }
}

#[test]
fn other_m0_types_and_structural_only_plans_are_unaffected() {
    for kind in [M0Type::Included, M0Type::Absent, M0Type::Estimate] {
        let mut config = config();
        config.metadata_groups[0].bids_params.M0Type = Some(kind);
        assert!(assignment_issues(&[entry("ASL4D", "1")], &config).is_empty());
    }
    let mut config = config();
    config.subject_rows.clear();
    config.metadata_groups.clear();
    assert!(assignment_issues(&[entry("T1w", "1")], &config).is_empty());
}

#[test]
fn native_preview_and_launch_admission_use_accepted_assignments_without_mutation() {
    use super::super::{STAGING_DIRECTORY, preflight_staging_plan_for_state};
    use crate::project::{config, model::DataSource, ownership};
    let workspace = tempfile::tempdir().unwrap();
    let root = workspace.path().canonicalize().unwrap();
    let source = root.join("source.dcm");
    std::fs::write(&source, "source").unwrap();
    std::fs::create_dir(root.join(STAGING_DIRECTORY)).unwrap();
    let sentinel = root.join(STAGING_DIRECTORY).join("sentinel");
    std::fs::write(&sentinel, "unchanged").unwrap();
    let state = AppState::default();
    ownership::own_project(&state, &root);
    let snapshot = config();
    let mut document =
        config::defaults("Import".into(), DataSource::Dicom, "profile".into()).unwrap();
    document.mapping_state.metadata_groups = Some(snapshot.metadata_groups);
    document.mapping_state.subject_rows = Some(snapshot.subject_rows);
    document.mapping_state.session_aliases = Some(snapshot.session_aliases);
    state.project_config.lock().unwrap().active = Some(config::ActiveProjectConfig {
        document,
        ownership: ownership::active(&state).unwrap(),
        generation: 1,
        accepted_revision: 0,
        persisted_revision: 0,
        recovered_from_backup: false,
    });
    let mut asl = entry("ASL4D", "1");
    asl.source_path = source.display().to_string();
    let preview = preflight_staging_plan_for_state(&state, &[asl.clone()]);
    assert!(!preview.valid);
    assert_eq!(preview.issues[0].code, StagingIssueCode::MissingSeparateM0);
    assert_eq!(
        assignment_issues_for_state(&state, &[asl.clone()]),
        preview.issues
    );

    use tauri::Manager;
    let app = tauri::test::mock_builder()
        .manage(state)
        .build(tauri::test::mock_context(tauri::test::noop_assets()))
        .unwrap();
    let state = app.state::<AppState>();
    for (session, expected) in [
        ("02", StagingIssueCode::MissingSeparateM0),
        ("follow-up", StagingIssueCode::InvalidSession),
    ] {
        let mut value = asl.clone();
        value.session = session.into();
        let error = crate::import::pipeline::run_import_pipeline_impl(
            app.handle().clone(),
            &state,
            vec![value],
            json!({}),
            json!({"StudyPars": [{"M0Type": "Absent"}]}),
            crate::execution::profile::ExecutionProfile::Matlab {
                id: "profile".into(),
                label: "not reached".into(),
                matlab_path: "not reached".into(),
                explore_asl_path: "not reached".into(),
                explore_asl_version: None,
            },
            vec!["SUB1".into()],
            None,
            "not-admitted".into(),
            "not-admitted".into(),
        )
        .unwrap_err();
        let crate::import::types::ImportCommandError::Preflight { issues, .. } = error else {
            panic!("expected structured preflight rejection");
        };
        assert!(issues.iter().any(|issue| issue.code == expected));
        assert_eq!(std::fs::read_to_string(&sentinel).unwrap(), "unchanged");
        assert!(state.import_state.lock().unwrap().run_id.is_empty());
    }
}
