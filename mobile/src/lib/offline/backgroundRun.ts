/** What a background run answers Android, apart from backgroundSend.ts so it can be tested. */

/** Sending with nothing waiting went well; only an error is a failure, and it goes no further. */
export const backgroundRunSucceeded = async (run: () => Promise<void>): Promise<boolean> => {
  try {
    await run();
    return true;
  } catch {
    return false;
  }
};

export const backgroundRunResult = async <T>(
  run: () => Promise<void>,
  results: { Success: T; Failed: T },
): Promise<T> => ((await backgroundRunSucceeded(run)) ? results.Success : results.Failed);

/** Runs each task after the one before it. A failed one is dropped, and the next still runs. */
export const createQueue = () => {
  let last: Promise<unknown> = Promise.resolve();
  return (task: () => Promise<unknown>): Promise<void> => {
    const result = last.then(task).then(
      () => {},
      () => {},
    );
    last = result;
    return result;
  };
};
