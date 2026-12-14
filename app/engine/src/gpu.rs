//! wgpu plumbing: the device, the five pipelines (each with a color and an id variant), render
//! targets and geometry batches. Nothing here knows about plots.

use bytemuck::{Pod, Zeroable};
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use crate::colormap;

pub const DEPTH_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Depth32Float;
pub const ID_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
pub const SNAPSHOT_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;
pub const SAMPLES: u32 = 4;

#[repr(C)]
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
pub struct Globals {
    pub view_proj: [[f32; 4]; 4],
    pub cam_right: [f32; 4],
    pub cam_up: [f32; 4],
    pub cam_back: [f32; 4],
    pub eye: [f32; 4],
    pub viewport: [f32; 4],
    pub misc: [f32; 4],
    /// Look: key intensity, softness (wrap), ambient, 0.
    pub light: [f32; 4],
    /// Key light direction toward the light, world space.
    pub key: [f32; 4],
    /// Look: shine, metal, glow, glass.
    pub mat: [f32; 4],
    /// x = 1 in a dark room.
    pub room: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Pod, Zeroable)]
pub struct DrawUniform {
    pub color: [f32; 4],
    pub p: [[f32; 4]; 7],
    /// Contour levels on grids (ids[1] of them).
    pub lv: [[f32; 4]; 4],
    pub ids: [u32; 4],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Pipe {
    Surface,
    Heatmap,
    Line,
    Point,
    Mesh,
}
const PIPES: [Pipe; 5] = [Pipe::Surface, Pipe::Heatmap, Pipe::Line, Pipe::Point, Pipe::Mesh];

pub struct Pipelines {
    map: HashMap<Pipe, wgpu::RenderPipeline>,
    /// Lit pipelines with depth writes off, for glass drawn after the opaque scene.
    glass: HashMap<Pipe, wgpu::RenderPipeline>,
}
impl Pipelines {
    pub fn get(&self, p: Pipe, glass: bool) -> &wgpu::RenderPipeline {
        if glass && let Some(g) = self.glass.get(&p) {
            return g;
        }
        &self.map[&p]
    }
}

pub struct Gpu {
    pub device: wgpu::Device,
    pub queue: wgpu::Queue,
    /// "WebGPU", "WebGL2", "Metal", ...
    pub backend: String,
    pub max_texture: u32,
    globals_layout: wgpu::BindGroupLayout,
    draw_layout: wgpu::BindGroupLayout,
    layout: wgpu::PipelineLayout,
    modules: HashMap<Pipe, wgpu::ShaderModule>,
    lut_view: wgpu::TextureView,
    lut_sampler: wgpu::Sampler,
    blank_grid: wgpu::TextureView,
    cache: RefCell<HashMap<(wgpu::TextureFormat, u32, bool), Rc<Pipelines>>>,
}

const COMMON: &str = include_str!("shaders/common.wgsl");

fn source(p: Pipe) -> String {
    let body = match p {
        Pipe::Surface => include_str!("shaders/surface.wgsl"),
        Pipe::Heatmap => include_str!("shaders/heatmap.wgsl"),
        Pipe::Line => include_str!("shaders/line.wgsl"),
        Pipe::Point => include_str!("shaders/point.wgsl"),
        Pipe::Mesh => include_str!("shaders/mesh.wgsl"),
    };
    format!("{COMMON}\n{body}")
}

/// Every shader, as the pipelines compile it. Tests parse these without a GPU.
pub fn shader_sources() -> Vec<(&'static str, String)> {
    PIPES
        .iter()
        .map(|p| {
            let name = match p {
                Pipe::Surface => "surface",
                Pipe::Heatmap => "heatmap",
                Pipe::Line => "line",
                Pipe::Point => "point",
                Pipe::Mesh => "mesh",
            };
            (name, source(*p))
        })
        .collect()
}

impl Gpu {
    pub fn new(device: wgpu::Device, queue: wgpu::Queue, backend: String) -> Gpu {
        let max_texture = device.limits().max_texture_dimension_2d;
        let globals_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("globals"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Float { filterable: true },
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 2,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Filtering),
                    count: None,
                },
            ],
        });
        let draw_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("draw"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Float { filterable: false },
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
            ],
        });
        let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("plot"),
            bind_group_layouts: &[Some(&globals_layout), Some(&draw_layout)],
            immediate_size: 0,
        });
        let modules = PIPES
            .iter()
            .map(|p| {
                let m = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                    label: Some("plot shader"),
                    source: wgpu::ShaderSource::Wgsl(source(*p).into()),
                });
                (*p, m)
            })
            .collect();

        let lut = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("colormaps"),
            size: wgpu::Extent3d {
                width: colormap::LUT_W,
                height: colormap::LUT_H,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Rgba8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
            texture_binding_view_dimension: None,
        });
        queue.write_texture(
            lut.as_image_copy(),
            &colormap::lut_rgba(),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(colormap::LUT_W * 4),
                rows_per_image: None,
            },
            wgpu::Extent3d {
                width: colormap::LUT_W,
                height: colormap::LUT_H,
                depth_or_array_layers: 1,
            },
        );
        let lut_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("colormaps"),
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            ..Default::default()
        });
        let blank = device.create_texture(&grid_desc(1, 1));
        queue.write_texture(
            blank.as_image_copy(),
            bytemuck::bytes_of(&0f32),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(4),
                rows_per_image: None,
            },
            wgpu::Extent3d {
                width: 1,
                height: 1,
                depth_or_array_layers: 1,
            },
        );
        Gpu {
            lut_view: lut.create_view(&Default::default()),
            blank_grid: blank.create_view(&Default::default()),
            device,
            queue,
            backend,
            max_texture,
            globals_layout,
            draw_layout,
            layout,
            modules,
            lut_sampler,
            cache: RefCell::new(HashMap::new()),
        }
    }

    /// Pipelines for a target format; `id` picks the fragment stage that writes element ids.
    pub fn pipelines(&self, format: wgpu::TextureFormat, samples: u32, id: bool) -> Rc<Pipelines> {
        if let Some(p) = self.cache.borrow().get(&(format, samples, id)) {
            return p.clone();
        }
        let map = PIPES
            .iter()
            .map(|p| (*p, self.pipeline(*p, format, samples, id, true)))
            .collect();
        let glass = if id {
            HashMap::new()
        } else {
            [Pipe::Surface, Pipe::Point, Pipe::Mesh]
                .iter()
                .map(|p| (*p, self.pipeline(*p, format, samples, id, false)))
                .collect()
        };
        let p = Rc::new(Pipelines { map, glass });
        self.cache.borrow_mut().insert((format, samples, id), p.clone());
        p
    }

    fn pipeline(
        &self,
        p: Pipe,
        format: wgpu::TextureFormat,
        samples: u32,
        id: bool,
        depth_write: bool,
    ) -> wgpu::RenderPipeline {
        const LINE: [wgpu::VertexAttribute; 4] =
            wgpu::vertex_attr_array![0 => Float32x4, 1 => Float32x4, 2 => Uint32, 3 => Float32x2];
        const POINT: [wgpu::VertexAttribute; 2] = wgpu::vertex_attr_array![0 => Float32x3, 1 => Uint32];
        const MESH: [wgpu::VertexAttribute; 2] = wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3];
        let buffers: Vec<Option<wgpu::VertexBufferLayout>> = match p {
            Pipe::Surface | Pipe::Heatmap => vec![],
            Pipe::Line => vec![Some(wgpu::VertexBufferLayout {
                array_stride: 44,
                step_mode: wgpu::VertexStepMode::Instance,
                attributes: &LINE,
            })],
            Pipe::Point => vec![Some(wgpu::VertexBufferLayout {
                array_stride: 16,
                step_mode: wgpu::VertexStepMode::Instance,
                attributes: &POINT,
            })],
            Pipe::Mesh => vec![Some(wgpu::VertexBufferLayout {
                array_stride: 24,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &MESH,
            })],
        };
        // Premultiplied result over a possibly transparent canvas.
        let blend = wgpu::BlendState {
            color: wgpu::BlendComponent {
                src_factor: wgpu::BlendFactor::SrcAlpha,
                dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha,
                operation: wgpu::BlendOperation::Add,
            },
            alpha: wgpu::BlendComponent {
                src_factor: wgpu::BlendFactor::One,
                dst_factor: wgpu::BlendFactor::OneMinusSrcAlpha,
                operation: wgpu::BlendOperation::Add,
            },
        };
        let module = &self.modules[&p];
        self.device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("plot"),
            layout: Some(&self.layout),
            vertex: wgpu::VertexState {
                module,
                entry_point: Some("vs"),
                compilation_options: Default::default(),
                buffers: &buffers,
            },
            primitive: wgpu::PrimitiveState {
                topology: if p == Pipe::Mesh {
                    wgpu::PrimitiveTopology::TriangleList
                } else {
                    wgpu::PrimitiveTopology::TriangleStrip
                },
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: Some(wgpu::DepthStencilState {
                format: DEPTH_FORMAT,
                depth_write_enabled: Some(depth_write),
                depth_compare: Some(wgpu::CompareFunction::LessEqual),
                stencil: Default::default(),
                bias: Default::default(),
            }),
            multisample: wgpu::MultisampleState {
                count: samples,
                mask: !0,
                alpha_to_coverage_enabled: false,
            },
            fragment: Some(wgpu::FragmentState {
                module,
                entry_point: Some(if id { "fs_id" } else { "fs" }),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: if id { None } else { Some(blend) },
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            multiview_mask: None,
            cache: None,
        })
    }

    pub fn globals(&self) -> GlobalsBinding {
        let buf = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("globals"),
            size: std::mem::size_of::<Globals>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let bind = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("globals"),
            layout: &self.globals_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: buf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&self.lut_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(&self.lut_sampler),
                },
            ],
        });
        GlobalsBinding { buf, bind }
    }

    /// A drawable with its own uniform block; `grid` is the value texture of a surface or heatmap.
    pub fn batch(&self, pipe: Pipe, grid: Option<&wgpu::TextureView>) -> Batch {
        let ubuf = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("draw"),
            size: std::mem::size_of::<DrawUniform>() as u64,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let bind = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("draw"),
            layout: &self.draw_layout,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: ubuf.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(grid.unwrap_or(&self.blank_grid)),
                },
            ],
        });
        Batch {
            pipe,
            vbuf: None,
            cap: 0,
            count: 0,
            strips: 0,
            ubuf,
            bind,
            last: None,
        }
    }

    /// An R32Float texture holding a grid series' values.
    pub fn grid_texture(&self, nx: u32, ny: u32) -> wgpu::Texture {
        self.device.create_texture(&grid_desc(nx, ny))
    }

    pub fn write_grid(&self, tex: &wgpu::Texture, nx: u32, ny: u32, values: &[f32]) {
        self.queue.write_texture(
            tex.as_image_copy(),
            bytemuck::cast_slice(values),
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(nx * 4),
                rows_per_image: Some(ny),
            },
            wgpu::Extent3d {
                width: nx,
                height: ny,
                depth_or_array_layers: 1,
            },
        );
    }
}

fn grid_desc(nx: u32, ny: u32) -> wgpu::TextureDescriptor<'static> {
    wgpu::TextureDescriptor {
        label: Some("grid values"),
        size: wgpu::Extent3d {
            width: nx,
            height: ny,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::R32Float,
        usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
        view_formats: &[],
        texture_binding_view_dimension: None,
    }
}

pub struct GlobalsBinding {
    pub buf: wgpu::Buffer,
    pub bind: wgpu::BindGroup,
}

pub struct Batch {
    pub pipe: Pipe,
    vbuf: Option<wgpu::Buffer>,
    cap: u64,
    /// Instances (lines, points), vertices (meshes) or strip vertices (surfaces).
    pub count: u32,
    /// Surface only: number of row strips.
    pub strips: u32,
    ubuf: wgpu::Buffer,
    bind: wgpu::BindGroup,
    last: Option<DrawUniform>,
}

impl Batch {
    /// Uploads geometry, growing the buffer only when it has to. Returns the bytes written.
    pub fn upload(&mut self, gpu: &Gpu, bytes: &[u8], count: u32) -> usize {
        self.count = count;
        if bytes.is_empty() {
            return 0;
        }
        if self.vbuf.is_none() || (bytes.len() as u64) > self.cap {
            self.cap = (bytes.len() as u64).next_power_of_two().max(256);
            self.vbuf = Some(gpu.device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("geometry"),
                size: self.cap,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            }));
        }
        gpu.queue.write_buffer(self.vbuf.as_ref().unwrap(), 0, bytes);
        bytes.len()
    }

    /// Writes the uniform block if it changed.
    pub fn style(&mut self, gpu: &Gpu, u: &DrawUniform) {
        if self.last.as_ref() != Some(u) {
            gpu.queue.write_buffer(&self.ubuf, 0, bytemuck::bytes_of(u));
            self.last = Some(*u);
        }
    }

    pub fn draw(&self, pass: &mut wgpu::RenderPass<'_>, pipes: &Pipelines, glass: bool) {
        if self.count == 0 {
            return;
        }
        pass.set_pipeline(pipes.get(self.pipe, glass));
        pass.set_bind_group(1, &self.bind, &[]);
        match self.pipe {
            Pipe::Surface => {
                if self.strips > 0 {
                    pass.draw(0..self.count, 0..self.strips);
                }
            }
            Pipe::Heatmap => pass.draw(0..4, 0..1),
            Pipe::Line | Pipe::Point => {
                let Some(b) = &self.vbuf else { return };
                pass.set_vertex_buffer(0, b.slice(..));
                pass.draw(0..4, 0..self.count);
            }
            Pipe::Mesh => {
                let Some(b) = &self.vbuf else { return };
                pass.set_vertex_buffer(0, b.slice(..));
                pass.draw(0..self.count, 0..1);
            }
        }
    }
}

/// Multisampled color and depth for one target size and format.
pub struct Targets {
    pub w: u32,
    pub h: u32,
    pub format: wgpu::TextureFormat,
    pub samples: u32,
    pub color: Option<wgpu::TextureView>,
    pub depth: wgpu::TextureView,
}

impl Targets {
    pub fn new(gpu: &Gpu, w: u32, h: u32, format: wgpu::TextureFormat, samples: u32) -> Targets {
        let tex = |format, label| {
            gpu.device
                .create_texture(&wgpu::TextureDescriptor {
                    label: Some(label),
                    size: wgpu::Extent3d {
                        width: w,
                        height: h,
                        depth_or_array_layers: 1,
                    },
                    mip_level_count: 1,
                    sample_count: samples,
                    dimension: wgpu::TextureDimension::D2,
                    format,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
                    view_formats: &[],
                    texture_binding_view_dimension: None,
                })
                .create_view(&Default::default())
        };
        Targets {
            w,
            h,
            format,
            samples,
            color: (samples > 1).then(|| tex(format, "msaa color")),
            depth: tex(DEPTH_FORMAT, "depth"),
        }
    }
    pub fn matches(&self, w: u32, h: u32, format: wgpu::TextureFormat, samples: u32) -> bool {
        self.w == w && self.h == h && self.format == format && self.samples == samples
    }
}

/// A single-sample texture that can be rendered to and read back.
pub fn readable_texture(gpu: &Gpu, w: u32, h: u32, format: wgpu::TextureFormat) -> wgpu::Texture {
    gpu.device.create_texture(&wgpu::TextureDescriptor {
        label: Some("readable"),
        size: wgpu::Extent3d {
            width: w,
            height: h,
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
        view_formats: &[],
        texture_binding_view_dimension: None,
    })
}

/// A pending read of RGBA8 pixels: map `buffer`, then `unpack`.
pub struct Readback {
    pub buffer: wgpu::Buffer,
    pub w: u32,
    pub h: u32,
    pub row: u32,
}

impl Readback {
    /// Copies a region of an RGBA8 texture into a mappable buffer.
    pub fn copy(
        gpu: &Gpu,
        enc: &mut wgpu::CommandEncoder,
        tex: &wgpu::Texture,
        x: u32,
        y: u32,
        w: u32,
        h: u32,
    ) -> Readback {
        let row = (w * 4).div_ceil(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT) * wgpu::COPY_BYTES_PER_ROW_ALIGNMENT;
        let buffer = gpu.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("readback"),
            size: (row * h) as u64,
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });
        enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: tex,
                mip_level: 0,
                origin: wgpu::Origin3d { x, y, z: 0 },
                aspect: wgpu::TextureAspect::All,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &buffer,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(row),
                    rows_per_image: Some(h),
                },
            },
            wgpu::Extent3d {
                width: w,
                height: h,
                depth_or_array_layers: 1,
            },
        );
        Readback { buffer, w, h, row }
    }

    /// Tightly packed, top-down RGBA from the mapped buffer.
    pub fn unpack(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity((self.w * self.h * 4) as usize);
        if let Ok(view) = self.buffer.slice(..).get_mapped_range() {
            for j in 0..self.h as usize {
                let a = j * self.row as usize;
                out.extend_from_slice(&view[a..a + self.w as usize * 4]);
            }
        }
        self.buffer.unmap();
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uniform_blocks_match_the_wgsl_structs() {
        // Globals: mat4 + 10 vec4. Draw: 12 vec4 + vec4<u32>.
        assert_eq!(std::mem::size_of::<Globals>(), 64 + 10 * 16);
        assert_eq!(std::mem::size_of::<DrawUniform>(), 13 * 16);
    }

    #[test]
    fn every_shader_has_both_fragment_stages() {
        for (name, src) in shader_sources() {
            for entry in ["fn vs(", "fn fs(", "fn fs_id("] {
                assert!(src.contains(entry), "{name} is missing {entry}");
            }
            assert!(src.contains("struct Globals"), "{name} lost the shared prelude");
        }
    }
}
