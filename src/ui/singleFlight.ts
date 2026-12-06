export type SingleFlight = {
  enter: () => boolean;
  leave: () => void;
};

export function createSingleFlight(): SingleFlight {
  let inFlight = false;
  return {
    enter() {
      if (inFlight) {
        return false;
      }
      inFlight = true;
      return true;
    },
    leave() {
      inFlight = false;
    },
  };
}
