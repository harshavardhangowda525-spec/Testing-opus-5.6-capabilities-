import { solveAscent, type AscentParams } from "./ascent.ts";

self.onmessage = (e: MessageEvent<{ id: number; params: AscentParams }>) => {
  const flight = solveAscent(e.data.params);
  (self as unknown as Worker).postMessage({ id: e.data.id, flight }, [flight.data.buffer]);
};
