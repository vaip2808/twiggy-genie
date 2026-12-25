/** Some people ask their device for less movement. */
export const wantsLessMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
