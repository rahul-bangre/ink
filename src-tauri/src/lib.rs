#[cfg(debug_assertions)]
mod automation;
mod library;
mod watch;

use library::{Notebook, ReadOutcome, SaveOutcome, StoredPage};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, State};

type Res<T> = Result<T, String>;

struct IndexedText {
    modified: u64,
    text: String,
}

struct AppState {
    root: PathBuf,
    writes: Mutex<()>,
    watcher: Mutex<Option<watch::Handle>>,
    search_index: Mutex<HashMap<String, IndexedText>>,
}

fn library_root(app: &AppHandle) -> Res<PathBuf> {
    #[cfg(debug_assertions)]
    if let Some(dir) = std::env::var_os("INK_LIBRARY") {
        return Ok(dir.into());
    }
    Ok(app.path().document_dir().map_err(library::text)?.join("Drawings"))
}

#[tauri::command(async)]
fn open_library(app: AppHandle, state: State<AppState>) -> Res<Vec<Notebook>> {
    std::fs::create_dir_all(&state.root).map_err(library::text)?;
    let mut watcher = state.watcher.lock().unwrap();
    if watcher.is_none() {
        *watcher = Some(watch::watch(app, &state.root)?);
    }
    library::list(&state.root)
}

#[tauri::command(async)]
fn list_library(state: State<AppState>) -> Res<Vec<Notebook>> {
    library::list(&state.root)
}

#[tauri::command(async)]
fn read_page(state: State<AppState>, path: String, known: Option<String>) -> Res<ReadOutcome> {
    library::read_page(&state.root, &path, known.as_deref())
}

#[tauri::command(async)]
fn save_page(state: State<AppState>, path: String, content: String, expected: String) -> Res<SaveOutcome> {
    let _guard = state.writes.lock().unwrap();
    library::save_page(&state.root, &path, &content, &expected)
}

#[tauri::command(async)]
fn create_page(state: State<AppState>, notebook: String, name: String, content: String) -> Res<StoredPage> {
    let _guard = state.writes.lock().unwrap();
    library::create_page(&state.root, &notebook, &name, &content)
}

#[tauri::command(async)]
fn create_notebook(state: State<AppState>, name: String) -> Res<String> {
    let _guard = state.writes.lock().unwrap();
    library::create_notebook(&state.root, &name)
}

#[tauri::command(async)]
fn rename_page(state: State<AppState>, path: String, name: String) -> Res<String> {
    let _guard = state.writes.lock().unwrap();
    library::rename_page(&state.root, &path, &name)
}

#[tauri::command(async)]
fn move_page(state: State<AppState>, path: String, notebook: String) -> Res<String> {
    let _guard = state.writes.lock().unwrap();
    library::move_page(&state.root, &path, &notebook)
}

#[tauri::command(async)]
fn rename_notebook(state: State<AppState>, path: String, name: String) -> Res<String> {
    let _guard = state.writes.lock().unwrap();
    library::rename_notebook(&state.root, &path, &name)
}

#[tauri::command(async)]
fn trash(state: State<AppState>, path: String) -> Res<()> {
    let _guard = state.writes.lock().unwrap();
    library::trash(&state.root, &path)
}

#[tauri::command(async)]
fn search_pages(state: State<AppState>, query: String) -> Res<Vec<String>> {
    let needle = query.trim().to_lowercase();
    if needle.is_empty() {
        return Ok(Vec::new());
    }
    let pages: Vec<library::Page> = library::list(&state.root)?.into_iter().flat_map(|n| n.pages).collect();
    let mut index = state.search_index.lock().unwrap();
    index.retain(|path, _| pages.iter().any(|p| p.path == *path));
    let mut matches = Vec::new();
    for page in pages {
        if index.get(&page.path).is_none_or(|entry| entry.modified != page.modified) {
            let Ok(ReadOutcome::Changed { content, .. }) = library::read_page(&state.root, &page.path, None) else {
                continue;
            };
            let text = library::text_in_drawing(&content).to_lowercase();
            index.insert(page.path.clone(), IndexedText { modified: page.modified, text });
        }
        if page.name.to_lowercase().contains(&needle) || index[&page.path].text.contains(&needle) {
            matches.push(page.path);
        }
    }
    Ok(matches)
}

#[tauri::command(async)]
fn reveal(state: State<AppState>, path: String) -> Res<()> {
    let target = library::resolve(&state.root, &path)?;
    std::process::Command::new("open").arg("-R").arg(target).spawn().map(|_| ()).map_err(library::text)
}

#[tauri::command(async)]
fn export_file(request: tauri::ipc::Request) -> Res<()> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("Nothing to export".into()) };
    let encoded = request.headers().get("x-path").ok_or("No place to export to")?;
    let path = String::from_utf8(
        encoded
            .to_str()
            .map_err(library::text)?
            .split(',')
            .map(|byte| byte.parse::<u8>().map_err(library::text))
            .collect::<Res<Vec<u8>>>()?,
    )
    .map_err(library::text)?;
    std::fs::write(path, bytes).map_err(library::text)
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

fn menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str, label: &str, keys: &str| MenuItem::with_id(app, id, label, true, Some(keys));
    let separator = || PredefinedMenuItem::separator(app);
    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                "ink",
                true,
                &[
                    &PredefinedMenuItem::about(app, None, Some(AboutMetadata::default()))?,
                    &separator()?,
                    &PredefinedMenuItem::hide(app, None)?,
                    &PredefinedMenuItem::hide_others(app, None)?,
                    &separator()?,
                    &item("quit", "Quit ink", "CmdOrCtrl+Q")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "File",
                true,
                &[
                    &item("new-page", "New Page", "CmdOrCtrl+N")?,
                    &item("new-notebook", "New Notebook", "CmdOrCtrl+Shift+N")?,
                    &separator()?,
                    &item("save", "Save Now", "CmdOrCtrl+S")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &PredefinedMenuItem::undo(app, None)?,
                    &PredefinedMenuItem::redo(app, None)?,
                    &separator()?,
                    &PredefinedMenuItem::cut(app, None)?,
                    &PredefinedMenuItem::copy(app, None)?,
                    &PredefinedMenuItem::paste(app, None)?,
                    &PredefinedMenuItem::select_all(app, None)?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Go",
                true,
                &[
                    &item("notebooks", "Notebooks", "CmdOrCtrl+Shift+O")?,
                    &item("search", "Search Every Page", "CmdOrCtrl+P")?,
                    &separator()?,
                    &item("previous-page", "Previous Page", "CmdOrCtrl+Alt+Left")?,
                    &item("next-page", "Next Page", "CmdOrCtrl+Alt+Right")?,
                ],
            )?,
            &Submenu::with_items(
                app,
                "Window",
                true,
                &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::fullscreen(app, None)?],
            )?,
        ],
    )
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let root = library_root(app.handle())?;
            app.manage(AppState {
                root,
                writes: Mutex::new(()),
                watcher: Mutex::new(None),
                search_index: Mutex::new(HashMap::new()),
            });
            app.set_menu(menu(app.handle())?)?;
            #[cfg(debug_assertions)]
            automation::run_dropped_scripts(app.handle().clone());
            Ok(())
        })
        .on_menu_event(|app, event| {
            let _ = app.emit("menu", event.id().as_ref());
        })
        .invoke_handler(tauri::generate_handler![
            open_library,
            list_library,
            read_page,
            save_page,
            create_page,
            create_notebook,
            rename_page,
            move_page,
            rename_notebook,
            trash,
            search_pages,
            reveal,
            export_file,
            quit,
            #[cfg(debug_assertions)]
            automation::automation_report,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ink");
}
