#[cfg(debug_assertions)]
mod automation;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();

    #[cfg(debug_assertions)]
    let builder = builder
        .setup(|app| {
            automation::run_dropped_scripts(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![automation::automation_report]);

    builder.run(tauri::generate_context!()).expect("error while running ink");
}
