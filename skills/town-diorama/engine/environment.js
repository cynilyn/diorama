import { followSun } from "./soft-shade.js";
import * as T from "three";
import map from "#town/region.json";
import { lightByLamps } from "./lamp-light.js";
import { inWords, say, says, writeWords } from "./page-words.js";
import "./environment.css";

const { clamp, lerp, smoothstep } = T.MathUtils;
const dayLength = 240; // Seconds for a full automatic day.
const viewDistance = 58; // Shared by camera.js.
// Where it rains, as the middle and half the size: on the piece of ground, and not beside it.
const [west, east, north, south] = map.bounds;
const weathered = [(west + east) / 2, (north + south) / 2, (east - west) / 2, (south - north) / 2];

const seasons = {
  spring: {
    rise: 6.2,
    set: 18.8,
    altitude: 0.85,
    ground: new T.Color(0.93, 1.13, 0.58),
    strength: 0.28,
    dusting: 0,
    drift: 1,
    colors: [0xffc3cf, 0xffe6ea],
  },
  summer: {
    rise: 5.2,
    set: 19.8,
    altitude: 1.02,
    ground: new T.Color(1, 1, 1),
    strength: 0,
    dusting: 0,
    drift: 0,
  },
  autumn: {
    rise: 6.5,
    set: 18.1,
    altitude: 0.76,
    ground: new T.Color(1.33, 1.02, 0.5),
    strength: 0.62,
    dusting: 0,
    drift: 1,
    colors: [0xd9702f, 0xecbc45],
  },
  winter: {
    rise: 7.6,
    set: 17.4,
    altitude: 0.56,
    ground: new T.Color(1.17, 1.05, 0.79),
    strength: 0.78,
    dusting: 0.26,
    drift: 0,
  },
};
const weathers = {
  clear: { cloud: 0, rain: 0, snow: 0 },
  cloudy: { cloud: 0.62, rain: 0, snow: 0 },
  rain: { cloud: 1, rain: 1, snow: 0 },
  snow: { cloud: 0.7, rain: 0, snow: 1 },
};

const color = (hex) => new T.Color(hex);
const lights = {
  // By day a cool sky fills the shade, and the sun alone is slightly warm.
  sky: { day: color(0xc5d9ff), dusk: color(0xffc7a4), night: color(0x94baff) },
  ground: {
    day: color(0xb6babf),
    dusk: color(0xb58f8b),
    night: color(0x644e68),
  },
  sun: { day: color(0xffefd3), dusk: color(0xff9654), night: color(0x91acff) },
  fill: { day: color(0xbdd6ff), dusk: color(0xc2b4e8), night: color(0x7da5ff) },
};
const backdrops = [
  ["--sky-core", 0xfcfeff, 0xffecd2, 0x213957, 0xe3e9ea, 0xfafcff],
  ["--sky-mid", 0xf0f5f8, 0xf5cfae, 0x14263e, 0xcdd7da, 0xecf1f5],
  ["--sky-rim", 0xdde6eb, 0xc79c9c, 0x0a1728, 0xaebcc2, 0xd6dfe6],
].map(([name, ...colors]) => [name, ...colors.map(color)]);
const overcast = color(0xd3e0e8);

// Wet and snowy surfaces reuse every Lambert material already in the scene.
const climateShader = `
#include <normal_fragment_maps>
{
  vec3 skyward=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
  float facing=dot(normal,skyward);
  vec3 ink=diffuseColor.rgb;
  float settled=climate.x*smoothstep(.28,.76,facing);
  #ifdef CLIMATE_STREET
    // Fallen snow lies as walk-paving.js spreads it. Mere frost stays even.
    const float frost=float(${seasons.winter.dusting});
    settled=smoothstep(.28,.76,facing)*(min(climate.x,frost)+max(climate.x-frost,0.)*(streetSnow-frost)/(1.-frost));
  #endif
  #ifndef CLIMATE_FOLIAGE
    float green=smoothstep(.0,.11,ink.g-max(ink.r,ink.b));
    float luma=dot(ink,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(ink,luma*seasonGround,green*climate.z);
    #ifdef USE_MAP
      // Traffic keeps roads clearer than lawns. Open water stays unfrozen, but for ponds, see pond-ice.js.
      float planted=smoothstep(-.01,.07,ink.g-ink.b);
      settled*=mix(.36,.95,planted)*(1.-smoothstep(.13,.21,ink.b-ink.r));
    #endif
  #endif
  diffuseColor.rgb*=1.-.2*climate.y*smoothstep(.45,.9,facing);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.9),settled*.93);
}
`;

const particleVertex = `
attribute vec4 seed;
uniform vec3 axisX,axisZ,center,size;
uniform vec2 pan,wind;
uniform vec4 bounds;
uniform float fall,pixel,amount,streak;
varying vec2 local;
varying float alpha,shade;
void main(){
  local=position.xy;
  shade=fract(seed.w*13.7);
  // Rates are fifths, so the clock can wrap at five without a visible jump.
  float rate=(4.+floor(seed.w*3.))/5.;
  float drop=fract(seed.y+fall*rate);
  vec2 cell=fract(seed.xz-pan)-.5;
  vec3 p=center+axisX*cell.x*size.x+axisZ*cell.y*size.z;
  p.y+=(.5-drop)*size.y;
  p.xz+=wind*(drop-.5)*size.y;
  #if KIND > 0
    p+=axisX*sin(6.28318*(drop*2.+seed.x))*.035*size.y;
    p+=axisZ*cos(6.28318*(drop+seed.z))*.03*size.y;
  #endif
  vec2 inside=bounds.zw-abs(p.xz-bounds.xy);
  alpha=amount*smoothstep(0.,.35,min(inside.x,inside.y));
  alpha*=smoothstep(0.,.16,drop)*(1.-smoothstep(.94,1.,drop));
  vec4 view=viewMatrix*vec4(p,1.);
  #if KIND == 0
    vec2 d=(viewMatrix*vec4(normalize(vec3(wind.x,-1.,wind.y)),0.)).xy;
    view.xy+=d*position.y*streak*(.7+.8*shade);
    view.xy+=normalize(vec2(-d.y,d.x))*position.x*pixel*2.1;
  #elif KIND == 1
    view.xy+=position.xy*pixel*(2.5+4.2*shade);
  #else
    float turn=6.28318*(drop*3.+seed.x);
    vec2 leaf=position.xy*vec2(1.,.35+.3*sin(turn*2.));
    view.xy+=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*leaf*pixel*(6.+4.*shade);
  #endif
  gl_Position=projectionMatrix*view;
}`;
const particleFragment = `
uniform vec3 colorA,colorB;
uniform float light,opacity;
varying vec2 local;
varying float alpha,shade;
void main(){
  float r=length(local)*2.;
  #if KIND == 0
    float shape=(1.-abs(local.x*2.))*smoothstep(1.,.35,abs(local.y*2.));
  #elif KIND == 1
    float shape=1.-smoothstep(.35,1.,r);
  #else
    float shape=1.-smoothstep(.75,1.,r);
  #endif
  float a=alpha*opacity*shape;
  if(a<.004)discard;
  gl_FragColor=vec4(mix(colorA,colorB,shade)*light,a);
  #include <colorspace_fragment>
  gl_FragColor.rgb*=a;
}`;

// A weather box follows the visible area at every zoom. Its contents are
// clipped in world space to the town.
function particles(kind, count, colors, opacity, wind, renderer, bounds) {
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  const seeds = new Float32Array(count * 4);
  let seed = 9176 + kind;
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds[i] = seed / 4294967296;
  }
  geometry.setAttribute("seed", new T.InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  const uniforms = {
    axisX: { value: new T.Vector3() },
    axisZ: { value: new T.Vector3() },
    center: { value: new T.Vector3() },
    size: { value: new T.Vector3(1, 1, 1) },
    pan: { value: new T.Vector2() },
    wind: { value: new T.Vector2(...wind) },
    bounds: { value: bounds },
    fall: { value: 0 },
    pixel: { value: 0.01 },
    streak: { value: 0.1 },
    amount: { value: 0 },
    opacity: { value: opacity },
    light: { value: 1 },
    colorA: { value: color(colors[0]) },
    colorB: { value: color(colors[1]) },
  };
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      defines: { KIND: kind },
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      // The canvas is transparent around the model. Weighting by destination
      // alpha keeps weather off that backdrop, where the lens would smear it.
      blending: T.CustomBlending,
      blendSrc: T.DstAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  mesh.visible = false;
  const forward = new T.Vector3(),
    target = new T.Vector3(),
    previous = new T.Vector3(),
    moved = new T.Vector3();
  let tracking = false;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!camera.isOrthographicCamera) return;
    camera.getWorldDirection(forward);
    target.copy(camera.position).addScaledVector(forward, viewDistance);
    const width = (camera.right - camera.left) / camera.zoom;
    const height = (camera.top - camera.bottom) / camera.zoom;
    const tilt = Math.max(0.2, -forward.y);
    const { axisX, axisZ, center, size, pan } = uniforms;
    axisX.value.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    axisZ.value.set(-axisX.value.z, 0, axisX.value.x);
    // A low ceiling concentrates distant weather over the city, not the backdrop.
    const column = Math.min(height * 0.8, bounds.z > 20 ? 7 : 2.8);
    uniforms.streak.value = Math.max(column * 0.062, height * 0.021);
    size.value.set(
      width * 1.15,
      column,
      ((height + column * Math.sqrt(1 - tilt * tilt)) / tilt) * 1.05,
    );
    center.value
      .copy(target)
      .addScaledVector(forward, (-0.4 * column) / tilt);
    // Accumulating movement keeps drops anchored while panning, and avoids a
    // sideways rush when the box is resized by zooming.
    if (tracking) {
      moved.subVectors(target, previous);
      const { value } = pan;
      value.x = (value.x + moved.dot(axisX.value) / size.value.x) % 1;
      value.y = (value.y + moved.dot(axisZ.value) / size.value.z) % 1;
    }
    tracking = true;
    previous.copy(target);
    uniforms.pixel.value = width / (renderer.domElement.clientWidth || 1);
    // Petals and leaves belong to street level, not the whole-map view.
    if (kind === 2)
      uniforms.opacity.value = opacity * smoothstep(camera.zoom, 2, 5);
  };
  return {
    mesh,
    uniforms,
    set(amount, light) {
      uniforms.amount.value = amount;
      uniforms.light.value = light;
      mesh.visible = amount > 0.01;
    },
    advance(distance) {
      uniforms.fall.value = (uniforms.fall.value + distance) % 5;
    },
  };
}

export function createEnvironment({
  scene,
  renderer,
  camera,
  sky,
  sun,
  fill,
  setNight,
  container,
  invalidate = () => {},
}) {
  let hour = 14,
    season = "summer",
    weather = "clear",
    auto = false,
    night = false,
    paused = true,
    ready = false; // The caller's invalidate may not be usable during creation.
  // Displayed conditions ease toward the selected season and weather.
  const state = { cloud: 0, rain: 0, snow: 0, cover: 0, wet: 0, drift: 0, winter: 0 };
  state.strength = 0;
  const climate = { value: new T.Vector4() }; // snow that lies, wetness, how much the season tints lawns, and winter
  const seasonGround = { value: seasons.summer.ground.clone() };
  const bounds = new T.Vector4(...weathered);
  const rain = particles(
    0,
    4200,
    [0xc9dae3, 0xeff6f8],
    0.62,
    [0.16, 0.05],
    renderer,
    bounds,
  );
  const snow = particles(
    1,
    4600,
    [0xffffff, 0xe4eefa],
    0.92,
    [0.32, 0.12],
    renderer,
    bounds,
  );
  const drift = particles(
    2,
    240,
    seasons.spring.colors,
    0.9,
    [0.7, 0.25],
    renderer,
    bounds,
  );
  scene.add(rain.mesh, snow.mesh, drift.mesh);
  const rainDay = [color(0xc9dae3), color(0xeff6f8)];
  const rainNight = [color(0x7f9fc0), color(0xbad0e6)];

  const dressed = new WeakSet();
  let children = 0;
  /** Has the season and the weather on every material that is new in the scene. */
  function dress() {
    children = scene.children.length;
    scene.traverse(({ material }) => {
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) {
        if (!m.isMeshLambertMaterial || dressed.has(m)) continue;
        dressed.add(m);
        const compile = m.onBeforeCompile;
        const foliage = Boolean(m.userData.foliage);
        // Such a shader declares streetSnow, the share of snow that stays on it.
        const street = Boolean(m.userData.streetSnow);
        const lit = !m.userData.ownLamps,
          leaves = Boolean(m.userData.leaves);
        const key =
          "climate" + foliage + (street ? "street" : "") + (lit ? "lamps" : "") + (leaves ? "leaves" : "") + m.customProgramCacheKey();
        m.customProgramCacheKey = () => key;
        m.onBeforeCompile = function (shader, target) {
          compile.call(this, shader, target);
          if (lit) lightByLamps(shader, leaves);
          shader.uniforms.climate = climate;
          shader.uniforms.seasonGround = seasonGround;
          shader.fragmentShader =
            (foliage ? "#define CLIMATE_FOLIAGE\n" : "") +
            (street ? "#define CLIMATE_STREET\n" : "") +
            "#define CLIMATE\nuniform vec4 climate;\nuniform vec3 seasonGround;\n" +
            shader.fragmentShader.replace(
              "#include <normal_fragment_maps>",
              climateShader,
            );
        };
        m.needsUpdate = true;
      }
    });
  }

  container.innerHTML = `
    <div class="climate">
      <fieldset>
        <legend${says({ say: "time" })}></legend>
        <div class="climate-clock">
          <output></output>
          <button type="button" class="climate-auto"${says({ say: "auto", tip: "autoTold" })}></button>
        </div>
        <input type="range" min="0" max="23.75" step="0.25"${says({ name: "hour" })}>
      </fieldset>
      ${[
        ["season", "season", seasons],
        ["weather", "sky", weathers],
      ]
        .map(
          ([kind, title, choices]) => `<fieldset>
        <legend${says({ say: title })}></legend>
        <div class="climate-options">${Object.keys(choices)
          .map(
            (id) =>
              `<button type="button" data-${kind}="${id}"${says({ say: id })}></button>`,
          )
          .join("")}</div>
      </fieldset>`,
        )
        .join("")}
    </div>`;
  writeWords(container);
  const output = container.querySelector("output");
  const slider = container.querySelector("input");
  const autoButton = container.querySelector(".climate-auto");
  const choices = [...container.querySelectorAll(".climate-options button")];

  // -1 at midnight, 0 at the horizon, 1 at solar noon.
  function solar(at = hour) {
    const { rise, set } = seasons[season];
    if (at >= rise && at <= set) {
      const angle = (Math.PI * (at - rise)) / (set - rise);
      return { angle, height: Math.sin(angle) };
    }
    const angle = (Math.PI * ((at - set + 24) % 24)) / (24 - set + rise);
    return { angle, height: -Math.sin(angle) };
  }
  /** The key of the time of day in page-words.js. */
  function period(height) {
    if (height < -0.3) return "night";
    if (height < 0.3) return hour < 12 ? "dawn" : "dusk";
    return hour < 11 ? "morning" : hour < 15 ? "noon" : "afternoon";
  }
  let shownTime, shownSeason;
  function showControls() {
    const minutes = Math.floor(hour * 60 + 0.01) % 1440;
    // Five-minute labels stay readable while the automatic clock runs.
    const shown = auto ? minutes - (minutes % 5) : minutes;
    const time = [Math.floor(shown / 60), shown % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
    const part = say(period(solar().height)),
      text = `${time} ${part}`;
    if (text !== shownTime) {
      shownTime = text;
      output.innerHTML = `${time}<small>${part}</small>`;
      slider.setAttribute("aria-valuetext", text);
      if (document.activeElement !== slider || auto) slider.value = hour;
    }
    if (shownSeason !== season) {
      shownSeason = season;
      const { rise, set } = seasons[season];
      const at = (h) => `${((h / 23.75) * 100).toFixed(1)}%`;
      slider.style.setProperty(
        "--day-track",
        `linear-gradient(to right,#1d3150 ${at(rise - 1)},#e39a68 ${at(rise)},#a9d3dd ${at(rise + 2)},#a9d3dd ${at(set - 2)},#e39a68 ${at(set)},#1d3150 ${at(set + 1)})`,
      );
    }
  }
  function showChoices() {
    autoButton.setAttribute("aria-pressed", String(auto));
    for (const button of choices)
      button.setAttribute(
        "aria-pressed",
        String(
          button.dataset.season === season ||
            button.dataset.weather === weather,
        ),
      );
  }

  const direction = new T.Vector3(),
    shadowDirection = new T.Vector3();
  const reach = sun.position.distanceTo(sun.target.position);
  const paint = new T.Color();
  const styles = {};
  function light() {
    const { angle, height } = solar();
    const day = smoothstep(height, -0.14, 0.28);
    const dusk =
      smoothstep(height, -0.32, 0) * (1 - smoothstep(height, 0.04, 0.46));
    const { cloud } = state;
    const blend = (out, { day: a, dusk: b, night: c }) =>
      out
        .copy(c)
        .lerp(a, day)
        .lerp(b, dusk * 0.72 * (1 - cloud * 0.75));
    blend(sky.color, lights.sky).lerp(overcast, cloud * day * 0.65);
    blend(sky.groundColor, lights.ground);
    blend(sun.color, lights.sun).lerp(overcast, cloud * day * 0.55);
    blend(fill.color, lights.fill);
    sky.intensity =
      lerp(0.57, 1.42, day) * (1 + 0.02 * cloud * day) + 0.14 * dusk;
    // Snow bounces overcast light back into the scene.
    sky.intensity += 0.62 * state.cover * cloud * day;
    fill.intensity = lerp(0.39, 0.52, day) * (1 - 0.15 * cloud);
    const isMoon = height < -0.03;
    sun.intensity = isMoon
      ? 0.42 * smoothstep(-height, 0.03, 0.3) * (1 - 0.55 * cloud)
      : lerp(2.85, 3.25, day) * smoothstep(height, -0.03, 0.3) * (1 - 0.8 * cloud);

    // East is +x and south is +z. Low light is lifted to keep shadows on the map.
    const altitude = isMoon ? 0.88 : seasons[season].altitude;
    direction.set(
      Math.cos(angle),
      Math.max(0.24, Math.sin(angle) * Math.sin(altitude)),
      Math.sin(angle) * Math.cos(altitude),
    );
    direction.normalize();
    followSun(direction);
    sun.position
      .copy(sun.target.position)
      .addScaledVector(direction, reach);
    if (direction.angleTo(shadowDirection) > 0.014) {
      shadowDirection.copy(direction);
      renderer.shadowMap.needsUpdate = true;
    }

    const snowing = state.snow / Math.max(0.001, state.rain + state.snow);
    for (const [name, clear, sunset, dark, grey, white] of backdrops) {
      paint.copy(white).lerp(grey, 1 - snowing);
      paint.lerp(clear, 1 - cloud).lerp(sunset, dusk * 0.85 * (1 - cloud * 0.7));
      paint.lerp(dark, 1 - smoothstep(height, -0.22, 0.02));
      const style = "#" + paint.getHexString();
      if (styles[name] === style) continue;
      styles[name] = style;
      document.body.style.setProperty(name, style);
    }

    climate.value.set(state.cover, state.wet, state.strength, state.winter);
    rain.set(state.rain, lerp(0.62, 1, day));
    snow.set(state.snow, lerp(0.7, 1, day));
    drift.set(state.drift, lerp(0.3, 1, day));
    rain.uniforms.colorA.value.copy(rainNight[0]).lerp(rainDay[0], day);
    rain.uniforms.colorB.value.copy(rainNight[1]).lerp(rainDay[1], day);
  }

  function ease(dt) {
    const target = weathers[weather],
      look = seasons[season];
    const fast = dt === Infinity ? 1 : 1 - Math.exp(-dt * 1.7);
    const slow = dt === Infinity ? 1 : 1 - Math.exp(-dt * 0.55);
    const toward = (key, value, rate) => {
      state[key] += (value - state[key]) * rate;
      if (Math.abs(value - state[key]) < 0.002) state[key] = value;
    };
    toward("cloud", target.cloud, fast);
    toward("rain", target.rain, fast);
    toward("snow", target.snow, fast);
    toward("wet", target.rain, slow);
    // Rain clears the thin winter frost.
    toward("cover", target.snow || look.dusting * (1 - target.rain), slow);
    toward("strength", look.strength, fast);
    toward("winter", Number(season === "winter"), fast);
    toward("drift", look.drift * (1 - target.cloud), fast);
    seasonGround.value.lerp(look.ground, fast);
  }

  // Lights must be reapplied after setNight because the scene may set its own.
  function refresh() {
    const dark = solar().height < -0.05;
    if (dark !== night) {
      night = dark;
      setNight?.(night);
    }
    light();
    showControls();
  }
  // While paused there are no frames to ease through, so changes apply at once.
  function change() {
    if (paused) ease(Infinity);
    refresh();
    showChoices();
    if (ready) invalidate();
  }
  function setHour(value) {
    if (!Number.isFinite(value)) return;
    hour = ((value % 24) + 24) % 24;
    auto = false;
    slider.value = hour;
    change();
  }
  function setWeather(value) {
    if (!(value in weathers) || value === weather) return;
    weather = value;
    if (weather === "snow") setSeason("winter");
    change();
  }
  function setSeason(value) {
    if (value === season) return;
    season = value;
    scene.traverse((object) => object.userData.setSeason?.(season));
    const { colors } = seasons[season];
    if (colors) {
      drift.uniforms.colorA.value.set(colors[0]);
      drift.uniforms.colorB.value.set(colors[1]);
    }
    renderer.shadowMap.needsUpdate = true;
  }
  slider.oninput = () => setHour(slider.valueAsNumber);
  autoButton.onclick = () => {
    auto = !auto;
    change();
  };
  for (const button of choices)
    button.onclick = () => {
      const { season: nextSeason, weather: nextWeather } = button.dataset;
      if (nextSeason) {
        setSeason(nextSeason);
        if (season !== "winter" && weather === "snow") weather = "rain";
      } else {
        weather = nextWeather;
        if (weather === "snow") setSeason("winter");
      }
      change();
    };

  /** Call it when new things have joined the scene. */
  function redress() {
    dress();
    if (season !== "summer")
      scene.traverse((object) => object.userData.setSeason?.(season));
    shadowDirection.set(0, 0, 0);
    change();
  }
  function update(dt) {
    dt = clamp(dt || 0, 0, 0.5);
    paused = dt === 0;
    if (scene.children.length !== children) dress();
    if (dt) {
      if (auto) hour = (hour + (dt * 24) / dayLength) % 24;
      ease(dt);
      // Closer views use a shorter column, so scale speed to keep it natural.
      const pace = clamp(Math.pow(camera.zoom, 0.22), 1, 2.1);
      rain.advance(dt * 1.15 * pace);
      snow.advance(dt * 0.13 * pace);
      drift.advance(dt * 0.09 * pace);
    }
    refresh();
  }

  document.body.classList.add("environment");
  redress();
  inWords(showControls);
  ready = true;
  return {
    update,
    setHour,
    setWeather,
    setSeason(value) {
      setSeason(value);
      change();
    },
    get night() {
      return night;
    },
    get hour() {
      return hour;
    },
    /** Whether the clock runs by itself. */
    get auto() {
      return auto;
    },
    get weather() {
      return weather;
    },
    dress: redress,
  };
}
