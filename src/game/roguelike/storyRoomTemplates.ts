import {INCIDENT_OBSTACLES} from './incidentObstacles';
import {SHIP_ARCHITECTURE_LAYOUTS} from './shipArchitectureLayouts';
import {ROOM_STORY_ROUTE,type StoryTemplateId} from './storyRooms';
import type {RoomTemplate} from './types';

export const STORY_ROOM_TEMPLATES:Readonly<Record<StoryTemplateId,RoomTemplate>>=Object.freeze(
 Object.fromEntries(ROOM_STORY_ROUTE.map(({templateId,name})=>[templateId,Object.freeze({
  ...SHIP_ARCHITECTURE_LAYOUTS[templateId],
  id:templateId,
  name,
  incidentObstacles:INCIDENT_OBSTACLES[templateId],
 })])) as Record<StoryTemplateId,RoomTemplate>
);
