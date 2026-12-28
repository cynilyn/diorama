// Nothing blooms in winter: petals have a code of their own among the plain faces of buildings, by which the shader leaves them out.
/** Code of the `facade` attribute of petals. All from -1.5 to -0.5 is drawn as a plain face, which has -1. */
export const PETAL = -1.25;
/** Goes before all else in the shader of buildings. `climate`, whose w tells of winter, comes from environment.js. */
export const petalShader = `
        #ifdef CLIMATE
        if(climate.w>.5&&abs(vFacade.z+1.25)<.1)discard;
        #endif`;
