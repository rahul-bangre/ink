use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::{AppHandle, Manager};

const DIR_VAR: &str = "INK_AUTOMATION";

#[tauri::command]
pub fn automation_report(text: String) {
    let Ok(dir) = std::env::var(DIR_VAR) else { return };
    if let Ok(mut log) = fs::OpenOptions::new().create(true).append(true).open(Path::new(&dir).join("out.log")) {
        let _ = writeln!(log, "{text}");
    }
}

pub fn run_dropped_scripts(app: AppHandle) {
    let Ok(dir) = std::env::var(DIR_VAR) else { return };
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(80));
        let Ok(entries) = fs::read_dir(&dir) else { continue };
        let mut scripts: Vec<PathBuf> =
            entries.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|e| e == "js")).collect();
        scripts.sort();
        for path in scripts {
            let js = fs::read_to_string(&path).unwrap_or_default();
            let _ = fs::remove_file(&path);
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.eval(&js);
            }
        }
    });
}
