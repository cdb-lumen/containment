export const formOf = (s, id) => s.build?.handlingVariants?.[id];
export const tuning = (s, id) => s.handlingTuning?.[id]?.[formOf(s,id)]?.n;
export const predict = (e, ms) => ({...e,x:e.x+(e.vx??0)*ms/1000,y:e.y+(e.vy??0)*ms/1000});
export function cardMemory(s,id){
  const form=formOf(s,id),memory=s.handlingMemory;
  if(!memory)return {};
  let entry=memory.get(id);
  if(!entry||entry.form!==form||entry.room!==s.nodeId){
    entry={form,room:s.nodeId};
    memory.set(id,entry);
  }
  return entry;
}
