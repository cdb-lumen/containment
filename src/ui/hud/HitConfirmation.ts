type Marker = {
    hidden: boolean | string;
    style: {
        left: string;
        top: string;
        opacity: string;
        width?: string;
        height?: string;
        setProperty?: (name: string, value: string) => void;
    };
    dataset: {contact?: string; kill?: string; reloading?: string};
    appendChild?: (node: Node) => Node;
};
export type ReticleSnapshot = Readonly<{
    spread?: number;
    spreadRadians?: number;
    bloomRadians?: number;
    reload?: number;
    reloadProgress?: number;
    reloading?: boolean;
    playing?: boolean;
    kill?: boolean;
}>;
const finite = (value: number | undefined): number => typeof value === 'number' && Number.isFinite(value) ? value : 0;
const svgNamespace = 'http://www.w3.org/2000/svg';

/** A precise pointer core with independent spread, reload and transient contact layers. */
export class HitConfirmation {
    private life = 0;
    private spreadSize = -1;
    private setHidden(value:boolean):void {if(this.marker.hidden!==value)this.marker.hidden=value;}
    private contactOpacity = '';
    private setContactOpacity(value:string):void {if(this.contactOpacity!==value){this.contactOpacity=value;this.marker.style.setProperty?.('--contact-opacity',value);}}
    private active = false;
    private reticle = false;
    private playing = true;
    private ring: SVGCircleElement | null = null;

    constructor(private marker: Marker) {
        if (!marker.appendChild) return;
        const svg = (className: string): SVGSVGElement => {
            const node = document.createElementNS(svgNamespace, 'svg');
            node.setAttribute('viewBox', '0 0 40 40');
            node.setAttribute('class', className);
            node.setAttribute('aria-hidden', 'true');
            marker.appendChild!(node);
            return node;
        };
        // A closed aim silhouette remains a stable screen-space anchor. The
        // outer continuous ring conveys weapon spread without cutting its edge.
        const core = svg('reticle-core');
        // Four CAD cardinal notches cross the ring. Both keylines paint first so
        // the dark notch keyline never cuts the lit ring.
        const notch = (className: string): SVGPathElement => {
            const path = document.createElementNS(svgNamespace, 'path');
            path.setAttribute('d', 'M20 6.5V11M20 29V33.5M6.5 20H11M29 20H33.5');
            path.setAttribute('class', className);
            path.setAttribute('vector-effect', 'non-scaling-stroke');
            return path;
        };
        core.append(notch('reticle-outline reticle-notch-outline'));
        for (const layer of ['reticle-outline', 'reticle-arc']) {
            const ring = document.createElementNS(svgNamespace, 'circle');
            for (const [key, value] of Object.entries({cx: '20', cy: '20', r: '11', class: layer})) ring.setAttribute(key, value);
            ring.setAttribute('vector-effect', 'non-scaling-stroke');
            core.append(ring);
        }
        core.append(notch('reticle-notch'));
        const spread = svg('reticle-spread');
        for (const layer of ['reticle-outline', 'reticle-spread-ring']) {
            const ring = document.createElementNS(svgNamespace, 'circle');
            for (const [key, value] of Object.entries({cx: '20', cy: '20', r: '17', class: layer})) ring.setAttribute(key, value);
            ring.setAttribute('vector-effect', 'non-scaling-stroke');
            spread.append(ring);
        }
        const reload = svg('reticle-reload');
        for (const layer of ['reticle-reload-track', 'reticle-reload-progress']) {
            const ring = document.createElementNS(svgNamespace, 'circle');
            for (const [key, value] of Object.entries({cx: '20', cy: '20', r: '17', pathLength: '100', class: layer})) ring.setAttribute(key, value);
            ring.setAttribute('vector-effect', 'non-scaling-stroke');
            reload.append(ring);
            if (layer === 'reticle-reload-progress') this.ring = ring;
        }
        const dot = document.createElement('i');
        dot.className = 'reticle-dot';
        dot.setAttribute('aria-hidden', 'true');
        marker.appendChild(dot);
        const contact = svg('reticle-contact');
        for (const layer of ['reticle-outline', 'reticle-contact-ticks']) {
            const ticks = document.createElementNS(svgNamespace, 'path');
            // Tapered hit blades: closed wedges aimed at the aim point.
            ticks.setAttribute('d', 'M6.6 9.2L9.2 6.6L13.4 13.4ZM33.4 9.2L30.8 6.6L26.6 13.4ZM6.6 30.8L9.2 33.4L13.4 26.6ZM33.4 30.8L30.8 33.4L26.6 26.6Z');
            ticks.setAttribute('class', layer);
            ticks.setAttribute('vector-effect', 'non-scaling-stroke');
            contact.append(ticks);
        }
    }

    point(x: number, y: number): void {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        this.active = true;
        const left=`${x}px`,top=`${y}px`;
        if (this.marker.style.left !== left) this.marker.style.left = left;
        if (this.marker.style.top !== top) this.marker.style.top = top;
        if (this.reticle && this.playing) {
            this.setHidden(false);
            if (this.marker.style.opacity !== '1') this.marker.style.opacity = '1';
        }
    }
    confirm(contact: 'damage' | 'armor' | 'blocked', kill = false): void {
        if (!this.active || !this.playing) return;
        this.life = kill ? .18 : .12;
        this.marker.dataset.contact = contact;
        this.marker.dataset.kill = String(kill);
        this.setHidden(false);
        if (this.marker.style.opacity !== (this.reticle ? '1' : '0.65')) this.marker.style.opacity = this.reticle ? '1' : '0.65';
        this.setContactOpacity('1');
    }
    /** Spread and reload are read from the weapon; this component never predicts a shot. */
    snapshot(state: ReticleSnapshot): void {
        this.reticle = true;
        this.playing = state.playing !== false;
        const cone = Math.max(0, finite(state.spreadRadians ?? state.spread) + finite(state.bloomRadians));
        const size = Math.round(Math.max(40, Math.min(72, 40 + cone * 80)));
        if(this.spreadSize!==size){this.spreadSize=size;this.marker.style.setProperty?.('--spread-size', `${size}px`);}
        if (this.marker.style.width !== '40px') this.marker.style.width = '40px';
        if (this.marker.style.height !== '40px') this.marker.style.height = '40px';
        const reload = Math.max(0, Math.min(1, finite(state.reloadProgress ?? state.reload)));
        const reloading=String(state.reloading ?? reload > 0);if(this.marker.dataset.reloading!==reloading)this.marker.dataset.reloading=reloading;
        if (this.ring) {const offset=String(100*(1-reload));if(this.ring.style.strokeDashoffset!==offset)this.ring.style.strokeDashoffset=offset;}
        if (state.kill) this.confirm('damage', true);
        this.setHidden(!this.active || !this.playing);
    }
    update(dt: number, playing: boolean): void {
        this.playing = playing;
        this.life = playing ? Math.max(0, this.life - Math.max(0, finite(dt))) : 0;
        const fade = Math.min(1, this.life / .12);
        this.setHidden(this.reticle ? !this.active || !playing : this.life === 0);
        const opacity=this.reticle && this.active && playing ? '1' : String(.65 * fade);
        if (this.marker.style.opacity !== opacity) this.marker.style.opacity = opacity;
        this.setContactOpacity(String(fade));
        if (!this.life&&this.marker.dataset.kill!=='false') this.marker.dataset.kill = 'false';
    }
    clear(): void {
        this.life = 0;
        this.active = false;
        this.setHidden(true);
        if (this.marker.style.opacity !== '0') this.marker.style.opacity = '0';
        this.marker.dataset.contact = '';
        this.marker.dataset.kill = 'false';
        this.marker.dataset.reloading = 'false';
        this.setContactOpacity('0');
        if (this.ring) this.ring.style.strokeDashoffset = '100';
    }
}
