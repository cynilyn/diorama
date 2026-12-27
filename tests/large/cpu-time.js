/** Milliseconds that this process has worked so far. Unlike a clock on the wall it stands still while other programs have the computer. */
export const cpuTime = () => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};
