import {defineShipRoom,point as p,polygon as poly,rectangles,partition as wall,spaceBox as space,opening as gate,breachFeature as feature,type ShipPlan,type ShipAperture,type ShipOpening} from './shipArchitecturePlan';

import type {Point} from './types';

/** Engineering decks have inhabited service galleries rather than machine islands.
 * Equipment backplates meet hull; the few independent interlocks remain open on
 * both sides. Coordinates are simulation units, not presentation dimensions. */
const diagnostic=defineShipRoom({width:1280,height:960,
 boundary:poly([[40,0],[1240,0],[1240,320],[1280,320],[1280,640],[1240,640],[1240,960],[40,960],[40,640],[0,640],[0,320],[40,320]]),
 // The warning recorder remains the first equipment role and keeps a full roof.
 obstacles:rectangles([[260,0,260,130],[40,40,160,180],[1080,40,160,180],[40,740,160,180],[1080,740,160,180],[600,830,220,90],[726,319,128,42]]),
 voids:[wall(40,0,1200,40),wall(40,920,1200,40),wall(520,40,24,120),wall(520,300,24,20),wall(840,40,24,280),wall(560,660,24,20),wall(560,820,24,100),
  wall(176,220,24,100),wall(176,660,24,80),wall(1080,660,24,80),wall(200,40,60,90)],
 spawn:p(100,480),exit:p(1180,480),breaches:poly([[600,80],[960,80],[456,880],[960,880]]),
});
const safety=defineShipRoom({width:1280,height:960,
 boundary:poly([[40,0],[1240,0],[1240,320],[1280,320],[1280,640],[1240,640],[1240,960],[40,960],[40,640],[0,640],[0,320],[40,320]]),
 // The recorder and disconnected AI occupy real booths; battery backs onto hull.
 obstacles:rectangles([[280,0,180,180],[820,0,180,180],[500,820,280,140],[586,344,128,42]]),
 voids:[wall(40,0,1200,40),wall(40,920,460,40),wall(780,920,460,40),wall(40,760,160,160),wall(1080,760,160,160),
  wall(516,332,280,12),wall(516,344,24,56),wall(772,344,24,56),wall(500,616,280,24),wall(500,560,24,56),wall(756,560,24,56)],
 spawn:p(100,480),exit:p(1180,480),breaches:poly([[160,80],[1100,80],[360,880],[920,880]]),
});
const coolant=defineShipRoom({width:1360,height:960,
 boundary:poly([[40,0],[1320,0],[1320,320],[1360,320],[1360,640],[1320,640],[1320,960],[40,960],[40,640],[0,640],[0,320],[40,320]]),
 obstacles:rectangles([[40,0,220,300],[1100,0,220,300],[40,660,220,300],[1100,660,220,300],[600,300,160,100],[600,560,160,100]]),voids:[],
 spawn:p(100,480),exit:p(1260,480),breaches:poly([[350,180],[1010,180],[350,780],[1010,780]]),
});
const shaft=defineShipRoom({width:1200,height:880,
 // Retain the C balcony and original cutout: only the outer docking recesses move.
 boundary:poly([[0,0],[1160,0],[1160,40],[1200,40],[1200,200],[1160,200],[1160,540],[1200,540],[1200,640],[1160,640],[1160,680],[1200,680],[1200,840],[1160,840],[1160,880],[0,880]]),
 voids:[poly([[340,240],[900,240],[900,540],[1200,540],[1200,640],[340,640]])],obstacles:[],
 spawn:p(170,440),exit:p(1060,120),breaches:poly([[100,100],[1060,100],[100,780],[1060,780]]),
});
const workshop=defineShipRoom({width:1280,height:1000,
 boundary:poly([[0,240],[40,240],[40,0],[1200,0],[1200,200],[1280,200],[1280,760],[1120,760],[1120,1000],[40,1000],[40,760],[0,760]]),
 obstacles:rectangles([[260,0,300,160],[40,800,420,200],[1120,200,160,280],[900,800,220,200],[584,197,46,143],[590,309,120,42]]),
 voids:[wall(560,0,24,340),wall(1020,440,100,120),wall(460,800,24,200),wall(248,160,24,20),wall(248,320,24,20),wall(248,640,24,160),wall(876,0,24,300),wall(876,696,24,304)],
 spawn:p(100,500),exit:p(1180,640),breaches:poly([[100,100],[1100,100],[80,730],[1180,720]]),
});
const aperture=(name:string,kind:ShipAperture['kind'],from:Point,to:Point,lanes:readonly ShipOpening[]):ShipAperture=>Object.freeze({name,kind,from,to,lanes:Object.freeze(lanes)});
const diagnosticMouths=Object.freeze([
 aperture('Port to return service side door','door',p(572,680),p(572,820),[gate('Port service workbay','Return service workbay',572,680,572,820)]),
 aperture('Recorder to instrument side door','door',p(532,160),p(532,300),[gate('Recorder workbay','Instrument workbay',532,160,532,300)]),
 aperture('Recorder workbay front','wide workbay mouth',p(200,308),p(520,308),[gate('Recorder workbay','Diagnostic nave',200,308,340,308),gate('Recorder workbay','Diagnostic nave',380,308,520,308)]),
 aperture('Instrument workbay front','wide workbay mouth',p(544,308),p(840,308),[gate('Instrument workbay','Diagnostic nave',544,308,684,308),gate('Instrument workbay','Diagnostic nave',700,308,840,308)]),
 aperture('Port service workbay front','wide workbay mouth',p(200,672),p(560,672),[gate('Port service workbay','Diagnostic nave',200,672,360,672),gate('Port service workbay','Diagnostic nave',400,672,560,672)]),
 aperture('Return service workbay front','wide workbay mouth',p(584,672),p(1080,672),[gate('Return service workbay','Diagnostic nave',584,672,804,672),gate('Return service workbay','Diagnostic nave',860,672,1080,672)]),
]);
const workshopMouths=Object.freeze([
 aperture('Loading to lathe side door','door',p(260,180),p(260,320),[gate('Loading dock','Lathe service workbay',260,180,260,320)]),
 aperture('Loading to work threshold','wide workbay mouth',p(260,340),p(260,640),[gate('Loading dock','Work floor',260,340,260,480),gate('Loading dock','Work floor',260,500,260,640)]),
 aperture('Lathe service workbay front','wide workbay mouth',p(272,324),p(560,324),[gate('Lathe service workbay','Work floor',272,324,412,324),gate('Lathe service workbay','Work floor',420,324,560,324)]),
 aperture('Tool workbay front','wide workbay mouth',p(584,288),p(876,288),[gate('Tool workbay','Work floor',584,288,724,288),gate('Tool workbay','Work floor',736,288,876,288)]),
 aperture('Gantry workbay front','wide workbay mouth',p(888,300),p(888,696),[gate('Work floor','Gantry workbay',888,300,888,440),gate('Work floor','Gantry workbay',888,460,888,696)]),
 aperture('Rear service workbay front','wide workbay mouth',p(484,812),p(876,812),[gate('Work floor','Rear service workbay',484,812,664,812),gate('Work floor','Rear service workbay',696,812,876,812)]),
]);
const safetyDoors=Object.freeze([
 aperture('Interlock cage west door','door',p(520,400),p(520,560),[gate('Port inspection','Interlock cage',520,400,520,560)]),
 aperture('Interlock cage east door','door',p(776,400),p(776,560),[gate('Interlock cage','Starboard gallery',776,400,776,560)]),
]);
export const SHIP_ACT3_PLANS:Readonly<Record<'diagnostic-gallery'|'safety-interlock-station'|'coolant-plant'|'service-shaft-landing'|'infested-workshop',ShipPlan>>=Object.freeze({
 'diagnostic-gallery':{topology:diagnostic,arena:p(620,480),apertures:diagnosticMouths,
  spaces:[space('Diagnostic nave',200,320,880,340,620,480),space('Recorder workbay',200,130,320,190,360,230),space('Instrument workbay',544,40,296,280,692,200),space('Port service workbay',200,660,360,260,380,780),space('Return service workbay',584,660,496,260,900,760),space('Port access landing',0,320,200,320,100,480),space('Starboard access landing',1080,320,200,320,1180,480)],
  openings:[...diagnosticMouths.flatMap(m=>m.lanes),gate('Port access landing','Diagnostic nave',200,320,200,460),gate('Port access landing','Diagnostic nave',200,500,200,640),gate('Diagnostic nave','Starboard access landing',1080,320,1080,460),gate('Diagnostic nave','Starboard access landing',1080,500,1080,640)],
  bays:[{space:'Port access landing',from:p(0,320),to:p(0,640)},{space:'Starboard access landing',from:p(1280,320),to:p(1280,640)}],
  breachFeatures:[feature('Recorder rear header vent',600,40),feature('Instrument rear header vent',960,40),feature('Service rear header vent',456,920),feature('Return rear header vent',960,920)]},
 'safety-interlock-station':{topology:safety,arena:p(350,480),apertures:safetyDoors,
  spaces:[space('Entry vestibule',0,320,200,320,100,480),space('Port inspection',200,320,300,320,350,480),space('Open recorder and AI gallery',200,40,880,280,640,200),space('Interlock cage',524,344,232,272,640,480),space('Starboard gallery',780,320,300,320,930,480),space('Battery return',200,640,880,180,640,730),space('Exit lock',1080,320,200,320,1180,480)],
  openings:[gate('Entry vestibule','Port inspection',200,320,200,460),gate('Entry vestibule','Port inspection',200,500,200,640),gate('Port inspection','Open recorder and AI gallery',200,320,500,320),gate('Starboard gallery','Open recorder and AI gallery',812,320,1080,320),
   safetyDoors[0].lanes[0],safetyDoors[1].lanes[0],gate('Port inspection','Battery return',200,640,500,640),gate('Starboard gallery','Battery return',780,640,1080,640),gate('Starboard gallery','Exit lock',1080,320,1080,460),gate('Starboard gallery','Exit lock',1080,500,1080,640)],
  bays:[{space:'Entry vestibule',from:p(0,320),to:p(0,640)},{space:'Exit lock',from:p(1280,320),to:p(1280,640)}],
  breachFeatures:[feature('Recorder port rear vent',160,40),feature('AI starboard rear vent',1080,40),feature('Battery port return vent',360,920),feature('Battery starboard return vent',920,920)]},
 'coolant-plant':{topology:coolant,arena:p(430,480),
  spaces:[space('North pump header',260,0,840,300,680,150),space('Port pump gallery',260,300,420,360,430,480),space('Starboard pump gallery',680,300,420,360,930,480),space('South pump return',260,660,840,300,680,810),space('Entry lock',0,320,260,320,130,480),space('Exit lock',1100,320,260,320,1230,480)],
  openings:[gate('North pump header','Port pump gallery',260,300,600,300),gate('North pump header','Starboard pump gallery',760,300,1100,300),gate('Port pump gallery','South pump return',260,660,600,660),gate('Starboard pump gallery','South pump return',760,660,1100,660),
   gate('Entry lock','Port pump gallery',260,320,260,460),gate('Entry lock','Port pump gallery',260,500,260,640),gate('Starboard pump gallery','Exit lock',1100,320,1100,460),gate('Starboard pump gallery','Exit lock',1100,500,1100,640),gate('Port pump gallery','Starboard pump gallery',680,400,680,560)],
  bays:[{space:'Entry lock',from:p(0,320),to:p(0,640)},{space:'Exit lock',from:p(1360,320),to:p(1360,640)}],
  breachFeatures:[feature('Port header vent',260,180),feature('Starboard header vent',1100,180),feature('Port return door',260,780),feature('Starboard return door',1100,780)]},
 'service-shaft-landing':{topology:shaft,arena:p(170,170),
  spaces:[space('Upper docking balcony',0,0,1200,240,1060,120),space('Local lift landing',0,240,340,400,170,440),space('Lower docking balcony',0,640,1200,240,1060,760)],
  openings:[gate('Upper docking balcony','Local lift landing',0,240,160,240),gate('Upper docking balcony','Local lift landing',180,240,340,240),gate('Local lift landing','Lower docking balcony',0,640,160,640),gate('Local lift landing','Lower docking balcony',180,640,340,640)],
  bays:[{space:'Upper docking balcony',from:p(1200,40),to:p(1200,200)},{space:'Lower docking balcony',from:p(1200,680),to:p(1200,840)}],
  breachFeatures:[feature('Upper port hull door',0,100),feature('Upper starboard hull door',1200,100),feature('Lower port hull door',0,780),feature('Lower starboard hull door',1200,780)]},
 'infested-workshop':{topology:workshop,arena:p(650,500),apertures:workshopMouths,
  spaces:[space('Loading dock',0,0,248,800,100,500),space('Work floor',272,300,604,500,650,500),space('Lathe service workbay',272,160,288,180,416,230),space('Tool workbay',584,0,292,300,800,180),space('Gantry workbay',900,0,380,800,1180,640),space('Rear service workbay',484,800,392,200,650,880)],
  openings:workshopMouths.flatMap(m=>m.lanes),
  bays:[{space:'Loading dock',from:p(0,240),to:p(0,760)},{space:'Gantry workbay',from:p(1280,200),to:p(1280,760)}],
  breachFeatures:[feature('Port hull service vent',40,100),feature('North gantry service vent',1200,100),feature('Loading hull door tear',0,730),feature('East gantry door tear',1280,720)]},
});
