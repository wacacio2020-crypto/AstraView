use std::path::Path;

fn decode_base64(input: &str) -> Vec<u8> {
    let mut table = [255u8; 256];
    for (i, c) in b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
        .iter()
        .enumerate()
    {
        table[*c as usize] = i as u8;
    }
    let bytes: Vec<u8> = input.bytes().filter(|b| !b.is_ascii_whitespace()).collect();
    let mut out = Vec::with_capacity(bytes.len() * 3 / 4);
    for chunk in bytes.chunks(4) {
        if chunk.len() < 2 {
            break;
        }
        let v = |b: u8| if b == b'=' { 0 } else { table[b as usize] as u32 };
        let n = (v(chunk[0]) << 18)
            | (v(chunk[1]) << 12)
            | (if chunk.len() > 2 { v(chunk[2]) } else { 0 } << 6)
            | if chunk.len() > 3 { v(chunk[3]) } else { 0 };
        out.push((n >> 16) as u8);
        if chunk.len() > 2 && chunk[2] != b'=' {
            out.push((n >> 8) as u8);
        }
        if chunk.len() > 3 && chunk[3] != b'=' {
            out.push(n as u8);
        }
    }
    out
}

fn main() {
    // Ícone "Astra moderno 1": as fontes .b64 (texto) geram os PNG/ICO
    // binários durante a compilação, inclusive no GitHub Actions.
    let icons = Path::new("icons");
    for name in ["icon.png", "128x128.png", "32x32.png", "icon.ico"] {
        let source = icons.join(format!("{name}.b64"));
        println!("cargo:rerun-if-changed={}", source.display());
        if let Ok(encoded) = std::fs::read_to_string(&source) {
            let decoded = decode_base64(&encoded);
            if !decoded.is_empty() {
                let _ = std::fs::write(icons.join(name), decoded);
            }
        }
    }
    tauri_build::build()
}
