// One small query interface for local SQLite and Cloudflare D1. batch() is one transaction in both.
export function sqliteDatabase(db){
  return {
    async get(sql,args=[]){return db.prepare(sql).get(...args)??null;},
    async all(sql,args=[]){return db.prepare(sql).all(...args);},
    async batch(list){
      db.exec('BEGIN IMMEDIATE');
      try{for(const [sql,args=[]] of list)db.prepare(sql).run(...args);db.exec('COMMIT');}
      catch(error){db.exec('ROLLBACK');throw error;}
    }
  };
}
export function d1Database(d1){
  const bind=(sql,args=[])=>d1.prepare(sql).bind(...args);
  return {
    async get(sql,args){return (await bind(sql,args).first())??null;},
    async all(sql,args){return (await bind(sql,args).all()).results;},
    async batch(list){await d1.batch(list.map(([sql,args])=>bind(sql,args)));}
  };
}
