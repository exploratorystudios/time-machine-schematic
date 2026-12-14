mod backend;

use backend::Backend;
use serde::Serialize;
use tauri::{Manager, RunEvent};

#[derive(Serialize)]
struct AppInfo {
    name: String,
    version: String,
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
fn app_info(app: tauri::AppHandle) -> AppInfo {
    let pkg = app.package_info();
    AppInfo {
        name: pkg.name.clone(),
        version: pkg.version.to_string(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

/// Replaces the Dock (macOS) or taskbar/window (Windows, Linux) icon with a PNG the UI drew in
/// the current color theme. Only lasts while the app runs; the bundled icon is the default.
#[tauri::command]
fn set_app_icon(app: tauri::AppHandle, png: Vec<u8>) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        app.run_on_main_thread(move || {
            use objc2::{AllocAnyThread, MainThreadMarker};
            use objc2_app_kit::{NSApplication, NSImage};
            use objc2_foundation::NSData;
            let Some(mtm) = MainThreadMarker::new() else { return };
            let data = NSData::with_bytes(&png);
            if let Some(image) = NSImage::initWithData(NSImage::alloc(), &data) {
                #[allow(unused_unsafe)]
                unsafe {
                    NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&image));
                }
            }
        })
        .map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "macos"))]
    {
        let window = app.get_webview_window("main").ok_or("no main window")?;
        let image = tauri::image::Image::from_bytes(&png).map_err(|e| e.to_string())?;
        window.set_icon(image).map_err(|e| e.to_string())
    }
}

/// Saves an exported plot or PDF into Downloads (the webview has no download handler) and
/// reveals it. Name collisions get " (n)" like a browser download.
/// Renders a plot (PlotJSON plus the app's resolved colors and view) to PNG on the native GPU,
/// with no webview involved. Used by figure export and the agent.
#[tauri::command]
async fn plot_render(spec: String, width: u32, height: u32, scale: f64) -> Result<tauri::ipc::Response, String> {
    let o = tm_plot_engine::native::Options { width, height, scale };
    let png = tauri::async_runtime::spawn_blocking(move || tm_plot_engine::native::render_png(&spec, o))
        .await
        .map_err(|e| e.to_string())??;
    Ok(tauri::ipc::Response::new(png))
}

#[tauri::command]
fn save_download(app: tauri::AppHandle, name: String, bytes: Vec<u8>) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    let file = std::path::Path::new(&name)
        .file_name()
        .ok_or("bad file name")?
        .to_string_lossy()
        .into_owned();
    let (stem, ext) = match file.rsplit_once('.') {
        Some((s, e)) => (s.to_string(), format!(".{e}")),
        None => (file.clone(), String::new()),
    };
    let mut path = dir.join(&file);
    let mut n = 1;
    while path.exists() {
        path = dir.join(format!("{stem} ({n}){ext}"));
        n += 1;
    }
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    let _ = app.opener().reveal_item_in_dir(&path);
    Ok(path.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        // Must be the first plugin: a second launch focuses the existing window and exits.
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }))
            .plugin(tauri_plugin_window_state::Builder::default().build());
    }

    builder
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .manage(Backend::default())
        .invoke_handler(tauri::generate_handler![
            app_info,
            set_app_icon,
            save_download,
            plot_render,
            backend::backend_status,
            backend::backend_restart,
            backend::backend_logs,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(backend::start(handle));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                let backend = app.state::<Backend>().inner().clone();
                tauri::async_runtime::block_on(backend.stop());
            }
        });
}
