// Which country a town looks like. Without a `theme` in its plan it is a Korean one.
import config from "#town/config.json";

export const european = config.theme === "european";
/** Whether it lies in the high mountains: then the houses on its meadows are chalets, and its cattle graze there. */
export const alpine = european && config.alpine === true;
