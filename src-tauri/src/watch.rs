use notify_debouncer_mini::{
    new_debouncer,
    notify::{RecommendedWatcher, RecursiveMode},
    DebounceEventResult, Debouncer,
};
use std::path::Path;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub type Handle = Debouncer<RecommendedWatcher>;

const SETTLE: Duration = Duration::from_millis(200);

pub fn watch(app: AppHandle, root: &Path) -> Result<Handle, String> {
    let mut debouncer = new_debouncer(SETTLE, move |result: DebounceEventResult| {
        let Ok(events) = result else { return };
        let visible = events
            .iter()
            .any(|e| e.path.file_name().is_some_and(|name| !name.to_string_lossy().starts_with('.')));
        if visible {
            let _ = app.emit("library-change", ());
        }
    })
    .map_err(|e| e.to_string())?;
    debouncer.watcher().watch(root, RecursiveMode::Recursive).map_err(|e| e.to_string())?;
    Ok(debouncer)
}
