// A compact, indexed mesh. The rings are cross-sections through the shield's
// rim, from back to front. The vertex shader separates the three shells.
type P = [number, number];
type V = [number, number, number];
const contour: P[] = [];
function curve(a: P, b: P, c: P, d: P, n: number) {
  for (let i = 0; i < n; i++) {
    const t = i / n,
      u = 1 - t;
    const at = (k: number) =>
      u ** 3 * a[k] +
      3 * t * u * u * b[k] +
      3 * t * t * u * c[k] +
      t ** 3 * d[k];
    contour.push([at(0), at(1)]);
  }
}
curve([0, 1.15], [0.16, 1.15], [0.37, 0.93], [0.85, 0.85], 25);
curve([0.85, 0.85], [0.96, 0.83], [1, 0.78], [1, 0.67], 10);
curve([1, 0.67], [1, 0.33], [1, -0.027], [0.958, -0.208], 18);
curve([0.958, -0.208], [0.88, -0.6], [0.57, -0.916], [0.117, -1.161], 28);
curve([0.117, -1.161], [0.071, -1.186], [0.034, -1.2], [0, -1.2], 7);
contour.push(
  [0, -1.2],
  ...contour
    .slice(1)
    .reverse()
    .map(([x, y]): P => [-x, y]),
);
const normals = contour.map((_, i) => {
  const a = contour[(i + contour.length - 1) % contour.length],
    b = contour[(i + 1) % contour.length];
  const x = a[1] - b[1],
    y = b[0] - a[0],
    d = Math.hypot(x, y);
  return [x / d, y / d];
});

function mesh() {
  const data: number[] = [],
    indices: number[] = [];
  function vertex(p: V, n: V, material: number, layer: number, r = 0) {
    const index = data.length / 9;
    data.push(...p, ...n, material, layer, r);
    return index;
  }
  // Keep material IDs flat across a triangle. Duplicate a seam only when
  // the next strip needs a different material on the same edge.
  function seam(edge: number[], material: number) {
    if (!edge.length || data[edge[0] * 9 + 6] === material) return edge;
    return edge.map((id) => {
      const start = id * 9;
      const next = data.length / 9;
      data.push(...data.slice(start, start + 9));
      data[next * 9 + 6] = material;
      return next;
    });
  }
  // 0 is smoked glass, 1 polished metal, 2 emissive trim, 3 inner face,
  // 4 enamel, 5 dark edges. Radii follow the same silhouette at every depth.
  function shell(layer: number, scale: number, base: number, rows: number[][]) {
    let last: number[] = [];
    for (const [r, z, angle, mat] of rows) {
      const a = (angle * Math.PI) / 180;
      const ring = contour.map(([x, y], i) =>
        vertex(
          [x * r * scale, y * r * scale, base + z],
          [
            normals[i][0] * Math.cos(a),
            normals[i][1] * Math.cos(a),
            Math.sin(a),
          ],
          mat,
          layer,
          r,
        ),
      );
      last = seam(last, mat);
      if (last.length)
        for (let i = 0; i < ring.length; i++) {
          const j = (i + 1) % ring.length;
          indices.push(last[i], last[j], ring[i], ring[i], last[j], ring[j]);
        }
      last = ring;
    }
  }
  for (const i of [-1, 0])
    shell(i, 1 + i * 0.032, i * 0.205, [
      [0.91, -0.078, -90, 5],
      [0.975, -0.068, -54, 1],
      [1, -0.043, -6, 1],
      [1, -0.031, 0, 5],
      [1, -0.021, 0, 2],
      [1, 0.003, 0, 2],
      [1, 0.009, 0, 5],
      [1, 0.052, 0, 0],
      [0.986, 0.079, 54, 1],
      [0.958, 0.086, 88, 1],
      [0.952, 0.086, 90, 2],
      [0.937, 0.086, 90, 2],
      [0.935, 0.086, 90, 0],
      [0.001, 0.086, 90, 0],
      [0, 0.086, 90, 0],
    ]);
  shell(1, 1, 0.204, [
    [0.953, -0.1, -90, 5],
    [0.996, -0.069, -32, 1],
    [1, -0.052, 0, 1],
    [1, -0.03, 0, 5],
    [1, -0.023, 0, 2],
    [1, -0.009, 0, 2],
    [1, 0.005, 0, 0],
    [1, 0.061, 0, 0],
    [0.999, 0.07, 7, 1],
    [0.994, 0.081, 23, 1],
    [0.985, 0.092, 44, 1],
    [0.975, 0.099, 67, 1],
    [0.96, 0.101, 90, 1],
    [0.956, 0.101, 90, 2],
    [0.947, 0.101, 90, 2],
    [0.944, 0.101, 90, 0],
    [0.91, 0.102, 78, 0],
    [0.898, 0.1, 102, 1],
    [0.884, 0.09, 136, 1],
    [0.868, 0.068, 165, 1],
    [0.86, 0.067, 100, 2],
    [0.853, 0.068, 90, 2],
    [0.852, 0.067, 90, 3],
    [0.82, 0.077, 86, 3],
    [0.81, 0.079, 86, 3],
    [0.75, 0.09, 84, 3],
    [0.6, 0.114, 84, 3],
    [0.3, 0.136, 87, 3],
    [0, 0.147, 90, 3],
  ]);
  // A raised tick, made from one continuous bevel with a separate back wall.
  const tick: P[] = [
    [-0.51, 0.046],
    [-0.36, 0.196],
    [-0.13, -0.034],
    [0.345, 0.45],
    [0.5, 0.297],
    [-0.13, -0.35],
  ];
  const sides = tick.map(([x, y], i) => {
    const [u, v] = tick[(i + 1) % 6];
    const d = Math.hypot(u - x, v - y);
    return [(y - v) / d, (u - x) / d];
  });
  function inset(i: number, d: number): P {
    const [x, y] = tick[i],
      [a, b] = sides[(i + 5) % 6],
      [c, e] = sides[i],
      k = d / (1 + a * c + b * e);
    return [x - (a + c) * k, y - (b + e) * k - 0.006];
  }
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const [a, b] = sides[i];
    let prev: number[] = [];
    for (const [d, z, angle, m] of [
      [0, 0.326, 0, 5],
      [0, 0.4, 0, 1],
      [0.005, 0.412, 0.48, 1],
      [0.013, 0.422, 0.86, 1],
      [0.025, 0.427, 1.57, 4],
    ]) {
      const pair = [i, j].map((id) =>
        vertex(
          [...inset(id, d), z],
          [a * Math.cos(angle), b * Math.cos(angle), Math.sin(angle)],
          m,
          1,
        ),
      );
      prev = seam(prev, m);
      if (prev.length)
        indices.push(prev[0], prev[1], pair[0], prev[1], pair[1], pair[0]);
      prev = pair;
    }
  }
  const face = tick.map((_, i) =>
    vertex([...inset(i, 0.025), 0.427], [0, 0, 1], 4, 1),
  );
  for (const i of [0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4]) indices.push(face[i]);
  return {
    vertices: new Float32Array(data),
    elements: new Uint16Array(indices),
  };
}

const vert = `
attribute vec3 position, normal, surface;
uniform vec4 pose;
uniform vec2 view;
varying vec3 vNormal, vWorld, vLocal, vSurface;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 turn(vec3 v){
 v.xz=rot(-pose.x)*v.xz;
 v.yz=rot(pose.y)*v.yz;
 v.xy=rot(pose.z)*v.xy;
 return v;
}
void main(){
 vSurface=surface;
 vLocal=position;
 vec3 p=turn(position+vec3(0.,0.,surface.y*pose.w));
 vNormal=turn(normal);
 vWorld=p;
 float w=1.-p.z*.138;
 gl_Position=vec4(p.xy*view, -p.z*.22,w);
}`;
const frag = `
precision highp float;
varying vec3 vNormal, vWorld, vLocal, vSurface;
uniform vec2 state;
float strip(float x,float center,float width,float feather){
 return 1.-smoothstep(width,width+feather,abs(x-center));
}
float stroke(vec2 p,vec2 a,vec2 b){
 vec2 h=b-a;
 return length(p-a-h*clamp(dot(p-a,h)/dot(h,h),0.,1.));
}
void main(){
 vec3 N=normalize(vNormal), V=normalize(vec3(0.,0.,7.25)-vWorld);
 vec2 p=vLocal.xy;
 float mat=vSurface.x;
 float radius=vSurface.z;
 float side=vSurface.y;
 vec3 mint=mix(vec3(.17,1.,.68),vec3(1.,.69,.37),state.x);
 vec3 ink=vec3(.012,.052,.054);
 if(mat>2.5&&mat<3.5)N=normalize(N+vec3(.19*p.x,.11*p.y,0.));
 vec3 r=reflect(-V,N);
 float fresnel=pow(max(0.,1.-abs(dot(N,V))),2.5);
 float s=dot(r,vec3(.67,.62,.39));
 float light=strip(s,.43,.065,.20)+.58*strip(s,.68,.02,.04)
      +.8*strip(r.x-.33*r.y,-.75,.065,.11)+.95*strip(r.z,.1,.04,.16);
 float rim=strip(r.y+.12*r.z,.68,.038,.08)+strip(r.y+.35*r.x,-.61,.015,.045);
 float fill=.48+.45*sin(6.*r.x-3.*r.y+1.6*side+1.35*p.y);
 vec3 chrome=mix(vec3(.026,.08,.079),vec3(.25,.53,.46),fill)+
              vec3(.72,.91,.88)*light+rim*.85+vec3(.12,.05,.018)*fresnel;
 float beam=exp(-abs(p.y-state.y)*38.);
 vec3 c;
 if(mat<.5){
   c=ink+mint*(.12+.41*fresnel+.18*fill)+.27*chrome+beam*.5;
 } else if(mat<1.5){
   c=chrome*.78+mint*(.065+.16*fresnel);
 } else if(mat<2.5){
   c=mint*(.77+.32*fill)+vec3(.28,.29,.25)*light+beam*.75;
 } else if(mat<3.5){
   float contour=exp(-abs(.847-radius)*18.);
   float tick=min(stroke(p,vec2(-.43,.11),vec2(-.13,-.19)),stroke(p,vec2(-.13,-.19),vec2(.43,.37)));
   float shadow=exp(-max(tick-.09,0.)*12.);
   vec2 grid=fract((p+.6)*38.)-.5;
   float speck=1.-smoothstep(.03,.17,length(grid));
   float sheen=strip(r.x*.53+r.y*.72+p.y*.29,.28,.025,.31);
   float band=strip(p.y-.57*p.x,.48,.07,.36);
   c=ink+mint*(.078+.25*contour+.12*band+.045*speck+.24*fresnel+
      .12*smoothstep(-.75,1.,p.y)+.054*fill);
   c+=.08*chrome+sheen*vec3(.09,.14,.145);
   c*=1.-.65*shadow;
   c+=mint*(.09*shadow+beam*.65);
   c+=.25*mint*strip(radius,.785,.001,.004);
 } else if(mat<4.5){
   c=mix(vec3(.64,.97,.86),vec3(1.),.48+.35*p.y+.21*light);
 } else {
   c=ink+chrome*.2;
 }
 gl_FragColor=vec4(c,1.);
}`;

export type Frame = {
  yaw: number;
  pitch: number;
  roll: number;
  gap: number;
  exposed: number;
  beam: number;
};
export function makeModel(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    depth: true,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const { vertices, elements } = mesh();
  const vbo = gl.createBuffer(),
    ibo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, elements, gl.STATIC_DRAW);
  ["position", "normal", "surface"].forEach((name, i) => {
    const attr = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 36, i * 12);
  });
  gl.enable(gl.DEPTH_TEST);
  const pose = gl.getUniformLocation(program, "pose"),
    view = gl.getUniformLocation(program, "view"),
    state = gl.getUniformLocation(program, "state");
  return {
    draw(frame: Frame) {
      const w = canvas.width,
        h = canvas.height;
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const unit = Math.min(w / 3.69, h / 3.16);
      gl.uniform2f(view, (unit * 2) / w, (unit * 2) / h);
      gl.uniform4f(pose, frame.yaw, frame.pitch, frame.roll, frame.gap);
      gl.uniform2f(state, frame.exposed, frame.beam);
      gl.drawElements(gl.TRIANGLES, elements.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gl.deleteProgram(program);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
    },
  };
}
