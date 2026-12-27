import {
  AddEquation, CustomBlending, FramebufferTexture, HalfFloatType, LinearFilter, Mesh, NoBlending, OneFactor,
  OneMinusDstColorFactor, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget, ZeroFactor,
} from "three";

// The bright places of a night shine a little beyond their edges. The town is drawn as ever. Then
// its picture is copied, what is bright in it is made smaller and softer step by step, and the sum
// is laid over it. So nothing changes in how the town itself is drawn, and by day nothing runs.

const STEPS = 5, // each half as large as the one before
  STRENGTH = 1.5;

const vertexShader = "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}";
const material = (fragmentShader, uniforms, more) =>
  new ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending, ...more });

export function createGlow(renderer) {
  const picture = { value: null },
    wider = { value: null },
    texel = { value: new Vector2() },
    first = { value: 1 };
  // Four soft samples cover 4 x 4 pixels, so that no small light flickers as the view moves.
  const down = material(`
    uniform sampler2D picture;uniform vec2 texel;uniform float first;varying vec2 vUv;
    vec3 take(vec2 at){
      vec3 c=texture2D(picture,at).rgb;
      return first>.5?c*smoothstep(.6,.95,max(c.r,max(c.g,c.b))):c;
    }
    void main(){
      gl_FragColor=vec4(.25*(take(vUv+texel*vec2(-1.,-1.))+take(vUv+texel*vec2(1.,-1.))+take(vUv+texel*vec2(-1.,1.))+take(vUv+texel)),1.);
    }`, { picture, texel, first });
  const up = material(`
    uniform sampler2D picture,wider;uniform vec2 texel;varying vec2 vUv;
    vec3 soft(vec2 at){
      vec3 c=4.*texture2D(wider,at).rgb;
      for(int i=0;i<4;i++){
        vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.);
        c+=2.*texture2D(wider,at+o*texel).rgb+texture2D(wider,at+(o+vec2(-o.y,o.x))*texel).rgb;
      }
      return c/16.;
    }
    void main(){gl_FragColor=vec4(.5*texture2D(picture,vUv).rgb+.62*soft(vUv),1.);}`, { picture, wider, texel });
  // Laid over the picture so that nothing gets brighter than white. The canvas is transparent beside
  // the town, where the light adds to the page behind it.
  const lay = material(
    `uniform sampler2D picture;varying vec2 vUv;void main(){gl_FragColor=vec4(texture2D(picture,vUv).rgb*${STRENGTH},0.);}`,
    { picture },
    {
      transparent: true, blending: CustomBlending, blendEquation: AddEquation,
      blendSrc: OneMinusDstColorFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    },
  );
  const quad = new Mesh(new PlaneGeometry(2, 2)),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    size = new Vector2(),
    corner = new Vector2();
  quad.frustumCulled = false;
  let shot = null,
    small = [],
    soft = [];
  function release() {
    shot?.dispose();
    for (const target of [...small, ...soft]) target.dispose();
    shot = null;
    small = [];
    soft = [];
  }
  function fit() {
    renderer.getDrawingBufferSize(size);
    if (shot && shot.image.width === size.x && shot.image.height === size.y) return;
    release();
    shot = new FramebufferTexture(size.x, size.y);
    shot.minFilter = shot.magFilter = LinearFilter;
    const target = (k) =>
      new WebGLRenderTarget(Math.max(1, size.x >> k), Math.max(1, size.y >> k), { type: HalfFloatType, depthBuffer: false });
    small = Array.from({ length: STEPS }, (_, i) => target(i + 1));
    soft = small.slice(1).map((_, i) => target(i + 1));
  }
  const pass = (shader, target) => {
    quad.material = shader;
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
  };
  return {
    /** Call it right after the picture is drawn. */
    draw() {
      fit();
      if (!size.x || !size.y) return;
      renderer.copyFramebufferToTexture(corner, shot);
      const { autoClear } = renderer;
      renderer.autoClear = false;
      let from = shot;
      small.forEach((target, i) => {
        picture.value = from;
        first.value = i ? 0 : 1;
        texel.value.set(1 / from.image.width, 1 / from.image.height);
        pass(down, target);
        from = target.texture;
      });
      for (let i = soft.length - 1; i >= 0; i--) {
        picture.value = small[i].texture;
        wider.value = from;
        texel.value.set(1 / from.image.width, 1 / from.image.height);
        pass(up, soft[i]);
        from = soft[i].texture;
      }
      picture.value = from;
      pass(lay, null);
      renderer.autoClear = autoClear;
    },
    /** Frees its pictures on the graphics card. */
    release,
  };
}
