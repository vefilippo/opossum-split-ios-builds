/** Starts every step at once and waits for all. One that fails is logged and stops no other. */
export const runAll = async (steps: (() => unknown)[]) => {
  await Promise.all(
    steps.map(async (step) => {
      try {
        await step();
      } catch (error) {
        console.warn(error);
      }
    }),
  );
};
