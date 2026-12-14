//! The engine in the webview: wasm-bindgen wrapper around `Core`, drawing into a canvas through
//! WebGPU, or WebGL2 where the webview has no WebGPU. One WebGPU device serves every plot on the
//! page; WebGL2 contexts belong to their canvas, so that path makes one per plot.

use std::cell::{Cell, RefCell};
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use wasm_bindgen_futures::{JsFuture, future_to_promise};
use web_sys::HtmlCanvasElement;

use crate::camera::{Nav, View, Window2D};
use crate::core::{Core, decode_pick};
use crate::gpu::{Gpu, Readback};
use crate::labels;
use crate::scene;

struct Shared {
    instance: wgpu::Instance,
    adapter: wgpu::Adapter,
    gpu: Rc<Gpu>,
}

thread_local! {
    static WEBGPU: RefCell<Option<Rc<Shared>>> = const { RefCell::new(None) };
}

fn err(e: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&e.to_string())
}

async fn device(adapter: &wgpu::Adapter, limits: wgpu::Limits) -> Result<(wgpu::Device, wgpu::Queue), JsValue> {
    adapter
        .request_device(&wgpu::DeviceDescriptor {
            label: Some("tm-plot"),
            required_limits: limits,
            ..Default::default()
        })
        .await
        .map_err(err)
}

async fn webgpu() -> Result<Rc<Shared>, JsValue> {
    if let Some(s) = WEBGPU.with(|s| s.borrow().clone()) {
        return Ok(s);
    }
    let mut desc = wgpu::InstanceDescriptor::new_without_display_handle();
    desc.backends = wgpu::Backends::BROWSER_WEBGPU;
    let instance = wgpu::Instance::new(desc);
    let adapter = instance
        .request_adapter(&wgpu::RequestAdapterOptions {
            power_preference: wgpu::PowerPreference::HighPerformance,
            ..Default::default()
        })
        .await
        .map_err(err)?;
    let (dev, queue) = device(&adapter, wgpu::Limits::default().using_resolution(adapter.limits())).await?;
    let shared = Rc::new(Shared {
        instance,
        adapter,
        gpu: Rc::new(Gpu::new(dev, queue, "WebGPU".into())),
    });
    WEBGPU.with(|s| *s.borrow_mut() = Some(shared.clone()));
    Ok(shared)
}

struct Web {
    core: Core,
    canvas: HtmlCanvasElement,
    surface: wgpu::Surface<'static>,
    config: wgpu::SurfaceConfiguration,
    configured: bool,
    transparent: bool,
    // Keep the WebGL2 instance alive as long as its surface.
    _instance: Option<wgpu::Instance>,
}

impl Web {
    fn clear(&mut self) {
        let bg = scene::rgb(&self.core.meta.theme.bg);
        self.core.clear = if self.transparent {
            [0.0; 4]
        } else {
            [bg[0] as f64, bg[1] as f64, bg[2] as f64, 1.0]
        };
    }
}

#[wasm_bindgen]
pub struct Engine {
    inner: Rc<RefCell<Web>>,
}

/// Waits for a buffer map. WebGPU resolves it from the browser; WebGL2 needs the device polled.
async fn mapped(gpu: &Gpu, rb: &Readback) -> Result<(), JsValue> {
    let done: Rc<Cell<Option<bool>>> = Rc::new(Cell::new(None));
    let flag = done.clone();
    rb.buffer
        .slice(..)
        .map_async(wgpu::MapMode::Read, move |r| flag.set(Some(r.is_ok())));
    for _ in 0..2000 {
        let _ = gpu.device.poll(wgpu::PollType::Poll);
        match done.get() {
            Some(true) => return Ok(()),
            Some(false) => return Err(JsValue::from_str("gpu readback failed")),
            None => {}
        }
        let tick = js_sys::Promise::new(&mut |resolve, _| {
            if let Some(w) = web_sys::window() {
                let _ = w.set_timeout_with_callback_and_timeout_and_arguments_0(&resolve, 1);
            }
        });
        JsFuture::from(tick).await?;
    }
    Err(JsValue::from_str("gpu readback timed out"))
}

#[wasm_bindgen]
impl Engine {
    /// Attaches an engine to a canvas. Resolves once the device is ready.
    pub async fn create(canvas: HtmlCanvasElement, force_webgl: bool) -> Result<Engine, JsValue> {
        console_error_panic_hook::set_once();
        let want_webgpu = !force_webgl && wgpu::util::is_browser_webgpu_supported().await;
        let shared = if want_webgpu { webgpu().await.ok() } else { None };
        let (gpu, surface, caps, instance) = match shared {
            Some(s) => {
                let surface = s
                    .instance
                    .create_surface(wgpu::SurfaceTarget::Canvas(canvas.clone()))
                    .map_err(err)?;
                let caps = surface.get_capabilities(&s.adapter);
                (s.gpu.clone(), surface, caps, None)
            }
            None => {
                let mut desc = wgpu::InstanceDescriptor::new_without_display_handle();
                desc.backends = wgpu::Backends::GL;
                let instance = wgpu::Instance::new(desc);
                let surface = instance
                    .create_surface(wgpu::SurfaceTarget::Canvas(canvas.clone()))
                    .map_err(err)?;
                let adapter = instance
                    .request_adapter(&wgpu::RequestAdapterOptions {
                        compatible_surface: Some(&surface),
                        ..Default::default()
                    })
                    .await
                    .map_err(err)?;
                let limits = wgpu::Limits::downlevel_webgl2_defaults().using_resolution(adapter.limits());
                let (dev, queue) = device(&adapter, limits).await?;
                let caps = surface.get_capabilities(&adapter);
                (
                    Rc::new(Gpu::new(dev, queue, "WebGL2".into())),
                    surface,
                    caps,
                    Some(instance),
                )
            }
        };
        // Shaders write sRGB-encoded color, so the target must not encode again.
        let format = caps
            .formats
            .iter()
            .copied()
            .find(|f| !f.has_srgb_suffix())
            .or(caps.formats.first().copied());
        let format = format.ok_or_else(|| JsValue::from_str("canvas has no drawable format"))?;
        let transparent = caps.alpha_modes.contains(&wgpu::CompositeAlphaMode::PreMultiplied);
        let config = wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format,
            color_space: Default::default(),
            width: canvas.width().max(1),
            height: canvas.height().max(1),
            present_mode: wgpu::PresentMode::Fifo,
            desired_maximum_frame_latency: 2,
            alpha_mode: if transparent {
                wgpu::CompositeAlphaMode::PreMultiplied
            } else {
                caps.alpha_modes[0]
            },
            view_formats: vec![],
        };
        let web = Web {
            core: Core::new(gpu),
            canvas,
            surface,
            config,
            configured: false,
            transparent,
            _instance: instance,
        };
        Ok(Engine {
            inner: Rc::new(RefCell::new(web)),
        })
    }

    /// "WebGPU" or "WebGL2".
    pub fn backend(&self) -> String {
        self.inner.borrow().core.gpu.backend.clone()
    }

    /// Resolved plot metadata as JSON (see `scene::Meta`). Data follows through the setters.
    pub fn set_meta(&self, json: &str) -> Result<(), JsValue> {
        let mut w = self.inner.borrow_mut();
        w.core.set_meta_json(json).map_err(err)?;
        w.clear();
        Ok(())
    }
    pub fn set_xyz(&self, series: u32, x: Vec<f64>, y: Vec<f64>, z: Vec<f64>) {
        self.inner.borrow_mut().core.set_xyz(series as usize, x, y, z);
    }
    pub fn set_f32(&self, series: u32, slot: u8, values: Vec<f32>) {
        self.inner.borrow_mut().core.set_f32(series as usize, slot, values);
    }
    pub fn set_indices(&self, series: u32, values: Vec<u32>) {
        self.inner.borrow_mut().core.set_indices(series as usize, values);
    }
    /// Surface heights or heatmap values: one copy into wasm memory, then one texture upload.
    pub fn set_grid(&self, series: u32, values: Vec<f32>) {
        self.inner.borrow_mut().core.set_grid(series as usize, values);
    }
    /// [lo, hi] of a grid series as drawn, or an empty array.
    pub fn grid_range(&self, series: u32) -> Vec<f32> {
        self.inner
            .borrow()
            .core
            .grid_range(series as usize)
            .map(|(a, b)| vec![a, b])
            .unwrap_or_default()
    }

    /// Viewport size in CSS pixels and the device pixel ratio.
    pub fn resize(&self, width: f64, height: f64, dpr: f64) {
        let mut w = self.inner.borrow_mut();
        w.core.resize(width, height, dpr);
        let (pw, ph) = w.core.size_px();
        if (pw, ph) != (w.config.width, w.config.height) || !w.configured {
            w.canvas.set_width(pw);
            w.canvas.set_height(ph);
            (w.config.width, w.config.height) = (pw, ph);
            w.configured = false;
        }
    }

    /// Draws one frame to the canvas.
    pub fn render(&self) -> Result<(), JsValue> {
        let mut guard = self.inner.borrow_mut();
        let w = &mut *guard;
        if !w.configured {
            w.surface.configure(&w.core.gpu.device, &w.config);
            w.configured = true;
        }
        let frame = match w.surface.get_current_texture() {
            wgpu::CurrentSurfaceTexture::Success(t) | wgpu::CurrentSurfaceTexture::Suboptimal(t) => t,
            _ => {
                // Lost or outdated: configure again and draw on the next frame.
                w.configured = false;
                return Ok(());
            }
        };
        let view = frame.texture.create_view(&Default::default());
        w.core.render(&view, w.config.format);
        w.core.gpu.queue.present(frame);
        Ok(())
    }

    /// Labels and figure furniture for the current view: a JSON display list in CSS pixels.
    pub fn overlay(&self) -> String {
        labels::to_json(&self.inner.borrow_mut().core.overlay())
    }

    // 3D view -------------------------------------------------------------------------------

    /// target xyz, yaw, pitch, dist, ortho, autoOrtho, view index.
    pub fn nav(&self) -> Vec<f64> {
        self.inner.borrow().core.nav.to_array().to_vec()
    }
    pub fn set_nav(&self, nav: &[f64]) {
        if let Some(n) = Nav::from_array(nav) {
            self.inner.borrow_mut().core.set_nav(n);
        }
    }
    pub fn orbit(&self, dx: f64, dy: f64) {
        self.inner.borrow_mut().core.orbit(dx, dy);
    }
    pub fn pan(&self, dx: f64, dy: f64) {
        self.inner.borrow_mut().core.pan(dx, dy);
    }
    pub fn zoom(&self, factor: f64, ndc_x: f64, ndc_y: f64) {
        self.inner.borrow_mut().core.zoom(factor, ndc_x, ndc_y);
    }
    pub fn snap(&self, view: &str, now: f64) {
        self.inner.borrow_mut().core.snap(View::parse(view), now);
    }
    pub fn toggle_ortho(&self) {
        self.inner.borrow_mut().core.toggle_ortho();
    }
    pub fn frame_all(&self, now: f64) {
        self.inner.borrow_mut().core.frame_all(now);
    }
    pub fn frame_series(&self, series: u32, now: f64) {
        self.inner.borrow_mut().core.frame_series(series as usize, now);
    }
    /// Numpad navigation; true when the key was handled.
    pub fn key(&self, code: &str, ctrl: bool, now: f64) -> bool {
        self.inner.borrow_mut().core.key(code, ctrl, now)
    }

    // 2D view -------------------------------------------------------------------------------

    /// x0, x1, y0, y1 in working space (log10 on log axes).
    pub fn window(&self) -> Vec<f64> {
        let w = self.inner.borrow().core.win;
        vec![w.x[0], w.x[1], w.y[0], w.y[1]]
    }
    pub fn set_window(&self, x0: f64, x1: f64, y0: f64, y1: f64, user: bool) {
        if [x0, x1, y0, y1].iter().all(|v| v.is_finite()) && x0 != x1 && y0 != y1 {
            self.inner.borrow_mut().core.set_window(
                Window2D {
                    x: [x0, x1],
                    y: [y0, y1],
                },
                user,
            );
        }
    }
    /// True once the user has panned or zoomed, so new data no longer re-frames the view.
    pub fn window_is_user(&self) -> bool {
        self.inner.borrow().core.window_is_user()
    }
    /// The data area: x, y, width, height in CSS pixels.
    pub fn rect(&self) -> Vec<f64> {
        let r = self.inner.borrow_mut().core.rect();
        vec![r.x, r.y, r.w, r.h]
    }
    pub fn pan2d(&self, dx: f64, dy: f64) {
        self.inner.borrow_mut().core.pan2d(dx, dy);
    }
    pub fn zoom2d(&self, x: f64, y: f64, factor: f64, zoom_x: bool, zoom_y: bool) {
        self.inner.borrow_mut().core.zoom2d(x, y, factor, zoom_x, zoom_y);
    }

    /// Advances view transitions; true while one is running.
    pub fn tick(&self, now: f64) -> bool {
        self.inner.borrow_mut().core.tick(now)
    }
    pub fn set_coarse(&self, on: bool) {
        self.inner.borrow_mut().core.set_coarse(on);
    }
    pub fn set_wireframe(&self, on: bool) {
        self.inner.borrow_mut().core.wire = on;
    }
    pub fn set_contours(&self, levels: u32) {
        self.inner.borrow_mut().core.contours = levels;
    }
    /// Shows or hides the 3D box (edges, grid walls, ticks, axis titles).
    pub fn set_box(&self, on: bool) {
        self.inner.borrow_mut().core.show_box = on;
    }
    /// Interpolate every heatmap between its samples (big ones always are).
    pub fn set_smooth(&self, on: bool) {
        self.inner.borrow_mut().core.smooth_grids = on;
    }
    /// Antialiasing, series line width multiplier and line glow (0..1).
    pub fn set_quality(&self, aa: bool, line_width: f64, line_glow: f64) {
        self.inner.borrow_mut().core.quality = crate::core::Quality {
            aa,
            line_width: line_width.clamp(0.25, 4.0) as f32,
            line_glow: line_glow.clamp(0.0, 1.0) as f32,
        };
    }
    /// The look as [intensity, softness, ambient, azimuth, elevation, shine, metal, glow, glass].
    /// Only uniforms change; no geometry is re-sent.
    pub fn set_look(&self, v: &[f64]) {
        let g = |i: usize, d: f64| v.get(i).copied().filter(|x| x.is_finite()).unwrap_or(d);
        let d = crate::scene::Look::default();
        let look = crate::scene::Look {
            light: crate::scene::Light {
                intensity: g(0, d.light.intensity),
                softness: g(1, d.light.softness),
                ambient: g(2, d.light.ambient),
                azimuth: g(3, d.light.azimuth),
                elevation: g(4, d.light.elevation),
            },
            material: crate::scene::Material {
                shine: g(5, d.material.shine),
                metal: g(6, d.material.metal),
                glow: g(7, d.material.glow),
                glass: g(8, d.material.glass),
            },
        };
        self.inner.borrow_mut().core.look = look;
    }

    /// What is under a CSS-pixel position: resolves to Int32Array [series, element] or null.
    pub fn pick(&self, x: f64, y: f64) -> js_sys::Promise {
        let rb = self.inner.borrow_mut().core.pick(x, y);
        let gpu = self.inner.borrow().core.gpu.clone();
        future_to_promise(async move {
            let Some(rb) = rb else { return Ok(JsValue::NULL) };
            mapped(&gpu, &rb).await?;
            let px = rb.unpack();
            Ok(match decode_pick(&px, rb.w, rb.h) {
                Some((s, e)) => js_sys::Int32Array::from(&[s as i32, e as i32][..]).into(),
                None => JsValue::NULL,
            })
        })
    }

    /// Renders the current view off screen at the current size: resolves to top-down RGBA bytes
    /// (premultiplied where the background is transparent). `opaque` paints the theme background.
    pub fn snapshot(&self, opaque: bool) -> js_sys::Promise {
        let (rb, gpu) = {
            let mut w = self.inner.borrow_mut();
            let keep = w.core.clear;
            if opaque {
                let bg = scene::rgb(&w.core.meta.theme.bg);
                w.core.clear = [bg[0] as f64, bg[1] as f64, bg[2] as f64, 1.0];
            } else {
                w.core.clear = [0.0; 4];
            }
            let rb = w.core.snapshot();
            w.core.clear = keep;
            (rb, w.core.gpu.clone())
        };
        future_to_promise(async move {
            mapped(&gpu, &rb).await?;
            Ok(js_sys::Uint8Array::from(&rb.unpack()[..]).into())
        })
    }

    /// Width and height of a snapshot in device pixels.
    pub fn size_px(&self) -> Vec<u32> {
        let (w, h) = self.inner.borrow().core.size_px();
        vec![w, h]
    }

    /// Frees the big render targets while the viewport is off screen.
    pub fn suspend(&self) {
        self.inner.borrow_mut().core.suspend();
    }

    /// [bytes uploaded for series data, series re-packed] since creation.
    pub fn stats(&self) -> Vec<f64> {
        let s = self.inner.borrow().core.stats;
        vec![s.uploaded as f64, s.packed as f64]
    }
}

/// Ticks for an axis, as the engine lays them out: JSON [{w, value, label, sup, minor}].
#[wasm_bindgen]
pub fn ticks_json(w0: f64, w1: f64, log: bool, target: u32) -> String {
    let scale = if log {
        crate::math::Scale::Log
    } else {
        crate::math::Scale::Linear
    };
    let t: Vec<serde_json::Value> = crate::math::ticks(w0, w1, scale, target as usize)
        .into_iter()
        .map(|t| serde_json::json!({ "w": t.w, "value": t.value, "label": t.label, "sup": t.sup, "minor": t.minor }))
        .collect();
    serde_json::Value::Array(t).to_string()
}
