//! Time Machine Lab's plot engine. One scene and one set of WGSL shaders, on wgpu: in the app's
//! webview (wasm, WebGPU with a WebGL2 fallback) and headless (native Metal/DX12/Vulkan).
// Per-channel color math reads clearer indexed than zipped.
#![allow(clippy::needless_range_loop)]

pub mod camera;
pub mod colormap;
pub mod core;
pub mod gpu;
pub mod labels;
pub mod math;
pub mod scene;
pub mod spec;

#[cfg(not(target_arch = "wasm32"))]
pub mod native;
#[cfg(not(target_arch = "wasm32"))]
pub mod raster;
#[cfg(target_arch = "wasm32")]
pub mod web;
