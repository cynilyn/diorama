/** Phones with little memory or few cores get the colours without the blur. */
export function canBlur(mobile, { deviceMemory = 8, hardwareConcurrency = 4 } = navigator) {
  return !mobile || (deviceMemory > 4 && hardwareConcurrency >= 4);
}

/**
 * The look of a photo of a miniature. It is plain CSS, see page.css: a layer
 * between the canvas and the controls, so WebGL draws nothing extra and the controls stay
 * sharp. The styles also drop the blur during a drag and a walk.
 */
export function createMiniature(canvas, { mobile, device } = {}) {
  const layer = canvas.ownerDocument.createElement("div");
  layer.id = "miniature";
  layer.hidden = true;
  layer.setAttribute("aria-hidden", "true");
  layer.classList.toggle("blur", canBlur(mobile, device));
  canvas.after(layer);
  let moving = false;
  return {
    set(on) {
      layer.hidden = !on;
      canvas.classList.toggle("miniature", on);
    },
    /** Called with every frame, so touch the page only on a change. */
    setMoving(on) {
      if (on === moving) return;
      moving = on;
      layer.classList.toggle("moving", on);
    },
  };
}
