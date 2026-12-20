use std::collections::HashMap;
use std::ffi::OsString;
use std::fs::FileType;
use std::path::{Path, PathBuf};

use super::sidecar::MetadataCandidate;

pub(super) struct Entry {
    pub path: PathBuf,
    pub name: OsString,
    pub file_type: Option<FileType>,
}

#[derive(Default)]
pub(super) struct Directory {
    pub entries: Vec<Entry>,
    pub error: Option<std::io::Error>,
    pub open_failed: bool,
    pub candidates: Vec<MetadataCandidate>,
}

/// First observations belong to one scan, including partially failed listings.
#[derive(Default)]
pub(super) struct Inventory {
    directories: HashMap<PathBuf, Directory>,
    #[cfg(test)]
    pub reads: HashMap<PathBuf, usize>,
}

impl Inventory {
    pub fn directory(&mut self, path: &Path) -> &Directory {
        self.directories
            .entry(path.to_path_buf())
            .or_insert_with(|| {
                #[cfg(test)]
                {
                    *self.reads.entry(path.to_path_buf()).or_default() += 1;
                }
                let mut directory = Directory::default();
                match std::fs::read_dir(path) {
                    Ok(entries) => {
                        for entry in entries {
                            match entry {
                                Ok(entry) => directory.entries.push(Entry {
                                    path: entry.path(),
                                    name: entry.file_name(),
                                    // Do not retain DirEntry: on Unix it retains a directory handle.
                                    file_type: entry.file_type().ok(),
                                }),
                                Err(error) => {
                                    directory.error.get_or_insert(error);
                                }
                            }
                        }
                    }
                    Err(error) => {
                        directory.open_failed = true;
                        directory.error = Some(error);
                    }
                }
                directory.candidates = super::sidecar::metadata_candidates(&directory.entries);
                directory
            })
    }
}
