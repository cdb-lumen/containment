import { GunneryRuntime } from './stations/GunneryRuntime';
import { FlightDeckRuntime } from './stations/FlightDeckRuntime';
import { FieldworksRuntime } from './stations/FieldworksRuntime';
import type { StationEvent, StationHandler, StationHost } from './stations/events';
import { STATIONS, type StationId } from './stations';

export type { StationReceipt } from './stations/GunneryRuntime';

/** Room owner. The inherited API preserves the native Gunnery call sites. */
export class StationRuntime extends GunneryRuntime {
  private readonly handlers = {
    'flight-deck': new FlightDeckRuntime(),
    fieldworks: new FieldworksRuntime(),
  } satisfies Record<Exclude<StationId, 'gunnery'>, StationHandler>;

  override reset() {
    super.reset();
    this.handlers['flight-deck'].reset();
    this.handlers.fieldworks.reset();
  }

  site(id: Exclude<StationId, 'gunnery'>) { return this.handlers[id].site(); }

  flightDeckSite() { return this.handlers['flight-deck'].site(); }

  flightDeckCue(now:number, player:import('./types').Point, speed:number, host:StationHost) {
    return this.handlers['flight-deck'].cue(now,player,speed,host);
  }

  accept(event: StationEvent, host: StationHost) {
    for (const id of ['flight-deck','fieldworks'] as const) {
      if (host.owns(STATIONS[id].tool)) this.handlers[id].accept(event, host);
    }
  }

  advance(now: number, host: StationHost) {
    for (const id of ['flight-deck','fieldworks'] as const) {
      if (host.owns(STATIONS[id].tool)) this.handlers[id].advance(now, host);
    }
  }
}
