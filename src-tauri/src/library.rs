use serde::Serialize;
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

pub const PAGE_EXTENSION: &str = "excalidraw";
const MAX_FOLDER_DEPTH: usize = 4;
const MAX_NAME_CHARS: usize = 100;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Page {
    pub path: String,
    pub name: String,
    pub modified: u64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Notebook {
    pub path: String,
    pub pages: Vec<Page>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum ReadOutcome {
    Unchanged,
    Missing,
    Changed { content: String, version: String },
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum SaveOutcome {
    Saved { version: String },
    Conflict,
    Missing,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct StoredPage {
    pub path: String,
    pub version: String,
}

pub fn text<E: std::fmt::Display>(error: E) -> String {
    error.to_string()
}

pub fn version_of(bytes: &[u8]) -> String {
    let mut hash: u128 = 0x6c62272e07bb014262b821756295c58d;
    for byte in bytes {
        hash ^= u128::from(*byte);
        hash = hash.wrapping_mul(0x0000000001000000000000000000013b);
    }
    format!("{hash:032x}")
}

pub fn resolve(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let mut out = root.to_path_buf();
    for component in Path::new(rel).components() {
        match component {
            Component::Normal(part) if !part.to_string_lossy().starts_with('.') => out.push(part),
            _ => return Err("That path is outside the drawings folder".into()),
        }
    }
    Ok(out)
}

fn resolve_page(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let path = resolve(root, rel)?;
    if path.extension().is_some_and(|e| e == PAGE_EXTENSION) {
        Ok(path)
    } else {
        Err("That isn't a drawing".into())
    }
}

fn resolve_notebook(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let path = resolve(root, rel)?;
    if path == root {
        return Err("Loose pages don't have a folder of their own".into());
    }
    Ok(path)
}

fn relative(root: &Path, path: &Path) -> String {
    path.strip_prefix(root).unwrap_or(path).to_string_lossy().into_owned()
}

pub fn clean_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if matches!(c, '/' | ':' | '\\') { '-' } else { c })
        .filter(|c| !c.is_control())
        .take(MAX_NAME_CHARS)
        .collect();
    let cleaned = cleaned.trim().trim_start_matches('.').trim();
    if cleaned.is_empty() { "Untitled".into() } else { cleaned.into() }
}

fn numbered(name: &str, attempt: usize) -> String {
    if attempt == 1 { name.into() } else { format!("{name} {attempt}") }
}

fn modified_ms(path: &Path) -> u64 {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_millis() as u64)
}

pub fn list(root: &Path) -> Result<Vec<Notebook>, String> {
    let mut notebooks = Vec::new();
    collect(root, root, 0, &mut notebooks).map_err(text)?;
    notebooks.sort_by_key(|n| (n.path.is_empty(), n.path.to_lowercase()));
    Ok(notebooks)
}

fn collect(root: &Path, dir: &Path, depth: usize, out: &mut Vec<Notebook>) -> std::io::Result<()> {
    let mut pages = Vec::new();
    for entry in fs::read_dir(dir)?.flatten() {
        let path = entry.path();
        if entry.file_name().to_string_lossy().starts_with('.') {
            continue;
        }
        if entry.file_type().is_ok_and(|t| t.is_dir()) {
            if depth < MAX_FOLDER_DEPTH {
                let _ = collect(root, &path, depth + 1, out);
            }
        } else if path.extension().is_some_and(|e| e == PAGE_EXTENSION) {
            pages.push(Page {
                path: relative(root, &path),
                name: path.file_stem().unwrap_or_default().to_string_lossy().into_owned(),
                modified: modified_ms(&path),
            });
        }
    }
    pages.sort_by_key(|p| p.name.to_lowercase());
    if depth == 1 || !pages.is_empty() {
        out.push(Notebook { path: relative(root, dir), pages });
    }
    Ok(())
}

pub fn read_page(root: &Path, rel: &str, known: Option<&str>) -> Result<ReadOutcome, String> {
    let bytes = match fs::read(resolve_page(root, rel)?) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(ReadOutcome::Missing),
        Err(e) => return Err(text(e)),
    };
    let version = version_of(&bytes);
    if known == Some(version.as_str()) {
        return Ok(ReadOutcome::Unchanged);
    }
    let content = String::from_utf8(bytes).map_err(|_| "This drawing isn't valid text".to_string())?;
    Ok(ReadOutcome::Changed { content, version })
}

pub fn save_page(root: &Path, rel: &str, content: &str, expected: &str) -> Result<SaveOutcome, String> {
    let page = resolve_page(root, rel)?;
    let target = match fs::canonicalize(&page) {
        Ok(target) => target,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(SaveOutcome::Missing),
        Err(e) => return Err(text(e)),
    };
    let stem = target.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let staged = target.with_file_name(format!(".{stem}.{}.tmp", std::process::id()));
    let outcome = replace_if_unchanged(&target, &staged, content, expected);
    if !matches!(outcome, Ok(SaveOutcome::Saved { .. })) {
        let _ = fs::remove_file(&staged);
    }
    outcome
}

fn replace_if_unchanged(target: &Path, staged: &Path, content: &str, expected: &str) -> Result<SaveOutcome, String> {
    let mut file = fs::File::create(staged).map_err(text)?;
    file.write_all(content.as_bytes()).map_err(text)?;
    file.sync_all().map_err(text)?;
    match fs::read(target) {
        Ok(current) if version_of(&current) != expected => return Ok(SaveOutcome::Conflict),
        Ok(_) => {}
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(SaveOutcome::Missing),
        Err(e) => return Err(text(e)),
    }
    if let Ok(meta) = fs::metadata(target) {
        let _ = fs::set_permissions(staged, meta.permissions());
    }
    fs::rename(staged, target).map_err(text)?;
    Ok(SaveOutcome::Saved { version: version_of(content.as_bytes()) })
}

pub fn create_page(root: &Path, notebook: &str, name: &str, content: &str) -> Result<StoredPage, String> {
    let dir = resolve(root, notebook)?;
    fs::create_dir_all(&dir).map_err(text)?;
    let name = clean_name(name);
    for attempt in 1.. {
        let path = dir.join(format!("{}.{PAGE_EXTENSION}", numbered(&name, attempt)));
        match fs::OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                let written = file.write_all(content.as_bytes()).and_then(|()| file.sync_all());
                if let Err(e) = written {
                    let _ = fs::remove_file(&path);
                    return Err(text(e));
                }
                return Ok(StoredPage { path: relative(root, &path), version: version_of(content.as_bytes()) });
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(text(e)),
        }
    }
    unreachable!()
}

pub fn create_notebook(root: &Path, name: &str) -> Result<String, String> {
    let name = clean_name(name);
    fs::create_dir_all(root).map_err(text)?;
    for attempt in 1.. {
        let path = root.join(numbered(&name, attempt));
        match fs::create_dir(&path) {
            Ok(()) => return Ok(relative(root, &path)),
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(text(e)),
        }
    }
    unreachable!()
}

fn move_to(root: &Path, from: &Path, dir: &Path, name: &str, extension: &str) -> Result<String, String> {
    let mut to = dir.join(format!("{name}{extension}"));
    let only_case_differs = to.to_string_lossy().to_lowercase() == from.to_string_lossy().to_lowercase();
    if !only_case_differs {
        let mut attempt = 1;
        while fs::symlink_metadata(&to).is_ok() {
            attempt += 1;
            to = dir.join(format!("{}{extension}", numbered(name, attempt)));
        }
    }
    fs::rename(from, &to).map_err(text)?;
    Ok(relative(root, &to))
}

pub fn rename_page(root: &Path, rel: &str, name: &str) -> Result<String, String> {
    let from = resolve_page(root, rel)?;
    let dir = from.parent().ok_or("That page has no folder")?.to_path_buf();
    move_to(root, &from, &dir, &clean_name(name), &format!(".{PAGE_EXTENSION}"))
}

pub fn move_page(root: &Path, rel: &str, notebook: &str) -> Result<String, String> {
    let from = resolve_page(root, rel)?;
    let dir = resolve(root, notebook)?;
    if from.parent() == Some(dir.as_path()) {
        return Ok(rel.into());
    }
    let name = from.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    move_to(root, &from, &dir, &name, &format!(".{PAGE_EXTENSION}"))
}

pub fn rename_notebook(root: &Path, rel: &str, name: &str) -> Result<String, String> {
    let from = resolve_notebook(root, rel)?;
    let dir = from.parent().ok_or("That notebook has no folder")?.to_path_buf();
    move_to(root, &from, &dir, &clean_name(name), "")
}

pub fn trash(root: &Path, rel: &str) -> Result<(), String> {
    let path = resolve_notebook(root, rel)?;
    #[allow(unused_mut)]
    let mut context = trash::TrashContext::default();
    #[cfg(target_os = "macos")]
    {
        use trash::macos::{DeleteMethod, TrashContextExtMacos};
        context.set_delete_method(DeleteMethod::NsFileManager);
    }
    context.delete(path).map_err(text)
}

pub fn text_in_drawing(json: &str) -> String {
    let Ok(drawing) = serde_json::from_str::<serde_json::Value>(json) else { return String::new() };
    let Some(elements) = drawing["elements"].as_array() else { return String::new() };
    let words: Vec<&str> = elements
        .iter()
        .filter(|e| e["type"] == "text" && e["isDeleted"] != true)
        .filter_map(|e| e["originalText"].as_str().or_else(|| e["text"].as_str()))
        .collect();
    words.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    struct TempLibrary(PathBuf);

    impl TempLibrary {
        fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let id = NEXT.fetch_add(1, Ordering::Relaxed);
            let dir = std::env::temp_dir().join(format!("ink-test-{}-{id}", std::process::id()));
            fs::create_dir_all(&dir).unwrap();
            TempLibrary(dir)
        }
        fn file(&self, rel: &str) -> PathBuf {
            self.0.join(rel)
        }
        fn contents(&self, rel: &str) -> String {
            fs::read_to_string(self.file(rel)).unwrap()
        }
    }

    impl Drop for TempLibrary {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn save_refuses_to_replace_a_file_that_changed_outside() {
        let lib = TempLibrary::new();
        let page = create_page(&lib.0, "apps", "tex", "first").unwrap();
        fs::write(lib.file(&page.path), "edited elsewhere").unwrap();

        assert_eq!(save_page(&lib.0, &page.path, "mine", &page.version), Ok(SaveOutcome::Conflict));
        assert_eq!(lib.contents(&page.path), "edited elsewhere");
        assert_eq!(fs::read_dir(lib.file("apps")).unwrap().count(), 1);
    }

    #[test]
    fn save_returns_the_version_a_later_read_recognises() {
        let lib = TempLibrary::new();
        let page = create_page(&lib.0, "", "loose", "first").unwrap();
        let SaveOutcome::Saved { version } = save_page(&lib.0, &page.path, "second", &page.version).unwrap() else {
            panic!("expected the save to go through")
        };

        assert_eq!(lib.contents(&page.path), "second");
        assert_eq!(read_page(&lib.0, &page.path, Some(&version)), Ok(ReadOutcome::Unchanged));
        assert_eq!(
            read_page(&lib.0, &page.path, Some(&page.version)),
            Ok(ReadOutcome::Changed { content: "second".into(), version })
        );
    }

    #[test]
    fn save_reports_a_deleted_page_instead_of_reviving_it() {
        let lib = TempLibrary::new();
        let page = create_page(&lib.0, "", "gone", "first").unwrap();
        fs::remove_file(lib.file(&page.path)).unwrap();

        assert_eq!(save_page(&lib.0, &page.path, "mine", &page.version), Ok(SaveOutcome::Missing));
        assert!(!lib.file(&page.path).exists());
    }

    #[test]
    fn creating_renaming_and_moving_never_replace_another_page() {
        let lib = TempLibrary::new();
        create_page(&lib.0, "a", "plan", "one").unwrap();
        let second = create_page(&lib.0, "a", "plan", "two").unwrap();
        assert_eq!(second.path, "a/plan 2.excalidraw");

        let other = create_page(&lib.0, "b", "other", "three").unwrap();
        let renamed = rename_page(&lib.0, &other.path, "plan").unwrap();
        assert_eq!(move_page(&lib.0, &renamed, "a").unwrap(), "a/plan 3.excalidraw");

        assert_eq!(lib.contents("a/plan.excalidraw"), "one");
        assert_eq!(lib.contents("a/plan 2.excalidraw"), "two");
        assert_eq!(lib.contents("a/plan 3.excalidraw"), "three");
    }

    #[test]
    fn a_rename_can_change_only_the_capitals() {
        let lib = TempLibrary::new();
        let page = create_page(&lib.0, "", "kv cache", "x").unwrap();
        assert_eq!(rename_page(&lib.0, &page.path, "KV cache").unwrap(), "KV cache.excalidraw");
        assert_eq!(list(&lib.0).unwrap()[0].pages[0].name, "KV cache");
    }

    #[test]
    fn paths_cannot_leave_the_library_and_names_cannot_add_folders() {
        let lib = TempLibrary::new();
        for rel in ["../out.excalidraw", "/etc/out.excalidraw", "a/../../out.excalidraw", ".git/x.excalidraw"] {
            assert!(read_page(&lib.0, rel, None).is_err(), "{rel} was accepted");
        }
        assert!(read_page(&lib.0, "notes.txt", None).is_err());
        assert!(trash(&lib.0, "").is_err());
        assert_eq!(create_page(&lib.0, "", "../a/b", "x").unwrap().path, "-a-b.excalidraw");
    }

    #[test]
    fn lists_empty_notebooks_nested_folders_and_loose_pages() {
        let lib = TempLibrary::new();
        fs::create_dir_all(lib.file("empty")).unwrap();
        fs::create_dir_all(lib.file(".git")).unwrap();
        fs::write(lib.file("notes.txt"), "").unwrap();
        create_page(&lib.0, "work/deep", "nested", "x").unwrap();
        create_page(&lib.0, "", "loose one", "x").unwrap();

        let found: Vec<(String, usize)> =
            list(&lib.0).unwrap().into_iter().map(|n| (n.path, n.pages.len())).collect();
        assert_eq!(found, [("empty".into(), 0), ("work".into(), 0), ("work/deep".into(), 1), (String::new(), 1)]);
    }

    #[test]
    fn finds_only_visible_text_in_a_drawing() {
        let json = r#"{"elements":[
            {"type":"text","text":"wrapped\nline","originalText":"wrapped line"},
            {"type":"text","text":"old","isDeleted":true},
            {"type":"rectangle"}]}"#;
        assert_eq!(text_in_drawing(json), "wrapped line");
        assert_eq!(text_in_drawing("not json"), "");
    }
}
