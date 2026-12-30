// Minimal object-store compatibility with revisions; backups are native SQLite.
export const queries={
  get:'SELECT value, etag FROM rota_objects WHERE k = ?',
  upsert:'INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET value=excluded.value,etag=excluded.etag RETURNING etag',
  insert:'INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO NOTHING RETURNING etag',
  update:'UPDATE rota_objects SET value = ?, etag = ? WHERE k = ? AND etag = ? RETURNING etag'
};
export function bucket(run){
  return {
    async get(key){
      const record=await run(queries.get,[key]);
      return record?{etag:record.etag,text:async()=>record.value}:null;
    },
    async put(key,value,options={}){
      if(typeof value!=='string')throw new TypeError('Expected JSON text');
      const tag=crypto.randomUUID(), c=options.onlyIf;
      if(c?.etagMatches)return (await run(queries.update,[value,tag,key,c.etagMatches]))??null;
      if(c?.etagDoesNotMatch==='*')return (await run(queries.insert,[key,value,tag]))??null;
      return (await run(queries.upsert,[key,value,tag]))??null;
    }
  };
}
