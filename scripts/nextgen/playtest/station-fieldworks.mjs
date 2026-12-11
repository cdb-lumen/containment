export const tactic = ({desired,movement}) => ({desired,movement});
export const wantsSignal = ({build}) => build.stationNearSources?.includes('fieldworks');
