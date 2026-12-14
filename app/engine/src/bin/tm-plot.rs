//! `tm-plot render spec.json out.png --size WxH [--scale N]`: a plot spec to a PNG, no window.

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    use tm_plot_engine::native::{Options, render_png};
    let args: Vec<String> = std::env::args().skip(1).collect();
    let usage = "usage: tm-plot render <spec.json> <out.png> [--size WxH] [--scale N]";
    if args.first().map(String::as_str) != Some("render") || args.len() < 3 {
        eprintln!("{usage}");
        std::process::exit(2);
    }
    let mut o = Options::default();
    let mut k = 3;
    while k < args.len() {
        let value = args.get(k + 1).map(String::as_str).unwrap_or("");
        match args[k].as_str() {
            "--size" => match value.split_once(['x', 'X']).map(|(w, h)| (w.parse(), h.parse())) {
                Some((Ok(w), Ok(h))) => (o.width, o.height) = (w, h),
                _ => fail(&format!("--size wants WxH, got '{value}'\n{usage}")),
            },
            "--scale" => match value.parse() {
                Ok(s) => o.scale = s,
                Err(_) => fail(&format!("--scale wants a number, got '{value}'")),
            },
            other => fail(&format!("unknown option '{other}'\n{usage}")),
        }
        k += 2;
    }
    let json = std::fs::read_to_string(&args[1]).unwrap_or_else(|e| fail(&format!("{}: {e}", args[1])));
    let started = std::time::Instant::now();
    let png = render_png(&json, o).unwrap_or_else(|e| fail(&e));
    std::fs::write(&args[2], &png).unwrap_or_else(|e| fail(&format!("{}: {e}", args[2])));
    println!(
        "{} ({}x{} css px at {}x, {} bytes, {:.0} ms)",
        args[2],
        o.width,
        o.height,
        o.scale,
        png.len(),
        started.elapsed().as_secs_f64() * 1000.0
    );
}

#[cfg(not(target_arch = "wasm32"))]
fn fail(msg: &str) -> ! {
    eprintln!("tm-plot: {msg}");
    std::process::exit(1);
}

#[cfg(target_arch = "wasm32")]
fn main() {}
