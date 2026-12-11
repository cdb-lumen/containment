import { SURVEY_POST } from '../stations';
import type { StationHandler, StationEvent, StationHost, StationSite } from './events';

const POST_LIFETIME = SURVEY_POST.stats.find(stat => stat.key === 'lifetime')!.value;

/** Tracks the accepted placement's clock, with no combat or effects until Fieldworks ships. */
export class FieldworksRuntime implements StationHandler {
  private serial = 0;
  private post?: StationSite;

  reset(): void { this.post = undefined; }

  site(): StationSite | undefined { return this.post; }

  accept(event: StationEvent, _host: StationHost): void {
    if (event.kind === 'power-placed') {
      this.post = Object.freeze({serial:++this.serial,at:Object.freeze({x:event.at.x,y:event.at.y}),until:event.now+POST_LIFETIME});
    }
  }

  advance(now: number, host: StationHost): void {
    const expiry = this.post;
    if (!expiry || expiry.until > now) return;
    this.post = undefined;
    this.accept({kind:'post-expired',at:expiry.at,now}, host);
  }
}
