#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{Emitter, Manager};

const SUPPORTED: &[&str] = &[
    "jpg", "jpeg", "jfif", "pjpeg", "pjp", "png", "gif", "webp", "bmp", "dib", "svg", "svgz",
    "ico", "cur", "avif", "tif", "tiff", "heic", "heif", "heics", "heifs", "pdf",
];

fn supported(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| SUPPORTED.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn files_from_args(args: &[String]) -> Vec<String> {
    args.iter()
        .skip(1)
        .map(PathBuf::from)
        .filter(|p| p.is_file() && supported(p))
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[tauri::command]
fn initial_files() -> Vec<String> {
    files_from_args(&std::env::args().collect::<Vec<_>>())
}

#[derive(Serialize)]
struct FileMetadata {
    size: u64,
}

#[tauri::command]
fn file_metadata(path: String) -> Result<FileMetadata, String> {
    let meta = std::fs::metadata(&path).map_err(|e| e.to_string())?;
    Ok(FileMetadata { size: meta.len() })
}

#[tauri::command]
fn list_supported_files(dir: String) -> Result<Vec<String>, String> {
    fn walk(dir: &Path, out: &mut Vec<PathBuf>, depth: usize) {
        if depth > 8 || out.len() >= 5000 {
            return;
        }
        let Ok(entries) = std::fs::read_dir(dir) else { return };
        let mut paths: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
        paths.sort();
        for path in paths {
            if path.is_dir() {
                walk(&path, out, depth + 1);
            } else if supported(&path) {
                out.push(path);
            }
        }
    }
    let root = PathBuf::from(&dir);
    if !root.is_dir() {
        return Err(format!("Pasta não encontrada: {dir}"));
    }
    let mut out = Vec::new();
    walk(&root, &mut out, 0);
    Ok(out
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect())
}

/// Lista (sem recursão) as imagens/PDF da mesma pasta de um arquivo,
/// ordenadas pelo nome — é a lista de navegação pelas setas/roda.
#[tauri::command]
fn list_folder_files(dir: String) -> Result<Vec<String>, String> {
    let root = PathBuf::from(&dir);
    if !root.is_dir() {
        return Err(format!("Pasta não encontrada: {dir}"));
    }
    let mut out: Vec<PathBuf> = std::fs::read_dir(&root)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file() && supported(p))
        .collect();
    out.sort_by(|a, b| {
        a.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_lowercase()
            .cmp(&b.file_name().unwrap_or_default().to_string_lossy().to_lowercase())
    });
    out.truncate(5000);
    Ok(out
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            let files = files_from_args(&argv);
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
                if !files.is_empty() {
                    let _ = window.emit("astraview-open-files", files);
                }
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            initial_files,
            file_metadata,
            list_supported_files,
            list_folder_files
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar AstraView");
}
