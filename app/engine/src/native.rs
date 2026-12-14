//! Headless rendering: a plot spec in, RGBA or PNG out, on Metal, DX12 or Vulkan with no window.
//! The `tm-plot` CLI and the app's `plot_render` command both end up here.

use std::cell::RefCell;
use std::rc::Rc;

use crate::core::Core;
use crate::gpu::{Gpu, Readback};
use crate::labels::Prim;
use crate::raster::Canvas;
use crate::scene;
use crate::spec::{PlotJson, Scene};

thread_local! {
    // Never dropped: tearing a device down from a thread-local destructor aborts at exit.
    static GPU: RefCell<Option<std::mem::ManuallyDrop<Rc<Gpu>>>> = const { RefCell::new(None) };
}

/// The device for this thread, created on first use.
pub fn gpu() -> Result<Rc<Gpu>, String> {
    GPU.with(|slot| {
        if let Some(g) = slot.borrow().as_ref() {
            return Ok(Rc::clone(g));
        }
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            ..Default::default()
        }))
        .map_err(|e| format!("no GPU adapter: {e}"))?;
        let backend = format!("{:?}", adapter.get_info().backend);
        let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor {
            label: Some("tm-plot"),
            required_limits: adapter.limits(),
            ..Default::default()
        }))
        .map_err(|e| format!("no GPU device: {e}"))?;
        let g = Rc::new(Gpu::new(device, queue, backend));
        *slot.borrow_mut() = Some(std::mem::ManuallyDrop::new(g.clone()));
        Ok(g)
    })
}

/// Blocks until a readback's pixels are available.
pub fn read(gpu: &Gpu, rb: &Readback) -> Result<Vec<u8>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    rb.buffer.slice(..).map_async(wgpu::MapMode::Read, move |r| {
        let _ = tx.send(r);
    });
    gpu.device
        .poll(wgpu::PollType::wait_indefinitely())
        .map_err(|e| format!("gpu poll: {e}"))?;
    rx.recv()
        .map_err(|e| e.to_string())?
        .map_err(|e| format!("gpu readback: {e}"))?;
    Ok(rb.unpack())
}

#[derive(Clone, Copy, Debug)]
pub struct Options {
    /// Figure size in CSS pixels.
    pub width: u32,
    pub height: u32,
    /// Device pixels per CSS pixel.
    pub scale: f64,
}
impl Default for Options {
    fn default() -> Self {
        Options {
            width: 900,
            height: 560,
            scale: 2.0,
        }
    }
}

pub struct Image {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// Loads a scene into a fresh core on this thread's device.
pub fn load(s: Scene) -> Result<Core, String> {
    let mut core = Core::new(gpu()?);
    let (wire, contours, look, show_box, smooth) = (s.wireframe, s.contours, s.look, s.show_box, s.smooth);
    core.set_meta(s.meta);
    for (i, d) in s.data.into_iter().enumerate() {
        core.set_xyz(i, d.x, d.y, d.z);
        core.set_f32(i, 0, d.f0);
        core.set_f32(i, 1, d.f1);
        core.set_f32(i, 2, d.c);
        core.set_indices(i, d.idx);
    }
    for (i, g) in s.grids.into_iter().enumerate() {
        if let Some(g) = g {
            core.set_grid(i, g);
        }
    }
    if let Some(w) = s.window {
        core.set_window(w, true);
    }
    (core.wire, core.contours, core.look, core.show_box, core.smooth_grids) = (wire, contours, look, show_box, smooth);
    Ok(core)
}

/// The whole figure: the scene through the GPU, then labels and furniture on top.
pub fn render(s: Scene, o: Options) -> Result<Image, String> {
    let nav = s.nav;
    let mut core = load(s)?;
    let scale = o.scale.clamp(0.25, 8.0);
    let (pw, ph) = (
        (o.width as f64 * scale).round() as u32,
        (o.height as f64 * scale).round() as u32,
    );
    if pw == 0 || ph == 0 || pw > core.gpu.max_texture || ph > core.gpu.max_texture {
        return Err(format!(
            "size {pw}x{ph} px is outside what this GPU renders (max {})",
            core.gpu.max_texture
        ));
    }
    let bg = scene::rgb(&core.meta.theme.bg);
    core.clear = [bg[0] as f64, bg[1] as f64, bg[2] as f64, 1.0];
    let d3 = core.meta.dims == 3;
    // A 3D figure keeps a band above the scene for its title.
    let top = if d3 && core.meta.show_title { 30.0 } else { 0.0 };
    core.resize(o.width as f64, (o.height as f64 - top).max(1.0), scale);
    if let Some(n) = nav {
        core.set_nav(n);
    }
    let rb = core.snapshot();
    let pixels = read(&core.gpu, &rb)?;
    let mut canvas = Canvas::new(pw, ph, scale, bg);
    canvas.blit(&pixels, rb.w, rb.h, 0, (top * scale).round() as u32);
    let mut prims = core.overlay();
    if top > 0.0 {
        for p in &mut prims {
            if let Prim::Text { y, .. } = p {
                *y += top;
            }
        }
        prims.push(Prim::Text {
            x: 16.0,
            y: 10.0,
            s: core.meta.title.clone(),
            sup: None,
            size: 13.0,
            color: core.meta.theme.ink.clone(),
            anchor: None,
            baseline: Some("top"),
            rot: None,
            weight: Some(600),
        });
    }
    canvas.draw(&prims);
    Ok(Image {
        width: pw,
        height: ph,
        rgba: canvas.px,
    })
}

pub fn encode_png(img: &Image) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    let mut enc = png::Encoder::new(&mut out, img.width, img.height);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut w = enc.write_header().map_err(|e| e.to_string())?;
    w.write_image_data(&img.rgba).map_err(|e| e.to_string())?;
    w.finish().map_err(|e| e.to_string())?;
    Ok(out)
}

/// PlotJSON text to PNG bytes.
pub fn render_png(json: &str, o: Options) -> Result<Vec<u8>, String> {
    encode_png(&render(PlotJson::parse(json)?.into_scene(), o)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::spec::PlotJson;

    /// Mean x of the pixels close to `rgb`, or None when there are none.
    fn mean_x(img: &Image, rgb: [u8; 3]) -> Option<f64> {
        let (mut sum, mut n) = (0.0, 0.0);
        for (k, p) in img.rgba.as_chunks::<4>().0.iter().enumerate() {
            let d: i32 = (0..3).map(|c| (p[c] as i32 - rgb[c] as i32).abs()).sum();
            if d < 40 {
                sum += (k as u32 % img.width) as f64;
                n += 1.0;
            }
        }
        (n > 0.0).then(|| sum / n)
    }

    #[test]
    fn per_point_colors_follow_c_and_a_reversed_axis_runs_high_to_low() {
        if gpu().is_err() {
            eprintln!("no GPU adapter: skipped");
            return;
        }
        let spec = r#"{"dims": 2, "title": "t",
          "axes": {"x": {"label": "x", "range": [-0.5, 1.5], "reverse": true}, "y": {"label": "y", "range": [-1, 1]}},
          "series": [{"kind": "points", "label": "p", "x": [0, 1], "y": [0, 0], "c": [0, 1],
                      "colormap": "viridis", "size": 9}],
          "render": {"legend": false}}"#;
        let scene = PlotJson::parse(spec).unwrap().into_scene();
        let o = Options {
            width: 320,
            height: 200,
            scale: 1.0,
        };
        let img = render(scene, o).unwrap();
        // c = 0 is viridis' purple, c = 1 its yellow; x = 1 sits left of x = 0 on a reversed axis.
        let purple = mean_x(&img, [0x44, 0x01, 0x54]).expect("c = 0 point drawn in the colormap");
        let yellow = mean_x(&img, [0xfd, 0xe7, 0x25]).expect("c = 1 point drawn in the colormap");
        assert!(yellow < purple, "yellow at {yellow}, purple at {purple}");
    }
}
